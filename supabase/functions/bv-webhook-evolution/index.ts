import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { createAdminClient, requireTenantAuth } from "../_shared/auth.ts";
import { sanitizePhoneNumber } from "../_shared/phone.ts";
import { dispatchEvolutionText } from "../_shared/evolution.ts";
import {
  buildDynamicSystemPrompt,
  type ChatTurn,
  runOpenAiTurn,
} from "../_shared/openai.ts";

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i += 1) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

function unwrapMessageEnvelope(rawMsg: Record<string, unknown>): Record<string, unknown> {
  let msg = rawMsg;
  for (let depth = 0; depth < 3; depth += 1) {
    const eph = (msg?.ephemeralMessage as Record<string, unknown> | undefined)?.message as
      | Record<string, unknown>
      | undefined;
    const vo = (msg?.viewOnceMessage as Record<string, unknown> | undefined)?.message as
      | Record<string, unknown>
      | undefined;
    const vo2 = (msg?.viewOnceMessageV2 as Record<string, unknown> | undefined)?.message as
      | Record<string, unknown>
      | undefined;
    if (eph) msg = eph;
    else if (vo) msg = vo;
    else if (vo2) msg = vo2;
    else break;
  }
  return msg;
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const action = url.searchParams.get("action") ?? "";
  const isSimulate = action === "simulate";
  const corsOpts = { allowPublicWildcard: !isSimulate };

  const cors = handleCors(req, corsOpts);
  if (cors) return cors;

  if (req.method !== "POST") {
    return jsonResponse(req, null, "Método não permitido.", 405, corsOpts);
  }

  try {
    // =========================================================================
    // SIMULADOR INTERNO DO WORKFLOW (JWT AUTENTICADO — SEM ENVIO EXTERNO)
    // =========================================================================
    if (isSimulate) {
      const auth = await requireTenantAuth(req);
      if (!auth) return jsonResponse(req, null, "Sessão inválida ou expirada.", 401);

      const body = await req.json().catch(() => ({}));
      const userMessage = String(body.message ?? "").trim();
      if (!userMessage) {
        return jsonResponse(req, null, "Digite uma mensagem para testar o agente.", 400);
      }

      const historyRaw = Array.isArray(body.history) ? body.history : [];
      const history: ChatTurn[] = historyRaw
        .filter((h: Record<string, unknown>) => h && (h.role === "user" || h.role === "assistant"))
        .map((h: Record<string, unknown>) => ({
          role: h.role as "user" | "assistant",
          content: String(h.content ?? "").slice(0, 1500),
        }));
      history.push({ role: "user", content: userMessage });

      const [tenantRes, agentRes, productsRes, kbRes, wfRes] = await Promise.all([
        auth.admin.from("bv_tenants").select("*").eq("id", auth.tenantId).single(),
        auth.admin.from("bv_ai_agent_config").select("*").eq("tenant_id", auth.tenantId).maybeSingle(),
        auth.admin
          .from("bv_products")
          .select("*")
          .eq("tenant_id", auth.tenantId)
          .eq("is_available", true)
          .order("sort_order"),
        auth.admin
          .from("bv_knowledge_base")
          .select("title, category, content")
          .eq("tenant_id", auth.tenantId)
          .eq("is_active", true),
        auth.admin.from("bv_workflows").select("*").eq("tenant_id", auth.tenantId).maybeSingle(),
      ]);

      const agent = agentRes.data;
      if (!agent?.openai_api_key) {
        return jsonResponse(
          req,
          null,
          "Configure sua OpenAI API Key na tela Agente IA & Base antes de usar o simulador real.",
          400,
        );
      }

      const wfNodes = Array.isArray(wfRes.data?.nodes)
        ? (wfRes.data.nodes as Array<{ id?: string; enabled?: boolean }>)
        : [];
      const catalogNode = wfNodes.find((n) => n.id === "catalog-sync");
      const includeCatalog =
        (catalogNode ? catalogNode.enabled !== false : true) && agent.auto_sync_catalog !== false;

      const systemPrompt = buildDynamicSystemPrompt({
        tenant: tenantRes.data ?? {},
        agent,
        products: productsRes.data ?? [],
        knowledge: kbRes.data ?? [],
        includeCatalog,
      });

      const aiTurn = await runOpenAiTurn({
        apiKey: agent.openai_api_key,
        model: agent.model || "gpt-4o-mini",
        temperature: Number(agent.temperature ?? 0.4),
        systemPrompt,
        history,
      });

      return jsonResponse(req, {
        reply: aiTurn.reply,
        extracted_order: aiTurn.extractedOrder,
        catalog_items_loaded: includeCatalog ? (productsRes.data?.length ?? 0) : 0,
        knowledge_items_loaded: kbRes.data?.length ?? 0,
      });
    }

    // =========================================================================
    // NÓ 01. TRIGGER — WEBHOOK EVOLUTION API (messages.upsert)
    // =========================================================================
    const tenantSlug = (url.searchParams.get("tenant") ?? "").trim().toLowerCase();
    const secret = (url.searchParams.get("secret") ?? req.headers.get("x-webhook-secret") ?? "").trim();

    if (!tenantSlug || !secret) {
      return jsonResponse(req, null, "Credenciais do webhook ausentes.", 401, corsOpts);
    }

    const admin = createAdminClient();
    const { data: tenant } = await admin
      .from("bv_tenants")
      .select("*")
      .eq("slug", tenantSlug)
      .maybeSingle();

    if (!tenant || !tenant.webhook_secret || !timingSafeEqualStr(String(tenant.webhook_secret), secret)) {
      return jsonResponse(req, null, "Webhook não autorizado.", 401, corsOpts);
    }

    const payload = await req.json().catch(() => ({}));

    // Filtro de evento (aceitar apenas messages.upsert)
    if (payload.event) {
      const normalizedEvent = String(payload.event).toLowerCase().replace(/[^a-z0-9]/g, "");
      if (normalizedEvent !== "messagesupsert") {
        return jsonResponse(req, { ignored: `event:${payload.event}` }, null, 200, corsOpts);
      }
    }

    // Suporta formato objeto (v2 padrão) e formato array data.messages[0] (batch/v1)
    const rawData = payload.data ?? payload;
    const msgData =
      Array.isArray(rawData?.messages) && rawData.messages.length > 0
        ? rawData.messages[0]
        : rawData;
    const key = msgData?.key ?? {};

    if (key.fromMe === true) {
      return jsonResponse(req, { ignored: "fromMe" }, null, 200, corsOpts);
    }

    const remoteJid = String(key.remoteJid ?? "");
    if (!remoteJid || remoteJid.endsWith("@g.us") || remoteJid === "status@broadcast") {
      return jsonResponse(req, { ignored: "group_or_status" }, null, 200, corsOpts);
    }

    // Suporte a @lid (Evolution API v2.2+) via remoteJidAlt
    const effectiveJid =
      remoteJid.endsWith("@lid") && key.remoteJidAlt ? String(key.remoteJidAlt) : remoteJid;
    const rawPhone = effectiveJid
      .replace(/@s\.whatsapp\.net$/i, "")
      .replace(/@c\.us$/i, "")
      .replace(/@lid$/i, "");

    const phoneCheck = sanitizePhoneNumber(rawPhone);
    if (!phoneCheck.valid || !phoneCheck.sanitized) {
      return jsonResponse(req, { ignored: "invalid_phone" }, null, 200, corsOpts);
    }

    // Desembrulha mensagens temporárias (ephemeralMessage) e viewOnce
    const messageObj = unwrapMessageEnvelope((msgData?.message ?? {}) as Record<string, unknown>);
    const extText = messageObj?.extendedTextMessage as Record<string, unknown> | undefined;
    const btnResp = messageObj?.buttonsResponseMessage as Record<string, unknown> | undefined;
    const listResp = messageObj?.listResponseMessage as Record<string, unknown> | undefined;
    const tplResp = messageObj?.templateButtonReplyMessage as Record<string, unknown> | undefined;
    const imgMsg = messageObj?.imageMessage as Record<string, unknown> | undefined;
    const vidMsg = messageObj?.videoMessage as Record<string, unknown> | undefined;

    const incomingText = String(
      messageObj?.conversation ??
        extText?.text ??
        btnResp?.selectedDisplayText ??
        listResp?.title ??
        tplResp?.selectedDisplayText ??
        imgMsg?.caption ??
        vidMsg?.caption ??
        "",
    ).trim();

    if (!incomingText) {
      return jsonResponse(req, { ignored: "empty_text" }, null, 200, corsOpts);
    }

    const phoneSanitized = phoneCheck.sanitized;
    const pushName = String(msgData?.pushName ?? "Cliente WhatsApp").trim().slice(0, 80);
    const instanceName = String(payload.instance ?? "").trim().slice(0, 100);

    // Registra mensagem recebida no log
    await admin.from("bv_messages").insert({
      tenant_id: tenant.id,
      direction: "inbound",
      event_type: "inbound_webhook",
      message: incomingText.slice(0, 2000),
      phone_sanitized: phoneSanitized,
      instance_name: instanceName,
      status: "received",
      attempts: 1,
    });

    // =========================================================================
    // NÓ 02. CONTEXT — CARREGA WORKFLOW, AGENTE, CARDÁPIO, BASE E SESSÃO
    // =========================================================================
    const [wfRes, agentRes, productsRes, kbRes, sessionRes] = await Promise.all([
      admin.from("bv_workflows").select("*").eq("tenant_id", tenant.id).maybeSingle(),
      admin.from("bv_ai_agent_config").select("*").eq("tenant_id", tenant.id).maybeSingle(),
      admin
        .from("bv_products")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("is_available", true)
        .order("sort_order"),
      admin
        .from("bv_knowledge_base")
        .select("title, category, content")
        .eq("tenant_id", tenant.id)
        .eq("is_active", true),
      admin
        .from("bv_conversation_sessions")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("phone_sanitized", phoneSanitized)
        .maybeSingle(),
    ]);

    const workflowActive = wfRes.data?.is_active !== false;
    const wfNodes = Array.isArray(wfRes.data?.nodes)
      ? (wfRes.data.nodes as Array<{ id?: string; enabled?: boolean }>)
      : [];
    const isNodeEnabled = (nodeId: string): boolean => {
      const node = wfNodes.find((n) => n.id === nodeId);
      return node ? node.enabled !== false : true;
    };

    const agent = agentRes.data;
    if (
      !workflowActive ||
      !isNodeEnabled("trigger-webhook") ||
      !isNodeEnabled("ai-agent") ||
      !agent?.enabled ||
      !agent?.openai_api_key ||
      sessionRes.data?.handoff_to_human === true
    ) {
      return jsonResponse(req, { received: true, ai_skipped: true }, null, 200, corsOpts);
    }

    // =========================================================================
    // NÓ 03. AI — AGENTE OPENAI COM MEMÓRIA DE SESSÃO
    // =========================================================================
    const prevMessages: ChatTurn[] = Array.isArray(sessionRes.data?.messages)
      ? (sessionRes.data.messages as ChatTurn[])
      : [];
    const history: ChatTurn[] = [...prevMessages.slice(-14), { role: "user", content: incomingText }];

    const includeCatalog = isNodeEnabled("catalog-sync") && agent.auto_sync_catalog !== false;
    const systemPrompt = buildDynamicSystemPrompt({
      tenant,
      agent,
      products: productsRes.data ?? [],
      knowledge: kbRes.data ?? [],
      includeCatalog,
    });

    const aiResult = await runOpenAiTurn({
      apiKey: agent.openai_api_key,
      model: agent.model || "gpt-4o-mini",
      temperature: Number(agent.temperature ?? 0.4),
      systemPrompt,
      history,
    });

    const updatedMessages: ChatTurn[] = [
      ...history,
      { role: "assistant" as const, content: aiResult.reply },
    ].slice(-16);

    // =========================================================================
    // NÓ 04. ACTION — CRIAR PEDIDO NO CRM SE <ORDER_JSON> CONFIRMADO
    // =========================================================================
    let createdOrderCode: string | null = null;
    let createdOrderId: string | null = null;
    let createdClientId: string | null = null;

    if (aiResult.extractedOrder && agent.auto_create_orders && isNodeEnabled("order-create")) {
      const ord = aiResult.extractedOrder;
      const customerName = String(ord.customer_name || pushName).trim().slice(0, 100);
      const rawItems = Array.isArray(ord.items) ? ord.items : [];
      const sanitizedItems = rawItems.slice(0, 25).map((it: Record<string, unknown>) => ({
        name: String(it.name ?? "Item").trim().slice(0, 100),
        quantity: Math.max(1, Math.min(30, Math.round(Number(it.quantity) || 1))),
        unit_price: Math.max(0, Number(it.unit_price) || 0),
        extras: Array.isArray(it.extras) ? it.extras.map((e: unknown) => String(e).slice(0, 60)) : [],
      }));

      // Recalcula subtotal e taxa de entrega no servidor (protege contra erro aritmético do LLM)
      const computedSubtotal = sanitizedItems.reduce(
        (acc: number, item: { quantity: number; unit_price: number }) =>
          acc + item.quantity * item.unit_price,
        0,
      );
      const subtotal = computedSubtotal > 0 ? computedSubtotal : Math.max(0, Number(ord.subtotal) || 0);

      const deliveryType = ord.delivery_type === "pickup" ? "pickup" : "delivery";
      const neighborhood = String(ord.neighborhood ?? "").trim().slice(0, 80);

      let deliveryFee = 0;
      if (deliveryType === "delivery") {
        const zones = Array.isArray(tenant.delivery_zones)
          ? (tenant.delivery_zones as Array<{ name: string; fee: number }>)
          : [];
        const matchedZone = zones.find(
          (z) => z.name.trim().toLowerCase() === neighborhood.toLowerCase(),
        );
        deliveryFee = matchedZone
          ? Math.max(0, Number(matchedZone.fee) || 0)
          : Math.max(0, Number(tenant.delivery_fee_default || 0));

        const freeAbove =
          tenant.free_delivery_above !== null ? Number(tenant.free_delivery_above) : null;
        if (freeAbove && freeAbove > 0 && subtotal >= freeAbove) {
          deliveryFee = 0;
        }
      }

      const total = subtotal + deliveryFee;

      const { data: client } = await admin
        .from("bv_clients")
        .upsert(
          {
            tenant_id: tenant.id,
            name: customerName,
            phone_raw: phoneSanitized,
            phone_sanitized: phoneSanitized,
            address: String(ord.delivery_address ?? "").trim().slice(0, 200),
            neighborhood,
            last_order_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "tenant_id,phone_sanitized" },
        )
        .select("id, total_orders, total_spent")
        .single();

      createdClientId = client?.id ?? null;
      createdOrderCode = `BV-${Math.floor(1000 + Math.random() * 9000)}`;

      const { data: newOrder } = await admin
        .from("bv_orders")
        .insert({
          tenant_id: tenant.id,
          order_code: createdOrderCode,
          client_id: createdClientId,
          customer_name: customerName,
          customer_phone_sanitized: phoneSanitized,
          delivery_type: deliveryType,
          delivery_address: String(ord.delivery_address ?? "").trim().slice(0, 200),
          neighborhood,
          payment_method: ["pix", "cartao", "dinheiro"].includes(String(ord.payment_method))
            ? String(ord.payment_method)
            : "pix",
          items: sanitizedItems,
          subtotal,
          delivery_fee: deliveryFee,
          total,
          status: "novo",
          source: "whatsapp_ai",
          notes: String(ord.notes ?? "").trim().slice(0, 400),
        })
        .select("id")
        .single();

      createdOrderId = newOrder?.id ?? null;

      if (client) {
        await admin
          .from("bv_clients")
          .update({
            total_orders: (client.total_orders ?? 0) + 1,
            total_spent: Number(client.total_spent ?? 0) + total,
          })
          .eq("id", client.id);
      }
    }

    await admin.from("bv_conversation_sessions").upsert(
      {
        tenant_id: tenant.id,
        phone_sanitized: phoneSanitized,
        messages: createdOrderCode ? updatedMessages.slice(-2) : updatedMessages,
        draft_order: createdOrderCode ? null : aiResult.extractedOrder,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "tenant_id,phone_sanitized" },
    );

    // =========================================================================
    // NÓ 05. REPLY — DISPARO EVOLUTION API
    // =========================================================================
    const finalReply = createdOrderCode
      ? `${aiResult.reply}\n\nPedido registrado: #${createdOrderCode}`
      : aiResult.reply;

    let replyDispatched = false;
    if (isNodeEnabled("evolution-reply")) {
      const dispatch = await dispatchEvolutionText({
        admin,
        tenantId: tenant.id,
        phoneRaw: phoneSanitized,
        message: finalReply,
        clientId: createdClientId,
        orderId: createdOrderId,
        eventType: "ai_reply",
        maxRetries: 2,
      });
      replyDispatched = dispatch.ok;
    }

    return jsonResponse(
      req,
      {
        received: true,
        order_code: createdOrderCode,
        reply_dispatched: replyDispatched,
      },
      null,
      200,
      corsOpts,
    );
  } catch (err) {
    return jsonResponse(
      req,
      null,
      err instanceof Error ? err.message : "Erro ao processar webhook.",
      500,
      corsOpts,
    );
  }
});
