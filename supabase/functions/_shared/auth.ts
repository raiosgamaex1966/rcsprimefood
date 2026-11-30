import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

export interface AuthContext {
  admin: SupabaseClient;
  userId: string;
  userEmail: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  role: string;
}

export function createAdminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !serviceKey) {
    throw new Error("Configuração do servidor incompleta.");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function verifyUserJwt(req: Request): Promise<{
  admin: SupabaseClient;
  userId: string;
  userEmail: string;
} | null> {
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) {
    return null;
  }

  return {
    admin,
    userId: data.user.id,
    userEmail: data.user.email ?? "",
  };
}

export async function requireTenantAuth(req: Request): Promise<AuthContext | null> {
  const verified = await verifyUserJwt(req);
  if (!verified) return null;

  const { data: membership, error: memErr } = await verified.admin
    .from("bv_tenant_members")
    .select("tenant_id, role")
    .eq("user_id", verified.userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (memErr || !membership?.tenant_id) {
    return null;
  }

  const { data: tenant, error: tenErr } = await verified.admin
    .from("bv_tenants")
    .select("id, slug, name")
    .eq("id", membership.tenant_id)
    .single();

  if (tenErr || !tenant) {
    return null;
  }

  return {
    admin: verified.admin,
    userId: verified.userId,
    userEmail: verified.userEmail,
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    tenantName: tenant.name,
    role: membership.role,
  };
}
