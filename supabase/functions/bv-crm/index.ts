import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireTenantAuth } from "../_shared/auth.ts";
import { sanitizePhoneNumber } from "../_shared/phone.ts";
import { sanitizeMediaUrl } from "../_shared/ssrf.ts";
import {
  dispatchEvolutionText,
  formatCurrencyBRL,
  maskSecret,
  renderTemplate,
} from "../_shared/evolution.ts";
import {
  ALLOWED_OPENAI_MODELS,
  DEFAULT_WORKFLOW_EDGES,
  DEFAULT_WORKFLOW_NODES,
} from "../_shared/openai.ts";

const VALID_CATEGORIES = new Set(["espetinho", "porcao", "combo", "acompanhamento", "bebida"]);
const VALID_ORDER_STATUSES = new Set(["novo", "preparo", "entrega", "entregue", "cancelado"]);
const VALID_KB_CATEGORIES = new Set(["cardapio", "entrega", "pagamento", "promocao", "faq"]);

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const auth = await requireTenantAuth(req);
    if (!auth) {
      return jsonResponse(req, null, "Sessão inválida ou expirada.", 401);
    }

    const url = new URL(req.url);
    const resource = url.searchParams.get("resource") ?? "";
    const id = url.searchParams.get("id") ?? "";

    // =========================================================================
    // DASHBOARD SUMMARY
    // =========================================================================
    if (resource === "dashboard" && req.method === "GET") {
      const [ordersRes, clientsRes, productsRes, messagesRes] = await Promise.all([
        auth.admin
          .from("bv_orders")
          .select("id, order_code, customer_name, total, status, source, created_at, items")
          .eq("tenant_id", auth.tenantId)
          .order("created_at", { ascending: false })
          .limit(200),
        auth.admin
          .from("bv_clients")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", auth.tenantId),
        auth.admin
          .from("bv_products")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", auth.tenantId)
          .eq("is_available", true),
        auth.admin
          .from("bv_messages")
          .select("id, status, direction, created_at")
          .eq("tenant_id", auth.tenantId)
          .order("created_at", { ascending: false })
          .limit(200),
      ]);

      const orders = ordersRes.data ?? [];
      const activeOrders = orders.filter((o) => o.status !== "cancelado");
      const totalRevenue = activeOrders.reduce((acc, o) => acc + Number(o.total || 0), 0);
      const whatsappOrders = activeOrders.filter((o) => o.source === "whatsapp_ai").length;
      const publicOrders = activeOrders.filter((o) => o.source === "public_page").length;
      const openKanban = orders.filter(
        (o) => o.status === "novo" || o.status === "preparo" || o.status === "entrega",
      ).length;
      const msgs = messagesRes.data ?? [];
      const sentMessages = msgs.filter((m) => m.direction === "outbound" && m.status === "sent").length;

      return jsonResponse(req, {
        kpis: {
          total_revenue: totalRevenue,
          total_orders: activeOrders.length,
          open_orders: openKanban,
          avg_ticket: activeOrders.length > 0 ? totalRevenue / activeOrders.length : 0,
          total_clients: clientsRes.count ?? 0,
          active_products: productsRes.count ?? 0,
          sent_messages: sentMessages,
          whatsapp_ai_orders: whatsappOrders,
          public_page_orders: publicOrders,
        },
        recent_orders: orders.slice(0, 8),
      });
    }

    // =========================================================================
    // PRODUCTS (CARDÁPIO)
    // =========================================================================
    if (resource === "products") {
      if (req.method === "GET") {
        const { data, error } = await auth.admin
          .from("bv_products")
          .select("*")
          .eq("tenant_id", auth.tenantId)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true });
        if (error) return jsonResponse(req, null, "Erro ao listar cardápio.", 500);
        return jsonResponse(req, data ?? []);
      }

      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const name = String(body.name ?? "").trim().slice(0, 100);
        const category = VALID_CATEGORIES.has(String(body.category))
          ? String(body.category)
          : "espetinho";
        const price = Math.max(0, Number(body.price) || 0);
        if (!name) return jsonResponse(req, null, "Informe o nome do produto.", 400);

        const { data, error } = await auth.admin
          .from("bv_products")
          .insert({
            tenant_id: auth.tenantId,
            name,
            category,
            description: String(body.description ?? "").trim().slice(0, 300),
            price,
            unit_label: String(body.unit_label ?? "Unidade").trim().slice(0, 40),
            image_url: sanitizeMediaUrl(body.image_url),
            is_available: body.is_available !== false,
            is_featured: Boolean(body.is_featured),
            max_free_extras: Math.max(0, Math.min(10, Math.round(Number(body.max_free_extras ?? 2)))),
            sort_order: Math.round(Number(body.sort_order ?? 0)),
          })
          .select("*")
          .single();

        if (error) return jsonResponse(req, null, "Erro ao criar produto.", 500);
        return jsonResponse(req, data, null, 201);
      }

      if (req.method === "PATCH" && id) {
        const body = await req.json().catch(() => ({}));
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (typeof body.name === "string" && body.name.trim()) updates.name = body.name.trim().slice(0, 100);
        if (typeof body.category === "string" && VALID_CATEGORIES.has(body.category)) {
          updates.category = body.category;
        }
        if (typeof body.description === "string") updates.description = body.description.trim().slice(0, 300);
        if (body.price !== undefined) updates.price = Math.max(0, Number(body.price) || 0);
        if (typeof body.unit_label === "string") updates.unit_label = body.unit_label.trim().slice(0, 40);
        if (typeof body.image_url === "string") updates.image_url = sanitizeMediaUrl(body.image_url);
        if (typeof body.is_available === "boolean") updates.is_available = body.is_available;
        if (typeof body.is_featured === "boolean") updates.is_featured = body.is_featured;
        if (body.max_free_extras !== undefined) {
          updates.max_free_extras = Math.max(0, Math.min(10, Math.round(Number(body.max_free_extras) || 0)));
        }

        const { data, error } = await auth.admin
          .from("bv_products")
          .update(updates)
          .eq("id", id)
          .eq("tenant_id", auth.tenantId)
          .select("*")
          .single();

        if (error || !data) return jsonResponse(req, null, "Produto não encontrado.", 404);
        return jsonResponse(req, data);
      }

      if (req.method === "DELETE" && id) {
        const { error } = await auth.admin
          .from("bv_products")
          .delete()
          .eq("id", id)
          .eq("tenant_id", auth.tenantId);
        if (error) return jsonResponse(req, null, "Erro ao excluir produto.", 500);
        return jsonResponse(req, { deleted: true });
      }
    }

    // =========================================================================
    // CLIENTS CRM
    // =========================================================================
    if (resource === "clients") {
      if (req.method === "GET") {
        const { data, error } = await auth.admin
          .from("bv_clients")
          .select("*")
          .eq("tenant_id", auth.tenantId)
          .order("updated_at", { ascending: false })
          .limit(300);
        if (error) return jsonResponse(req, null, "Erro ao listar clientes.", 500);
        return jsonResponse(req, data ?? []);
      }

      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const name = String(body.name ?? "").trim().slice(0, 100);
        if (!name) return jsonResponse(req, null, "Informe o nome do cliente.", 400);

        const phoneCheck = sanitizePhoneNumber(String(body.phone ?? ""));
        if (!phoneCheck.valid || !phoneCheck.sanitized) {
          return jsonResponse(req, null, phoneCheck.error ?? "Telefone inválido.", 400);
        }

        const { data: existing } = await auth.admin
          .from("bv_clients")
          .select("id")
          .eq("tenant_id", auth.tenantId)
          .eq("phone_sanitized", phoneCheck.sanitized)
          .maybeSingle();

        const isNew = !existing;
        const { data: client, error } = await auth.admin
          .from("bv_clients")
          .upsert(
            {
              tenant_id: auth.tenantId,
              name,
              phone_raw: String(body.phone ?? "").trim().slice(0, 30),
              phone_sanitized: phoneCheck.sanitized,
              address: String(body.address ?? "").trim().slice(0, 200),
              neighborhood: String(body.neighborhood ?? "").trim().slice(0, 80),
              notes: String(body.notes ?? "").trim().slice(0, 400),
              tags: Array.isArray(body.tags)
                ? body.tags.map((t: unknown) => String(t).trim().slice(0, 30)).filter(Boolean).slice(0, 8)
                : [],
              updated_at: new Date().toISOString(),
            },
            { onConflict: "tenant_id,phone_sanitized" },
          )
          .select("*")
          .single();

        if (error || !client) {
          return jsonResponse(req, null, "Erro ao salvar cliente.", 500);
        }

        let welcomeDispatched = false;
        if (isNew && body.notify_whatsapp !== false) {
          const { data: evoCfg } = await auth.admin
            .from("bv_evolution_config")
            .select("auto_on_new_client, tpl_new_client, base_url, api_key, selected_instance")
            .eq("tenant_id", auth.tenantId)
            .maybeSingle();

          if (
            evoCfg?.auto_on_new_client &&
            evoCfg.base_url &&
            evoCfg.api_key &&
            evoCfg.selected_instance
          ) {
            const msg = renderTemplate(
              evoCfg.tpl_new_client || "Olá {{nome}}! Bem-vindo(a) à {{loja}}!",
              { nome: name, loja: auth.tenantName },
            );
            const res = await dispatchEvolutionText({
              admin: auth.admin,
              tenantId: auth.tenantId,
              phoneRaw: phoneCheck.sanitized,
              message: msg,
              clientId: client.id,
              eventType: "new_client",
              maxRetries: 2,
            });
            welcomeDispatched = res.ok;
          }
        }

        return jsonResponse(req, { client, welcome_dispatched: welcomeDispatched }, null, 201);
      }

      if (req.method === "DELETE" && id) {
        const { error } = await auth.admin
          .from("bv_clients")
          .delete()
          .eq("id", id)
          .eq("tenant_id", auth.tenantId);
        if (error) return jsonResponse(req, null, "Erro ao remover cliente.", 500);
        return jsonResponse(req, { deleted: true });
      }
    }

    // =========================================================================
    // ORDERS (KANBAN + DISPAROS POR MUDANÇA DE STATUS)
    // =========================================================================
    if (resource === "orders") {
      if (req.method === "GET") {
        const { data, error } = await auth.admin
          .from("bv_orders")
          .select("*")
          .eq("tenant_id", auth.tenantId)
          .order("created_at", { ascending: false })
          .limit(200);
        if (error) return jsonResponse(req, null, "Erro ao listar pedidos.", 500);
        return jsonResponse(req, data ?? []);
      }

      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const customerName = String(body.customer_name ?? "").trim().slice(0, 100);
        if (!customerName) return jsonResponse(req, null, "Informe o nome do cliente.", 400);

        const phoneCheck = sanitizePhoneNumber(String(body.customer_phone ?? ""));
        if (!phoneCheck.valid || !phoneCheck.sanitized) {
          return jsonResponse(req, null, phoneCheck.error ?? "Telefone brasileiro inválido.", 400);
        }

        const rawItems = Array.isArray(body.items) ? body.items : [];
        if (rawItems.length === 0) {
          return jsonResponse(req, null, "Adicione ao menos um item ao pedido.", 400);
        }

        const items = rawItems.slice(0, 30).map((it: Record<string, unknown>) => ({
          name: String(it.name ?? "Item").trim().slice(0, 100),
          quantity: Math.max(1, Math.min(30, Math.round(Number(it.quantity) || 1))),
          unit_price: Math.max(0, Number(it.unit_price) || 0),
          extras: Array.isArray(it.extras) ? it.extras.map((e: unknown) => String(e).slice(0, 60)) : [],
        }));

        const subtotal = items.reduce((acc, i) => acc + i.quantity * i.unit_price, 0);
        const deliveryType = body.delivery_type === "pickup" ? "pickup" : "delivery";
        const deliveryFee = deliveryType === "pickup" ? 0 : Math.max(0, Number(body.delivery_fee) || 0);
        const total = subtotal + deliveryFee;

        const { data: client } = await auth.admin
          .from("bv_clients")
          .upsert(
            {
              tenant_id: auth.tenantId,
              name: customerName,
              phone_raw: String(body.customer_phone ?? "").trim().slice(0, 30),
              phone_sanitized: phoneCheck.sanitized,
              address: String(body.delivery_address ?? "").trim().slice(0, 200),
              neighborhood: String(body.neighborhood ?? "").trim().slice(0, 80),
              last_order_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            { onConflict: "tenant_id,phone_sanitized" },
          )
          .select("id, total_orders, total_spent")
          .single();

        const orderCode = `BV-${Math.floor(1000 + Math.random() * 9000)}`;
        const sendToProduction = Boolean(body.send_to_production);
        const nowIso = new Date().toISOString();
        const { data: order, error } = await auth.admin
          .from("bv_orders")
          .insert({
            tenant_id: auth.tenantId,
            order_code: orderCode,
            client_id: client?.id ?? null,
            customer_name: customerName,
            customer_phone_sanitized: phoneCheck.sanitized,
            delivery_type: deliveryType,
            delivery_address: String(body.delivery_address ?? "").trim().slice(0, 200),
            neighborhood: String(body.neighborhood ?? "").trim().slice(0, 80),
            payment_method: ["pix", "cartao", "dinheiro"].includes(String(body.payment_method))
              ? String(body.payment_method)
              : "pix",
            items,
            subtotal,
            delivery_fee: deliveryFee,
            total,
            status: sendToProduction ? "preparo" : "novo",
            source: "crm",
            notes: String(body.notes ?? "").trim().slice(0, 400),
            table_number: String(body.table_number ?? "").trim().slice(0, 20),
            attendant_name: String(body.attendant_name ?? "").trim().slice(0, 80),
            sent_to_production_at: sendToProduction ? nowIso : null,
          })
          .select("*")
          .single();

        if (error || !order) return jsonResponse(req, null, "Erro ao criar pedido.", 500);

        if (client) {
          await auth.admin
            .from("bv_clients")
            .update({
              total_orders: (client.total_orders ?? 0) + 1,
              total_spent: Number(client.total_spent ?? 0) + total,
            })
            .eq("id", client.id);
        }

        return jsonResponse(req, order, null, 201);
      }

      if (req.method === "PATCH" && id) {
        const body = await req.json().catch(() => ({}));
        const nextStatus = String(body.status ?? "");
        if (!VALID_ORDER_STATUSES.has(nextStatus)) {
          return jsonResponse(req, null, "Status de pedido inválido.", 400);
        }

        const orderUpdates: Record<string, unknown> = {
          status: nextStatus,
          updated_at: new Date().toISOString(),
        };
        if (nextStatus === "preparo") {
          orderUpdates.sent_to_production_at = new Date().toISOString();
        }

        const { data: order, error } = await auth.admin
          .from("bv_orders")
          .update(orderUpdates)
          .eq("id", id)
          .eq("tenant_id", auth.tenantId)
          .select("*")
          .single();

        if (error || !order) return jsonResponse(req, null, "Pedido não encontrado.", 404);

        let whatsappSent = false;
        let whatsappError: string | null = null;

        if (body.notify_whatsapp !== false && nextStatus !== "novo" && nextStatus !== "cancelado") {
          const { data: evoCfg } = await auth.admin
            .from("bv_evolution_config")
            .select("*")
            .eq("tenant_id", auth.tenantId)
            .maybeSingle();

          if (
            evoCfg?.auto_on_order_status &&
            evoCfg.base_url &&
            evoCfg.api_key &&
            evoCfg.selected_instance
          ) {
            const tplMap: Record<string, string> = {
              preparo: evoCfg.tpl_order_preparing,
              entrega: evoCfg.tpl_order_delivery,
              entregue: evoCfg.tpl_order_done,
            };
            const tpl = tplMap[nextStatus];
            if (tpl) {
              const msg = renderTemplate(tpl, {
                nome: order.customer_name,
                codigo: order.order_code,
                total: formatCurrencyBRL(Number(order.total || 0)),
                loja: auth.tenantName,
              });
              const dispatch = await dispatchEvolutionText({
                admin: auth.admin,
                tenantId: auth.tenantId,
                phoneRaw: order.customer_phone_sanitized,
                message: msg,
                clientId: order.client_id,
                orderId: order.id,
                eventType: "order_status",
                maxRetries: 2,
              });
              whatsappSent = dispatch.ok;
              whatsappError = dispatch.error ?? null;
            }
          }
        }

        return jsonResponse(req, { order, whatsapp_sent: whatsappSent, whatsapp_error: whatsappError });
      }
    }

    // =========================================================================
    // AI AGENT CONFIG (OPENAI — KEY MASKED)
    // =========================================================================
    if (resource === "ai-config") {
      if (req.method === "GET") {
        const { data: row } = await auth.admin
          .from("bv_ai_agent_config")
          .select("*")
          .eq("tenant_id", auth.tenantId)
          .maybeSingle();

        const cfg = row ?? {
          enabled: true,
          openai_api_key: "",
          model: "gpt-4o-mini",
          agent_name: "Beto · Atendente da Brasa",
          tone: "Simpático, ágil, acolhedor e objetivo",
          temperature: 0.4,
          greeting_message:
            "Fala! Bem-vindo ao nosso churrasquinho na brasa. Posso te mandar o cardápio ou já anotar seu pedido?",
          system_prompt:
            "Você é especialista em atendimento de pedidos de churrasquinho no WhatsApp.",
          auto_sync_catalog: true,
          auto_create_orders: true,
          fallback_human_message:
            "Vou chamar um atendente humano aqui da churrasqueira para continuar com você em instantes!",
        };

        return jsonResponse(req, {
          enabled: Boolean(cfg.enabled),
          has_openai_key: Boolean(cfg.openai_api_key && String(cfg.openai_api_key).trim()),
          openai_key_masked: maskSecret(cfg.openai_api_key),
          model: cfg.model,
          agent_name: cfg.agent_name,
          tone: cfg.tone,
          temperature: Number(cfg.temperature ?? 0.4),
          greeting_message: cfg.greeting_message,
          system_prompt: cfg.system_prompt,
          auto_sync_catalog: cfg.auto_sync_catalog !== false,
          auto_create_orders: cfg.auto_create_orders !== false,
          fallback_human_message: cfg.fallback_human_message,
        });
      }

      if (req.method === "PUT") {
        const body = await req.json().catch(() => ({}));
        const { data: existing } = await auth.admin
          .from("bv_ai_agent_config")
          .select("openai_api_key")
          .eq("tenant_id", auth.tenantId)
          .maybeSingle();

        const incomingKey = typeof body.openai_api_key === "string" ? body.openai_api_key.trim() : "";
        const finalKey = incomingKey || existing?.openai_api_key || "";
        const model = ALLOWED_OPENAI_MODELS.includes(body.model) ? body.model : "gpt-4o-mini";

        const payload = {
          tenant_id: auth.tenantId,
          enabled: body.enabled !== false,
          openai_api_key: finalKey,
          model,
          agent_name: String(body.agent_name ?? "Beto · Atendente da Brasa").trim().slice(0, 80),
          tone: String(body.tone ?? "Simpático, ágil e objetivo").trim().slice(0, 140),
          temperature: Math.min(1, Math.max(0, Number(body.temperature ?? 0.4))),
          greeting_message: String(body.greeting_message ?? "").trim().slice(0, 400),
          system_prompt: String(body.system_prompt ?? "").trim().slice(0, 3000),
          auto_sync_catalog: body.auto_sync_catalog !== false,
          auto_create_orders: body.auto_create_orders !== false,
          fallback_human_message: String(body.fallback_human_message ?? "").trim().slice(0, 400),
          updated_at: new Date().toISOString(),
        };

        const { data: saved, error } = await auth.admin
          .from("bv_ai_agent_config")
          .upsert(payload, { onConflict: "tenant_id" })
          .select("*")
          .single();

        if (error || !saved) return jsonResponse(req, null, "Erro ao salvar agente IA.", 500);

        return jsonResponse(req, {
          enabled: saved.enabled,
          has_openai_key: Boolean(saved.openai_api_key),
          openai_key_masked: maskSecret(saved.openai_api_key),
          model: saved.model,
          agent_name: saved.agent_name,
          tone: saved.tone,
          temperature: Number(saved.temperature),
          greeting_message: saved.greeting_message,
          system_prompt: saved.system_prompt,
          auto_sync_catalog: saved.auto_sync_catalog,
          auto_create_orders: saved.auto_create_orders,
          fallback_human_message: saved.fallback_human_message,
        });
      }
    }

    // =========================================================================
    // KNOWLEDGE BASE
    // =========================================================================
    if (resource === "knowledge") {
      if (req.method === "GET") {
        const { data, error } = await auth.admin
          .from("bv_knowledge_base")
          .select("*")
          .eq("tenant_id", auth.tenantId)
          .order("created_at", { ascending: false });
        if (error) return jsonResponse(req, null, "Erro ao listar base de conhecimento.", 500);
        return jsonResponse(req, data ?? []);
      }

      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const title = String(body.title ?? "").trim().slice(0, 120);
        const content = String(body.content ?? "").trim().slice(0, 2000);
        const category = VALID_KB_CATEGORIES.has(String(body.category)) ? String(body.category) : "faq";
        if (!title || !content) {
          return jsonResponse(req, null, "Informe título e conteúdo do artigo.", 400);
        }

        const { data, error } = await auth.admin
          .from("bv_knowledge_base")
          .insert({
            tenant_id: auth.tenantId,
            title,
            category,
            content,
            is_active: body.is_active !== false,
          })
          .select("*")
          .single();

        if (error) return jsonResponse(req, null, "Erro ao adicionar conhecimento.", 500);
        return jsonResponse(req, data, null, 201);
      }

      if (req.method === "PATCH" && id) {
        const body = await req.json().catch(() => ({}));
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (typeof body.title === "string" && body.title.trim()) updates.title = body.title.trim().slice(0, 120);
        if (typeof body.content === "string" && body.content.trim()) {
          updates.content = body.content.trim().slice(0, 2000);
        }
        if (typeof body.category === "string" && VALID_KB_CATEGORIES.has(body.category)) {
          updates.category = body.category;
        }
        if (typeof body.is_active === "boolean") updates.is_active = body.is_active;

        const { data, error } = await auth.admin
          .from("bv_knowledge_base")
          .update(updates)
          .eq("id", id)
          .eq("tenant_id", auth.tenantId)
          .select("*")
          .single();

        if (error || !data) return jsonResponse(req, null, "Item não encontrado.", 404);
        return jsonResponse(req, data);
      }

      if (req.method === "DELETE" && id) {
        const { error } = await auth.admin
          .from("bv_knowledge_base")
          .delete()
          .eq("id", id)
          .eq("tenant_id", auth.tenantId);
        if (error) return jsonResponse(req, null, "Erro ao excluir item.", 500);
        return jsonResponse(req, { deleted: true });
      }
    }

    // =========================================================================
    // WORKFLOW (5 NÓS CONFIGURÁVEIS)
    // =========================================================================
    if (resource === "workflow") {
      if (req.method === "GET") {
        const { data: row } = await auth.admin
          .from("bv_workflows")
          .select("*")
          .eq("tenant_id", auth.tenantId)
          .maybeSingle();

        if (!row) {
          return jsonResponse(req, {
            name: "Fluxo Principal · Pedidos WhatsApp IA",
            is_active: true,
            nodes: DEFAULT_WORKFLOW_NODES,
            edges: DEFAULT_WORKFLOW_EDGES,
          });
        }

        return jsonResponse(req, row);
      }

      if (req.method === "PUT") {
        const body = await req.json().catch(() => ({}));
        const nodes = Array.isArray(body.nodes) && body.nodes.length > 0
          ? body.nodes
          : DEFAULT_WORKFLOW_NODES;
        const edges = Array.isArray(body.edges) && body.edges.length > 0
          ? body.edges
          : DEFAULT_WORKFLOW_EDGES;

        const { data, error } = await auth.admin
          .from("bv_workflows")
          .upsert(
            {
              tenant_id: auth.tenantId,
              name: String(body.name ?? "Fluxo Principal · Pedidos WhatsApp IA").trim().slice(0, 120),
              is_active: body.is_active !== false,
              nodes,
              edges,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "tenant_id" },
          )
          .select("*")
          .single();

        if (error || !data) return jsonResponse(req, null, "Erro ao salvar workflow.", 500);
        return jsonResponse(req, data);
      }
    }

    // =========================================================================
    // ATTENDANTS (GARÇONS / ATENDENTES MOBILE)
    // =========================================================================
    if (resource === "attendants") {
      if (req.method === "GET") {
        const { data, error } = await auth.admin
          .from("bv_attendants")
          .select("*")
          .eq("tenant_id", auth.tenantId)
          .order("name", { ascending: true });
        if (error) return jsonResponse(req, null, "Erro ao listar atendentes.", 500);
        return jsonResponse(req, data ?? []);
      }

      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const name = String(body.name ?? "").trim().slice(0, 80);
        const pin = String(body.pin ?? "").replace(/\D/g, "").slice(0, 6);
        if (name.length < 2) {
          return jsonResponse(req, null, "Informe o nome do atendente.", 400);
        }
        if (pin.length < 4) {
          return jsonResponse(req, null, "O PIN do atendente deve ter 4 a 6 dígitos.", 400);
        }

        const { data, error } = await auth.admin
          .from("bv_attendants")
          .insert({
            tenant_id: auth.tenantId,
            name,
            pin,
            is_active: body.is_active !== false,
          })
          .select("*")
          .single();
        if (error) return jsonResponse(req, null, "Erro ao cadastrar atendente.", 500);
        return jsonResponse(req, data, null, 201);
      }

      if (req.method === "PATCH" && id) {
        const body = await req.json().catch(() => ({}));
        const updates: Record<string, unknown> = {};
        if (typeof body.name === "string" && body.name.trim().length >= 2) {
          updates.name = body.name.trim().slice(0, 80);
        }
        if (typeof body.pin === "string") {
          const cleanPin = body.pin.replace(/\D/g, "").slice(0, 6);
          if (cleanPin.length < 4) {
            return jsonResponse(req, null, "PIN deve ter 4 a 6 dígitos.", 400);
          }
          updates.pin = cleanPin;
        }
        if (typeof body.is_active === "boolean") {
          updates.is_active = body.is_active;
        }

        const { data, error } = await auth.admin
          .from("bv_attendants")
          .update(updates)
          .eq("id", id)
          .eq("tenant_id", auth.tenantId)
          .select("*")
          .single();
        if (error || !data) return jsonResponse(req, null, "Atendente não encontrado.", 404);
        return jsonResponse(req, data);
      }

      if (req.method === "DELETE" && id) {
        const { error } = await auth.admin
          .from("bv_attendants")
          .delete()
          .eq("id", id)
          .eq("tenant_id", auth.tenantId);
        if (error) return jsonResponse(req, null, "Erro ao excluir atendente.", 500);
        return jsonResponse(req, { deleted: true });
      }
    }

    // =========================================================================
    // MESSAGES LOGS
    // =========================================================================
    if (resource === "messages" && req.method === "GET") {
      const { data, error } = await auth.admin
        .from("bv_messages")
        .select("*")
        .eq("tenant_id", auth.tenantId)
        .order("created_at", { ascending: false })
        .limit(150);
      if (error) return jsonResponse(req, null, "Erro ao carregar histórico de mensagens.", 500);
      return jsonResponse(req, data ?? []);
    }

    return jsonResponse(req, null, "Recurso ou método não encontrado.", 404);
  } catch {
    return jsonResponse(req, null, "Erro interno no serviço CRM.", 500);
  }
});
