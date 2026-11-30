const ALLOWED_HOST_SUFFIXES = [
  ".run.app",
  ".aistudio.google.com",
  ".supabase.co",
  ".vercel.app",
  ".netlify.app",
  ".web.app",
  ".firebaseapp.com",
  ".pages.dev",
];

function isAllowedOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1") return true;
    if (ALLOWED_HOST_SUFFIXES.some((s) => host.endsWith(s))) return true;

    const customAllowed = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (customAllowed.includes(origin.toLowerCase()) || customAllowed.includes(host)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getCorsHeaders(
  req: Request,
  options: { allowPublicWildcard?: boolean } = {},
): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, x-webhook-secret",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Vary": "Origin",
  };

  if (origin && isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  } else if (options.allowPublicWildcard) {
    headers["Access-Control-Allow-Origin"] = origin || "*";
  }

  return headers;
}

export function handleCors(
  req: Request,
  options: { allowPublicWildcard?: boolean } = {},
): Response | null {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: getCorsHeaders(req, options) });
  }
  return null;
}

export function jsonResponse(
  req: Request,
  data: unknown,
  error: string | null = null,
  status = 200,
  options: { allowPublicWildcard?: boolean } = {},
): Response {
  return new Response(JSON.stringify({ data, error }), {
    status,
    headers: {
      ...getCorsHeaders(req, options),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}
