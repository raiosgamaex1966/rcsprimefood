import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireTenantAuth } from "../_shared/auth.ts";
import { dispatchEvolutionText } from "../_shared/evolution.ts";
import { clampAntiBanSettings, computeRandomDelayMs } from "../_shared/antiban.ts";

const MAX_SERVER_BATCH_WAIT_MS = 35_000;

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST") {
    return jsonResponse(req, null, "Método não permitido.", 405);
  }

  try {
    const auth = await requireTenantAuth(req);
    if (!auth) {
      return jsonResponse(req, null, "Sessão inválida ou expirada.", 401);
    }

    const body = await req.json().catch(() => ({}));
    const message = String(body.message ?? "").trim();
    if (!message) {
      return jsonResponse(req, null, "Informe o texto da mensagem.", 400);
    }

    const retries = Math.min(3, Math.max(1, Math.round(Number(body.retries ?? 2))));

    // Modo Lote Direto (recipients[])
    if (Array.isArray(body.recipients) && body.recipients.length > 0) {
      const { data: evoCfg } = await auth.admin
        .from("bv_evolution_config")
        .select("*")
        .eq("tenant_id", auth.tenantId)
        .maybeSingle();

      const antiBan = clampAntiBanSettings(evoCfg);
      const recipients = body.recipients.slice(0, 50) as Array<{
        phone?: string;
        name?: string;
        client_id?: string | null;
      }>;

      const results = [];
      let sent = 0;
      let failed = 0;
      let skipped_antiban = 0;
      let elapsedWaitMs = 0;

      for (let i = 0; i < recipients.length; i += 1) {
        const rec = recipients[i];
        let delayAppliedMs = 0;

        if (i > 0 && antiBan.antiban_enabled && elapsedWaitMs < MAX_SERVER_BATCH_WAIT_MS) {
          const desired = computeRandomDelayMs(
            Math.min(antiBan.delay_min_sec, 6),
            Math.min(antiBan.delay_max_sec, 10),
          );
          const remainingBudget = MAX_SERVER_BATCH_WAIT_MS - elapsedWaitMs;
          delayAppliedMs = Math.min(desired, remainingBudget);
          if (delayAppliedMs > 0) {
            await new Promise((r) => setTimeout(r, delayAppliedMs));
            elapsedWaitMs += delayAppliedMs;
          }
        }

        const res = await dispatchEvolutionText({
          admin: auth.admin,
          tenantId: auth.tenantId,
          phoneRaw: String(rec.phone ?? ""),
          message,
          recipientName: rec.name ? String(rec.name) : undefined,
          clientId: rec.client_id ?? null,
          eventType: "bulk",
          maxRetries: retries,
          delayAppliedMs,
        });

        if (res.status === "sent") sent += 1;
        else if (res.status === "skipped_antiban") skipped_antiban += 1;
        else failed += 1;

        results.push({
          phone: rec.phone,
          phone_sanitized: res.phoneSanitized,
          message_id: res.messageId,
          status: res.status,
          attempts: res.attempts,
          delay_applied_ms: res.delayAppliedMs,
          antiban_reason: res.antibanReason ?? null,
          error: res.error ?? null,
        });
      }

      return jsonResponse(req, { sent, failed, skipped_antiban, results }, null, 200);
    }

    // Modo Individual ou Passo Cadenciado em Massa
    const eventType = body.event_type === "bulk" ? "bulk" : "manual";
    const delayAppliedMs = Math.max(0, Math.round(Number(body.delay_applied_ms ?? 0)));

    const result = await dispatchEvolutionText({
      admin: auth.admin,
      tenantId: auth.tenantId,
      phoneRaw: String(body.phone ?? ""),
      message,
      recipientName: body.recipient_name ? String(body.recipient_name) : undefined,
      clientId: body.client_id ?? null,
      orderId: body.order_id ?? null,
      eventType,
      maxRetries: retries,
      delayAppliedMs,
    });

    if (!result.ok) {
      return jsonResponse(
        req,
        {
          message_id: result.messageId,
          phone_sanitized: result.phoneSanitized,
          status: result.status,
          antiban_reason: result.antibanReason ?? null,
          attempts: result.attempts,
          delay_applied_ms: result.delayAppliedMs,
        },
        result.error ?? "Falha ao enviar mensagem.",
        result.httpStatus,
      );
    }

    return jsonResponse(
      req,
      {
        message_id: result.messageId,
        phone_sanitized: result.phoneSanitized,
        status: result.status,
        attempts: result.attempts,
        delay_applied_ms: result.delayAppliedMs,
      },
      null,
      200,
    );
  } catch {
    return jsonResponse(req, null, "Erro interno ao enviar mensagem WhatsApp.", 500);
  }
});
