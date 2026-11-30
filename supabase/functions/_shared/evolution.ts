import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sanitizePhoneNumber } from "./phone.ts";
import { validateSafeExternalUrl } from "./ssrf.ts";
import {
  clampAntiBanSettings,
  computeTypingDelayMs,
  evaluateAntiBanGuard,
  getBrasiliaHour,
  resolveSpintax,
} from "./antiban.ts";

export function maskSecret(secret: string | null | undefined): string {
  const clean = String(secret ?? "").trim();
  if (!clean) return "";
  if (clean.length <= 4) return "••••";
  return `••••••••${clean.slice(-4)}`;
}

export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template
    .replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ ([!?,.;:])/g, "$1")
    .trim();
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number.isFinite(value) ? value : 0);
}

export interface EvolutionInstanceInfo {
  instanceName: string;
  status: string;
  ownerJid: string;
  profileName: string;
}

export function normalizeEvolutionInstances(rawJson: unknown): EvolutionInstanceInfo[] {
  const obj = rawJson as Record<string, unknown> | null;
  const rawList = Array.isArray(rawJson)
    ? rawJson
    : Array.isArray(obj?.instances)
      ? obj.instances
      : Array.isArray(obj?.data)
        ? obj.data
        : Array.isArray(obj?.response)
          ? obj.response
          : [];

  return rawList
    .map((item: unknown) => {
      const rec = (item ?? {}) as Record<string, unknown>;
      const inst = ((rec.instance as Record<string, unknown> | undefined) ?? rec) as Record<
        string,
        unknown
      >;
      return {
        instanceName: String(inst.instanceName ?? inst.name ?? "").trim(),
        status: String(inst.status ?? inst.connectionStatus ?? inst.state ?? "unknown"),
        ownerJid: String(inst.owner ?? inst.ownerJid ?? ""),
        profileName: String(inst.profileName ?? ""),
      };
    })
    .filter((i: EvolutionInstanceInfo) => i.instanceName.length > 0);
}

