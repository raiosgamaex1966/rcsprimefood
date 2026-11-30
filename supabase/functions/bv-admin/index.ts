import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { verifyUserJwt } from "../_shared/auth.ts";

const VALID_NICHES = new Set([
  "churrascaria",
  "assadeira",
  "salgaderia",
  "pastelaria",
  "sushi",
  "hamburgueria",
  "pizzaria",
  "acaiteria",
]);

const VALID_STATUSES = new Set(["trial", "active", "suspended"]);

async function ensureSuperAdmin(req: Request) {
  const verified = await verifyUserJwt(req);
  if (!verified) {
    return { error: jsonResponse(req, null, "Não autenticado.", 401) };
  }

  const { data: admins, error } = await verified.admin
    .from("bv_super_admins")
    .select("id, user_id, email");

  if (error) {
    return { error: jsonResponse(req, null, "Erro ao verificar permissões de admin.", 500) };
  }

  if (!admins || admins.length === 0) {
    await verified.admin.from("bv_super_admins").insert({
      user_id: verified.userId,
      email: verified.userEmail,
    });
    return { verified };
  }

  const isAllowed = admins.some(
    (a) =>
      a.user_id === verified.userId ||
      (verified.userEmail && a.email.toLowerCase() === verified.userEmail.toLowerCase()),
  );

  if (!isAllowed) {
    return { error: jsonResponse(req, null, "Acesso restrito ao Super Admin.", 403) };
  }

  return { verified };
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const authCheck = await ensureSuperAdmin(req);
    if (authCheck.error) return authCheck.error;
    const { admin } = authCheck.verified!;

    if (req.method === "GET") {
      const { data: tenants, error } = await admin
        .from("bv_tenants")
        .select(
          "id, name, slug, owner_user_id, owner_email, whatsapp_number, allowed_niches, active_niche, niche_profiles, subscription_status, created_at",
        )
        .order("created_at", { ascending: false });

      if (error) {
        return jsonResponse(req, null, "Erro ao listar clientes.", 500);
      }

      const [ordersRes, clientsRes, overridesRes] = await Promise.all([
        admin.from("bv_orders").select("tenant_id"),
        admin.from("bv_clients").select("tenant_id"),
        admin.from("bv_demo_overrides").select("*"),
      ]);

      const orderCounts = new Map<string, number>();
      for (const row of ordersRes.data ?? []) {
        orderCounts.set(row.tenant_id, (orderCounts.get(row.tenant_id) ?? 0) + 1);
      }

      const clientCounts = new Map<string, number>();
      for (const row of clientsRes.data ?? []) {
        clientCounts.set(row.tenant_id, (clientCounts.get(row.tenant_id) ?? 0) + 1);
      }

      const enriched = (tenants ?? []).map((t) => ({
        ...t,
        orders_count: orderCounts.get(t.id) ?? 0,
        clients_count: clientCounts.get(t.id) ?? 0,
      }));

      return jsonResponse(
        req,
        {
          tenants: enriched,
          demo_overrides: overridesRes.data ?? [],
          is_super_admin: true,
        },
        null,
        200,
      );
    }

    if (req.method === "PATCH") {
      const body = await req.json().catch(() => ({}));
      const tenantId = String(body.tenant_id ?? "").trim();
      if (!tenantId) {
        return jsonResponse(req, null, "tenant_id é obrigatório.", 400);
      }

      const updates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (Array.isArray(body.allowed_niches)) {
        const cleanNiches = Array.from(
          new Set(
            body.allowed_niches
              .map((n: unknown) => String(n).trim())
              .filter((n: string) => VALID_NICHES.has(n)),
          ),
        );
        if (cleanNiches.length === 0) {
          return jsonResponse(req, null, "Selecione pelo menos 1 nicho liberado.", 400);
        }
        updates.allowed_niches = cleanNiches;

        if (typeof body.active_niche === "string" && cleanNiches.includes(body.active_niche)) {
          updates.active_niche = body.active_niche;
        } else {
          updates.active_niche = cleanNiches[0];
        }
      }

      if (typeof body.subscription_status === "string" && VALID_STATUSES.has(body.subscription_status)) {
        updates.subscription_status = body.subscription_status;
      }

      const { data: updated, error } = await admin
        .from("bv_tenants")
        .update(updates)
        .eq("id", tenantId)
        .select(
          "id, name, slug, owner_user_id, owner_email, whatsapp_number, allowed_niches, active_niche, niche_profiles, subscription_status, created_at",
        )
        .single();

      if (error || !updated) {
        return jsonResponse(req, null, "Erro ao atualizar cliente.", 500);
      }

      return jsonResponse(req, { tenant: updated }, null, 200);
    }

    if (req.method === "PUT") {
      const body = await req.json().catch(() => ({}));
      const nicheId = String(body.niche_id ?? "").trim();
      if (!VALID_NICHES.has(nicheId)) {
        return jsonResponse(req, null, "Nicho inválido.", 400);
      }

      const payload = {
        niche_id: nicheId,
        store_name: String(body.store_name ?? "").trim().slice(0, 100),
        description: String(body.description ?? "").trim().slice(0, 500),
        banner_url: String(body.banner_url ?? "").trim().slice(0, 500),
        products: Array.isArray(body.products) ? body.products.slice(0, 40) : [],
        updated_at: new Date().toISOString(),
      };

      const { data: saved, error } = await admin
        .from("bv_demo_overrides")
        .upsert(payload, { onConflict: "niche_id" })
        .select("*")
        .single();

      if (error || !saved) {
        return jsonResponse(req, null, "Erro ao salvar alterações do demo.", 500);
      }

      return jsonResponse(req, { override: saved }, null, 200);
    }

    if (req.method === "POST") {
      const formData = await req.formData().catch(() => null);
      if (!formData) {
        return jsonResponse(req, null, "Envie um arquivo multipart/form-data.", 400);
      }
      const file = formData.get("file");
      const nicheId = String(formData.get("niche_id") ?? "geral").trim();
      if (!(file instanceof File)) {
        return jsonResponse(req, null, "Arquivo de imagem obrigatório.", 400);
      }
      if (file.size > 5 * 1024 * 1024) {
        return jsonResponse(req, null, "Imagem deve ter no máximo 5MB.", 400);
      }
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const path = `demo/${nicheId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const bytes = new Uint8Array(await file.arrayBuffer());

      const { error: upErr } = await admin.storage
        .from("bv-media")
        .upload(path, bytes, { contentType: file.type || "image/jpeg", upsert: true });

      if (upErr) {
        return jsonResponse(req, null, "Erro ao enviar imagem para o Storage.", 500);
      }

      const { data: pub } = admin.storage.from("bv-media").getPublicUrl(path);
      return jsonResponse(req, { url: pub.publicUrl }, null, 200);
    }

    return jsonResponse(req, null, "Método não suportado.", 405);
  } catch {
    return jsonResponse(req, null, "Erro interno no painel admin.", 500);
  }
});
