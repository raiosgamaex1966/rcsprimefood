import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireTenantAuth } from "../_shared/auth.ts";
import { validateSafeExternalUrl } from "../_shared/ssrf.ts";
import { clampAntiBanSettings } from "../_shared/antiban.ts";
import {
  fetchEvolutionInstancesReadOnly,
  getAntiBanUsage,
  maskSecret,
} from "../_shared/evolution.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const auth = await requireTenantAuth(req);
    if (!auth) {
      return jsonResponse(req, null, "Sessão inválida ou expirada.", 401);
    }

    // GET: retorna configuração segura (API Key mascarada) + cotas Anti-Ban em tempo real
    if (req.method === "GET") {
      const [{ data: cfg }, usage] = await Promise.all([
        auth.admin
          .from("bv_evolution_config")
          .select("*")
          .eq("tenant_id", auth.tenantId)
          .maybeSingle(),
        getAntiBanUsage(auth.admin, auth.tenantId),
      ]);

      const antiBan = clampAntiBanSettings(cfg);
      return jsonResponse(req, {
        base_url: cfg?.base_url ?? "",
        has_api_key: Boolean(cfg?.api_key && String(cfg.api_key).trim()),
        api_key_masked: maskSecret(cfg?.api_key),
        selected_instance: cfg?.selected_instance ?? "",
        auto_on_new_client: Boolean(cfg?.auto_on_new_client),
        auto_on_order_created: cfg?.auto_on_order_created !== false,
        auto_on_order_status: cfg?.auto_on_order_status !== false,
        tpl_new_client:
          cfg?.tpl_new_client ??
          "Olá {{nome}}! Seja bem-vindo(a) à {{loja}}. Quando bater aquela vontade de churrasquinho na brasa, é só chamar por aqui!",
        tpl_order_created:
          cfg?.tpl_order_created ??
          "Olá {{nome}}! Recebemos seu pedido #{{codigo}} no valor de {{total}}. Já acendemos a brasa para o preparo!",
        tpl_order_preparing:
          cfg?.tpl_order_preparing ??
          "Fogo na brasa! Seu pedido #{{codigo}} já está sendo assado na {{loja}}.",
        tpl_order_delivery:
          cfg?.tpl_order_delivery ??
          "Oba, {{nome}}! Seu pedido #{{codigo}} acabou de sair quentinho para entrega.",
        tpl_order_done:
          cfg?.tpl_order_done ??
          "Pedido #{{codigo}} entregue! Bom apetite e obrigado por escolher a {{loja}}.",
        ...antiBan,
        usage,
      });
    }

    // PUT: salva Base URL (com guard SSRF), API Key, Instância selecionada, Eventos e Anti-Ban
    if (req.method === "PUT") {
      const body = await req.json().catch(() => ({}));
      const { data: existing } = await auth.admin
        .from("bv_evolution_config")
        .select("*")
        .eq("tenant_id", auth.tenantId)
        .maybeSingle();

      let normalizedUrl = existing?.base_url ?? "";
      if (typeof body.base_url === "string") {
        const trimmed = body.base_url.trim();
        if (!trimmed) {
          normalizedUrl = "";
        } else {
          const check = validateSafeExternalUrl(trimmed);
          if (!check.valid || !check.normalized) {
            return jsonResponse(req, null, check.error ?? "Base URL inválida.", 400);
          }
          normalizedUrl = check.normalized;
        }
      }

      const incomingKey = typeof body.api_key === "string" ? body.api_key.trim() : "";
      const finalKey = incomingKey || existing?.api_key || "";
      const antiBan = clampAntiBanSettings({ ...existing, ...body });

      const payload = {
        tenant_id: auth.tenantId,
        base_url: normalizedUrl,
        api_key: finalKey,
        selected_instance:
          typeof body.selected_instance === "string"
            ? body.selected_instance.trim().slice(0, 100)
            : existing?.selected_instance ?? "",
        auto_on_new_client:
          typeof body.auto_on_new_client === "boolean"
            ? body.auto_on_new_client
            : Boolean(existing?.auto_on_new_client),
        auto_on_order_created:
          typeof body.auto_on_order_created === "boolean"
            ? body.auto_on_order_created
            : existing?.auto_on_order_created !== false,
        auto_on_order_status:
          typeof body.auto_on_order_status === "boolean"
            ? body.auto_on_order_status
            : existing?.auto_on_order_status !== false,
        tpl_new_client:
          typeof body.tpl_new_client === "string"
            ? body.tpl_new_client.trim().slice(0, 800)
            : existing?.tpl_new_client ?? "Olá {{nome}}! Bem-vindo(a) à {{loja}}!",
        tpl_order_created:
          typeof body.tpl_order_created === "string"
            ? body.tpl_order_created.trim().slice(0, 800)
            : existing?.tpl_order_created ??
              "Olá {{nome}}! Recebemos seu pedido #{{codigo}} no valor de {{total}}.",
        tpl_order_preparing:
          typeof body.tpl_order_preparing === "string"
            ? body.tpl_order_preparing.trim().slice(0, 800)
            : existing?.tpl_order_preparing ??
              "Fogo na brasa! Seu pedido #{{codigo}} já está sendo assado na {{loja}}.",
        tpl_order_delivery:
          typeof body.tpl_order_delivery === "string"
            ? body.tpl_order_delivery.trim().slice(0, 800)
            : existing?.tpl_order_delivery ??
              "Oba, {{nome}}! Seu pedido #{{codigo}} acabou de sair quentinho para entrega.",
        tpl_order_done:
          typeof body.tpl_order_done === "string"
            ? body.tpl_order_done.trim().slice(0, 800)
            : existing?.tpl_order_done ??
              "Pedido #{{codigo}} entregue! Bom apetite e obrigado por escolher a {{loja}}.",
        ...antiBan,
        updated_at: new Date().toISOString(),
      };

      const { data: saved, error } = await auth.admin
        .from("bv_evolution_config")
        .upsert(payload, { onConflict: "tenant_id" })
        .select("*")
        .single();

      if (error || !saved) {
        return jsonResponse(req, null, "Erro ao salvar configuração da Evolution API.", 500);
      }

      const usage = await getAntiBanUsage(auth.admin, auth.tenantId);

      return jsonResponse(req, {
        base_url: saved.base_url,
        has_api_key: Boolean(saved.api_key),
        api_key_masked: maskSecret(saved.api_key),
        selected_instance: saved.selected_instance,
        auto_on_new_client: saved.auto_on_new_client,
        auto_on_order_created: saved.auto_on_order_created,
        auto_on_order_status: saved.auto_on_order_status,
        tpl_new_client: saved.tpl_new_client,
        tpl_order_created: saved.tpl_order_created,
        tpl_order_preparing: saved.tpl_order_preparing,
        tpl_order_delivery: saved.tpl_order_delivery,
        tpl_order_done: saved.tpl_order_done,
        ...clampAntiBanSettings(saved),
        usage,
      });
    }

    // POST: EXCLUSIVAMENTE SOMENTE LEITURA — Listar instâncias via GET /instance/fetchInstances
    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      if (body.action !== "list_instances") {
        return jsonResponse(
          req,
          null,
          "Ação não permitida. Somente listagem de instâncias é suportada.",
          400,
        );
      }

      const { data: existing } = await auth.admin
        .from("bv_evolution_config")
        .select("base_url, api_key")
        .eq("tenant_id", auth.tenantId)
        .maybeSingle();

      const incomingUrl = typeof body.base_url === "string" ? body.base_url.trim() : "";
      const incomingKey = typeof body.api_key === "string" ? body.api_key.trim() : "";
      const baseUrl = incomingUrl || String(existing?.base_url ?? "").trim();
      const apiKey = incomingKey || String(existing?.api_key ?? "").trim();

      const { instances, error } = await fetchEvolutionInstancesReadOnly(baseUrl, apiKey);
      if (error) {
        return jsonResponse(req, { instances: [] }, error, 400);
      }

      return jsonResponse(req, { instances }, null, 200);
    }

    return jsonResponse(req, null, "Método não suportado.", 405);
  } catch {
    return jsonResponse(req, null, "Erro interno ao acessar configurações da Evolution API.", 500);
  }
});