export async function fetchEvolutionInstancesReadOnly(
  baseUrlRaw: string,
  apiKey: string,
): Promise<{ instances: EvolutionInstanceInfo[]; error: string | null }> {
  const urlCheck = validateSafeExternalUrl(baseUrlRaw);
  if (!urlCheck.valid || !urlCheck.normalized) {
    return { instances: [], error: urlCheck.error ?? "Base URL inválida." };
  }
  if (!apiKey.trim()) {
    return { instances: [], error: "API Key Global não informada." };
  }

  const endpoint = `${urlCheck.normalized}/instance/fetchInstances`;
  try {
    const resp = await fetch(endpoint, {
      method: "GET",
      headers: {
        apikey: apiKey.trim(),
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(12_000),
    });

    if (!resp.ok) {
      const txt = await resp.text().catch(() => "");
      return {
        instances: [],
        error: `Evolution API retornou HTTP ${resp.status}${txt ? `: ${txt.slice(0, 120)}` : ""}`,
      };
    }

    const rawJson = await resp.json();
    const instances = normalizeEvolutionInstances(rawJson);
    return { instances, error: null };
  } catch (err) {
    return {
      instances: [],
      error: `Falha ao conectar na Evolution API: ${err instanceof Error ? err.message : "Erro de rede"}`,
    };
  }
}

export async function getAntiBanUsage(
  admin: SupabaseClient,
  tenantId: string,
): Promise<{ sent_last_hour: number; sent_today: number }> {
  const now = Date.now();
  const oneHourAgo = new Date(now - 60 * 60 * 1000).toISOString();
  const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();

  const [hourRes, dayRes] = await Promise.all([
    admin
      .from("bv_messages")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("direction", "outbound")
      .eq("status", "sent")
      .gte("created_at", oneHourAgo),
    admin
      .from("bv_messages")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("direction", "outbound")
      .eq("status", "sent")
      .gte("created_at", oneDayAgo),
  ]);

  return {
    sent_last_hour: hourRes.count ?? 0,
    sent_today: dayRes.count ?? 0,
  };
}

export interface DispatchParams {
  admin: SupabaseClient;
  tenantId: string;
  phoneRaw: string;
  message: string;
  recipientName?: string;
  clientId?: string | null;
  orderId?: string | null;
  eventType:
    | "manual"
    | "bulk"
    | "new_client"
    | "order_created"
    | "order_status"
    | "ai_reply";
  maxRetries?: number;
  delayAppliedMs?: number;
  enforceAntiBan?: boolean;
}

export interface DispatchResult {
  ok: boolean;
  status: "sent" | "failed" | "skipped_antiban";
  httpStatus: number;
  messageId: string | null;
  phoneSanitized: string | null;
  attempts: number;
  delayAppliedMs: number;
  antibanReason?: string;
  error?: string;
}

export async function dispatchEvolutionText(params: DispatchParams): Promise<DispatchResult> {
  const phoneCheck = sanitizePhoneNumber(params.phoneRaw);
  if (!phoneCheck.valid || !phoneCheck.sanitized) {
    return {
      ok: false,
      status: "failed",
      httpStatus: 400,
      messageId: null,
      phoneSanitized: null,
      attempts: 0,
      delayAppliedMs: 0,
      error: phoneCheck.error ?? "Número de telefone brasileiro inválido.",
    };
  }

  const phoneSanitized = phoneCheck.sanitized;

  const { data: evoCfg } = await params.admin
    .from("bv_evolution_config")
    .select("*")
    .eq("tenant_id", params.tenantId)
    .maybeSingle();

  if (!evoCfg || !evoCfg.base_url || !evoCfg.api_key || !evoCfg.selected_instance) {
    const errMsg = "Evolution API não configurada (informe Base URL, API Key e selecione a instância).";
    const { data: logRow } = await params.admin
      .from("bv_messages")
      .insert({
        tenant_id: params.tenantId,
        client_id: params.clientId ?? null,
        order_id: params.orderId ?? null,
        direction: "outbound",
        event_type: params.eventType,
        message: params.message,
        phone_sanitized: phoneSanitized,
        instance_name: evoCfg?.selected_instance ?? "",
        status: "failed",
        error_detail: errMsg,
        delay_applied_ms: params.delayAppliedMs ?? 0,
        attempts: 0,
      })
      .select("id")
      .single();

    return {
      ok: false,
      status: "failed",
      httpStatus: 400,
      messageId: logRow?.id ?? null,
      phoneSanitized,
      attempts: 0,
      delayAppliedMs: params.delayAppliedMs ?? 0,
      error: errMsg,
    };
  }

  const urlCheck = validateSafeExternalUrl(evoCfg.base_url);
  if (!urlCheck.valid || !urlCheck.normalized) {
    return {
      ok: false,
      status: "failed",
      httpStatus: 400,
      messageId: null,
      phoneSanitized,
      attempts: 0,
      delayAppliedMs: 0,
      error: urlCheck.error ?? "Base URL da Evolution API inválida.",
    };
  }

  const antiBan = clampAntiBanSettings(evoCfg);
  const isBulk = params.eventType === "bulk";
  const shouldEnforceAntiBan = params.enforceAntiBan !== false;

  // Resolve {{nome}} sempre (evitando enviar "{{nome}}" literal se o nome não for informado)
  let resolvedText = renderTemplate(params.message, {
    nome: (params.recipientName ?? "").trim(),
  });
  if (antiBan.spintax_enabled && (params.eventType === "manual" || params.eventType === "bulk")) {
    resolvedText = resolveSpintax(resolvedText);
  }

  if (shouldEnforceAntiBan && antiBan.antiban_enabled) {
    const usage = await getAntiBanUsage(params.admin, params.tenantId);

    let wasRecentlySentToPhone = false;
    if (isBulk && antiBan.dedup_window_hours > 0) {
      const since = new Date(
        Date.now() - antiBan.dedup_window_hours * 60 * 60 * 1000,
      ).toISOString();
      const { count } = await params.admin
        .from("bv_messages")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", params.tenantId)
        .eq("direction", "outbound")
        .eq("status", "sent")
        .eq("phone_sanitized", phoneSanitized)
        .gte("created_at", since);
      wasRecentlySentToPhone = (count ?? 0) > 0;
    }

    const guard = evaluateAntiBanGuard({
      settings: antiBan,
      sentLastHour: usage.sent_last_hour,
      sentToday: usage.sent_today,
      currentHourBrt: getBrasiliaHour(),
      isBulk,
      wasRecentlySentToPhone,
    });

    if (!guard.allowed) {
      const { data: logRow } = await params.admin
        .from("bv_messages")
        .insert({
          tenant_id: params.tenantId,
          client_id: params.clientId ?? null,
          order_id: params.orderId ?? null,
          direction: "outbound",
          event_type: params.eventType,
          message: resolvedText,
          phone_sanitized: phoneSanitized,
          instance_name: evoCfg.selected_instance,
          status: "skipped_antiban",
          antiban_reason: guard.reason ?? "Bloqueado pelo motor Anti-Ban.",
          delay_applied_ms: params.delayAppliedMs ?? 0,
          attempts: 0,
        })
        .select("id")
        .single();

      return {
        ok: false,
        status: "skipped_antiban",
        httpStatus: 429,
        messageId: logRow?.id ?? null,
        phoneSanitized,
        attempts: 0,
        delayAppliedMs: params.delayAppliedMs ?? 0,
        antibanReason: guard.reason,
        error: guard.reason,
      };
    }
  }

  const typingMs = antiBan.simulate_typing ? computeTypingDelayMs(resolvedText) : 0;
  const maxRetries = Math.min(3, Math.max(1, Math.round(params.maxRetries ?? 2)));
  const endpoint = `${urlCheck.normalized}/message/sendText/${encodeURIComponent(evoCfg.selected_instance)}`;

  // Evolution API v2 native payload (delay ativa presença "composing" nativamente no Baileys)
  const v2Payload: Record<string, unknown> = {
    number: phoneSanitized,
    text: resolvedText,
  };
  if (typingMs > 0) {
    v2Payload.delay = typingMs;
  }

  // Evolution API v1 fallback payload
  const v1Payload = {
    number: phoneSanitized,
    options: {
      delay: typingMs > 0 ? typingMs : 1200,
      presence: "composing",
    },
    textMessage: {
      text: resolvedText,
    },
  };

  let attempts = 0;
  let lastError = "";
  let succeeded = false;

  while (attempts < maxRetries && !succeeded) {
    attempts += 1;
    try {
      let resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: evoCfg.api_key,
        },
        body: JSON.stringify(v2Payload),
        signal: AbortSignal.timeout(12_000),
      });

      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        if (
          (resp.status === 400 || resp.status === 422) &&
          /textMessage|options|property|must be|required|instance requires|bad request/i.test(errBody)
        ) {
          resp = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: evoCfg.api_key,
            },
            body: JSON.stringify(v1Payload),
            signal: AbortSignal.timeout(12_000),
          });
          if (!resp.ok) {
            const v1Err = await resp.text().catch(() => "");
            lastError = `Evolution HTTP ${resp.status}: ${v1Err.slice(0, 140)}`;
          } else {
            succeeded = true;
          }
        } else {
          lastError = `Evolution HTTP ${resp.status}: ${errBody.slice(0, 140)}`;
        }
      } else {
        succeeded = true;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message.slice(0, 140) : "Erro de rede ao enviar";
    }

    if (!succeeded && attempts < maxRetries) {
      await new Promise((r) => setTimeout(r, 400 * attempts));
    }
  }

  const { data: logRow } = await params.admin
    .from("bv_messages")
    .insert({
      tenant_id: params.tenantId,
      client_id: params.clientId ?? null,
      order_id: params.orderId ?? null,
      direction: "outbound",
      event_type: params.eventType,
      message: resolvedText,
      phone_sanitized: phoneSanitized,
      instance_name: evoCfg.selected_instance,
      status: succeeded ? "sent" : "failed",
      error_detail: succeeded ? null : lastError,
      delay_applied_ms: params.delayAppliedMs ?? 0,
      attempts,
    })
    .select("id")
    .single();

  return {
    ok: succeeded,
    status: succeeded ? "sent" : "failed",
    httpStatus: succeeded ? 200 : 502,
    messageId: logRow?.id ?? null,
    phoneSanitized,
    attempts,
    delayAppliedMs: params.delayAppliedMs ?? 0,
    error: succeeded ? undefined : lastError,
  };
}
