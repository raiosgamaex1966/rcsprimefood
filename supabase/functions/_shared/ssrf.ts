export interface UrlValidationResult {
  valid: boolean;
  normalized: string | null;
  error?: string;
}

function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateIpv6(host: string): boolean {
  if (!host.includes(":")) return false;
  const h = host.toLowerCase();
  if (h === "::" || h === "::1") return true;
  if (/^0+(:0+)*:0*1$/.test(h) || /^0+(:0+)*$/.test(h)) return true;
  // IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (h.startsWith("::ffff:") || h.startsWith("0:0:0:0:0:ffff:")) return true;
  // Unique Local Addresses (fc00::/7 -> fc.. or fd..) and Link-Local (fe80::/10 -> fe8..feb)
  if (/^(fc|fd)[0-9a-f]{2}:/.test(h)) return true;
  if (/^fe[89ab][0-9a-f]:/.test(h)) return true;
  return false;
}

export function validateSafeExternalUrl(raw: string | null | undefined): UrlValidationResult {
  if (!raw || typeof raw !== "string" || !raw.trim()) {
    return { valid: false, normalized: null, error: "URL da Evolution API não informada." };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { valid: false, normalized: null, error: "URL inválida. Informe uma URL completa com https://." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, normalized: null, error: "Apenas protocolos HTTP ou HTTPS são permitidos." };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, normalized: null, error: "Credenciais na URL não são permitidas." };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host === "metadata.google.internal" ||
    host === "metadata.goog" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost") ||
    isPrivateIpv4(host) ||
    isPrivateIpv6(host)
  ) {
    return {
      valid: false,
      normalized: null,
      error: "Endereços locais ou redes privadas não são permitidos por segurança.",
    };
  }

  const normalized = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
  return { valid: true, normalized };
}

/**
 * Sanitiza URLs de mídia (banner, logotipo, foto de produto) bloqueando esquemas inseguros
 * como javascript:, vbscript: e data:.
 */
export function sanitizeMediaUrl(raw: unknown): string {
  const val = String(raw ?? "").trim().slice(0, 500);
  if (!val) return "";
  if (val.startsWith("/src/assets/") || val.startsWith("/assets/")) {
    return val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}
