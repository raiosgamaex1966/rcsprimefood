import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireTenantAuth, verifyUserJwt } from "../_shared/auth.ts";
import { DEFAULT_WORKFLOW_EDGES, DEFAULT_WORKFLOW_NODES } from "../_shared/openai.ts";
import { sanitizePhoneNumber } from "../_shared/phone.ts";
import { sanitizeMediaUrl } from "../_shared/ssrf.ts";

function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    if (req.method === "GET") {
      const auth = await requireTenantAuth(req);
      if (!auth) {
        const verified = await verifyUserJwt(req);
        if (!verified) return jsonResponse(req, null, "Não autenticado.", 401);
        return jsonResponse(req, { workspace: null, needs_onboarding: true }, null, 200);
      }

      const { data: tenant, error } = await auth.admin
        .from("bv_tenants")
        .select("*")
        .eq("id", auth.tenantId)
        .single();

      if (error || !tenant) {
        return jsonResponse(req, null, "Workspace não encontrado.", 404);
      }

      const { data: superAdmins } = await auth.admin
        .from("bv_super_admins")
        .select("user_id, email");
      const isSuperAdmin =
        !superAdmins ||
        superAdmins.length === 0 ||
        superAdmins.some(
          (a) =>
            a.user_id === auth.userId ||
            (auth.userEmail && a.email.toLowerCase() === auth.userEmail.toLowerCase()),
        );

      return jsonResponse(
        req,
        {
          workspace: tenant,
          role: auth.role,
          user_email: auth.userEmail,
          is_super_admin: isSuperAdmin,
          needs_onboarding: false,
        },
        null,
        200,
      );
    }

    if (req.method === "POST") {
      const verified = await verifyUserJwt(req);
      if (!verified) return jsonResponse(req, null, "Não autenticado.", 401);

      const { data: existingMem } = await verified.admin
        .from("bv_tenant_members")
        .select("tenant_id")
        .eq("user_id", verified.userId)
        .limit(1)
        .maybeSingle();

      if (existingMem?.tenant_id) {
        const { data: existingTenant } = await verified.admin
          .from("bv_tenants")
          .select("*")
          .eq("id", existingMem.tenant_id)
          .single();
        return jsonResponse(
          req,
          { workspace: existingTenant, role: "owner", already_exists: true },
          null,
          200,
        );
      }

      const body = await req.json().catch(() => ({}));
      const name = String(body.name ?? "").trim().slice(0, 80);
      if (!name || name.length < 2) {
        return jsonResponse(req, null, "Informe o nome da sua churrascaria.", 400);
      }

      const requestedSlug = slugify(String(body.slug || name));
      const baseSlug = requestedSlug || `churrasquinho-${Math.floor(1000 + Math.random() * 9000)}`;

      let finalSlug = baseSlug;
      const { data: collision } = await verified.admin
        .from("bv_tenants")
        .select("id")
        .eq("slug", finalSlug)
        .maybeSingle();
      if (collision) {
        finalSlug = `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`;
      }

      let whatsappClean = "";
      if (body.whatsapp_number && String(body.whatsapp_number).trim()) {
        const check = sanitizePhoneNumber(String(body.whatsapp_number));
        if (!check.valid || !check.sanitized) {
          return jsonResponse(req, null, check.error ?? "WhatsApp inválido.", 400);
        }
        whatsappClean = check.sanitized;
      }

      const requestedNiche = String(body.active_niche ?? "churrascaria").trim() || "churrascaria";

      const { data: tenant, error: createErr } = await verified.admin
        .from("bv_tenants")
        .insert({
          name,
          slug: finalSlug,
          owner_user_id: verified.userId,
          owner_email: verified.userEmail,
          active_niche: requestedNiche,
          allowed_niches: [requestedNiche],
          whatsapp_number: whatsappClean,
          address: String(body.address ?? "").trim().slice(0, 200),
          opening_hours: String(body.opening_hours ?? "Ter a Dom · 18h às 23h30").trim().slice(0, 120),
        })
        .select("*")
        .single();

      if (createErr || !tenant) {
        return jsonResponse(req, null, "Não foi possível criar o workspace.", 500);
      }

      await Promise.all([
        verified.admin.from("bv_tenant_members").insert({
          tenant_id: tenant.id,
          user_id: verified.userId,
          role: "owner",
        }),
        verified.admin.from("bv_evolution_config").insert({
          tenant_id: tenant.id,
        }),
        verified.admin.from("bv_ai_agent_config").insert({
          tenant_id: tenant.id,
        }),
        verified.admin.from("bv_workflows").insert({
          tenant_id: tenant.id,
          name: "Fluxo Principal · Pedidos WhatsApp IA",
          is_active: true,
          nodes: DEFAULT_WORKFLOW_NODES,
          edges: DEFAULT_WORKFLOW_EDGES,
        }),
      ]);

      return jsonResponse(req, { workspace: tenant, role: "owner" }, null, 201);
    }

    if (req.method === "PUT") {
      const auth = await requireTenantAuth(req);
      if (!auth) return jsonResponse(req, null, "Não autorizado.", 401);

      const body = await req.json().catch(() => ({}));
      const updates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (typeof body.name === "string" && body.name.trim().length >= 2) {
        updates.name = body.name.trim().slice(0, 80);
      }
      if (typeof body.description === "string") {
        updates.description = body.description.trim().slice(0, 400);
      }
      if (typeof body.address === "string") {
        updates.address = body.address.trim().slice(0, 200);
      }
      if (typeof body.opening_hours === "string") {
        updates.opening_hours = body.opening_hours.trim().slice(0, 120);
      }
      if (typeof body.logo_url === "string") {
        updates.logo_url = sanitizeMediaUrl(body.logo_url);
      }
      if (typeof body.banner_url === "string") {
        updates.banner_url = sanitizeMediaUrl(body.banner_url);
      }
      if (typeof body.whatsapp_number === "string") {
        const trimmed = body.whatsapp_number.trim();
        if (!trimmed) {
          updates.whatsapp_number = "";
        } else {
          const check = sanitizePhoneNumber(trimmed);
          if (!check.valid || !check.sanitized) {
            return jsonResponse(req, null, check.error ?? "Número de WhatsApp inválido.", 400);
          }
          updates.whatsapp_number = check.sanitized;
        }
      }
      if (body.delivery_fee_default !== undefined) {
        updates.delivery_fee_default = Math.max(0, Number(body.delivery_fee_default) || 0);
      }
      if (body.free_delivery_above !== undefined) {
        updates.free_delivery_above =
          body.free_delivery_above === null || body.free_delivery_above === ""
            ? null
            : Math.max(0, Number(body.free_delivery_above) || 0);
      }
      if (body.min_order_value !== undefined) {
        updates.min_order_value = Math.max(0, Number(body.min_order_value) || 0);
      }
      if (typeof body.active_niche === "string" && body.active_niche.trim()) {
        updates.active_niche = body.active_niche.trim().slice(0, 40);
      }
      if (body.niche_profiles && typeof body.niche_profiles === "object" && !Array.isArray(body.niche_profiles)) {
        const cleanProfiles: Record<string, { store_name?: string }> = {};
        for (const [k, v] of Object.entries(body.niche_profiles as Record<string, unknown>)) {
          if (v && typeof v === "object") {
            const obj = v as Record<string, unknown>;
            cleanProfiles[k.slice(0, 40)] = {
              store_name: typeof obj.store_name === "string" ? obj.store_name.trim().slice(0, 80) : undefined,
            };
          }
        }
        updates.niche_profiles = cleanProfiles;
      }
      if (Array.isArray(body.delivery_zones)) {
        updates.delivery_zones = body.delivery_zones
          .slice(0, 40)
          .map((z: Record<string, unknown>) => ({
            name: String(z.name ?? "").trim().slice(0, 60),
            fee: Math.max(0, Number(z.fee) || 0),
            eta: String(z.eta ?? "30-45 min").trim().slice(0, 40),
          }))
          .filter((z: { name: string }) => z.name.length > 0);
      }

      const { data: updated, error } = await auth.admin
        .from("bv_tenants")
        .update(updates)
        .eq("id", auth.tenantId)
        .select("*")
        .single();

      if (error || !updated) {
        return jsonResponse(req, null, "Erro ao atualizar configurações da loja.", 500);
      }

      return jsonResponse(req, { workspace: updated }, null, 200);
    }

    return jsonResponse(req, null, "Método não suportado.", 405);
  } catch {
    return jsonResponse(req, null, "Erro interno ao processar workspace.", 500);
  }
});
