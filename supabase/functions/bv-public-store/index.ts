import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { createAdminClient } from "../_shared/auth.ts";
import { sanitizePhoneNumber } from "../_shared/phone.ts";
import {
  dispatchEvolutionText,
  formatCurrencyBRL,
  renderTemplate,
} from "../_shared/evolution.ts";

const PUBLIC_CORS = { allowPublicWildcard: true };
const publicJson = (req: Request, data: unknown, error: string | null = null, status = 200) =>
  jsonResponse(req, data, error, status, PUBLIC_CORS);

Deno.serve(async (req: Request) => {
  const cors = handleCors(req, PUBLIC_CORS);
  if (cors) return cors;

  try {
    const admin = createAdminClient();
    const url = new URL(req.url);

    // GET: Carrega loja pública + cardápio disponível (ZERO segredos)
    if (req.method === "GET") {
      const demoNiche = (url.searchParams.get("demo_niche") ?? "").trim().toLowerCase();
      if (demoNiche) {
        if (demoNiche === "all") {
          const { data: overrides } = await admin.from("bv_demo_overrides").select("*");
          return publicJson(req, { overrides: overrides ?? [] }, null, 200);
        }
        const { data: override } = await admin
          .from("bv_demo_overrides")
          .select("*")
          .eq("niche_id", demoNiche)
          .maybeSingle();
        return publicJson(req, { override: override ?? null }, null, 200);
      }

      const slug = (url.searchParams.get("slug") ?? "").trim().toLowerCase();
      if (!slug) {
        return publicJson(req, null, "Slug da loja não informado.", 400);
      }

      const { data: tenant, error: tenErr } = await admin
        .from("bv_tenants")
        .select(
          "id, name, slug, description, whatsapp_number, address, opening_hours, logo_url, banner_url, delivery_fee_default, free_delivery_above, min_order_value, delivery_zones",
        )
        .eq("slug", slug)
        .maybeSingle();

      if (tenErr || !tenant) {
        return publicJson(req, null, "Churrascaria não encontrada.", 404);
      }

      const { data: products } = await admin
        .from("bv_products")
        .select(
          "id, name, category, description, price, unit_label, image_url, is_available, is_featured, max_free_extras, sort_order",
        )
        .eq("tenant_id", tenant.id)
        .eq("is_available", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      return publicJson(req, { store: tenant, products: products ?? [] }, null, 200);
    }

    // POST: Checkout público com recálculo estrito de preços e taxas no servidor
    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const slug = String(body.slug ?? "").trim().toLowerCase();
      if (!slug) return publicJson(req, null, "Loja inválida.", 400);

      const customerName = String(body.customer_name ?? "").trim().slice(0, 100);
      if (customerName.length < 2) {
        return publicJson(req, null, "Informe seu nome completo.", 400);
      }

      const phoneCheck = sanitizePhoneNumber(String(body.customer_phone ?? ""));
      if (!phoneCheck.valid || !phoneCheck.sanitized) {
        return publicJson(req, null, phoneCheck.error ?? "WhatsApp inválido.", 400);
      }

      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        return publicJson(req, null, "Seu carrinho está vazio.", 400);
      }

      const { data: tenant } = await admin
        .from("bv_tenants")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (!tenant) return publicJson(req, null, "Loja não encontrada.", 404);

      const { data: catalog } = await admin
        .from("bv_products")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("is_available", true);

      const productMap = new Map<string, Record<string, unknown>>();
      for (const p of catalog ?? []) {
        productMap.set(String(p.id), p);
      }

      const verifiedItems: Array<{
        product_id: string;
        name: string;
        quantity: number;
        unit_price: number;
        extras: string[];
      }> = [];
      let subtotal = 0;

      for (const reqItem of rawItems.slice(0, 25)) {
        const prod = productMap.get(String(reqItem.product_id ?? ""));
        if (!prod) continue;

        const qty = Math.max(1, Math.min(20, Math.round(Number(reqItem.quantity) || 1)));
        const maxFree = Math.max(0, Number(prod.max_free_extras || 0));
        const extraIds = Array.isArray(reqItem.extra_ids) ? reqItem.extra_ids : [];

        let extrasUnitCost = 0;
        let freeUsed = 0;
        const extraNames: string[] = [];

        for (const eid of extraIds.slice(0, 10)) {
          const ex = productMap.get(String(eid));
          if (!ex) continue;
          extraNames.push(String(ex.name));
          const exPrice = Math.max(0, Number(ex.price || 0));
          if (exPrice === 0 || freeUsed < maxFree) {
            freeUsed += 1;
          } else {
            extrasUnitCost += exPrice;
          }
        }

        const unitPrice = Math.max(0, Number(prod.price || 0)) + extrasUnitCost;
        subtotal += unitPrice * qty;
        verifiedItems.push({
          product_id: String(prod.id),
          name: String(prod.name),
          quantity: qty,
          unit_price: unitPrice,
          extras: extraNames,
        });
      }

      if (verifiedItems.length === 0) {
        return publicJson(req, null, "Nenhum item válido disponível no cardápio.", 400);
      }

      const minOrder = Math.max(0, Number(tenant.min_order_value || 0));
      if (subtotal < minOrder) {
        return publicJson(
          req,
          null,
          `Pedido mínimo de ${formatCurrencyBRL(minOrder)}.`,
          400,
        );
      }

      const deliveryType = body.delivery_type === "pickup" ? "pickup" : "delivery";
      const neighborhood = String(body.neighborhood ?? "").trim().slice(0, 80);
      const deliveryAddress = String(body.delivery_address ?? "").trim().slice(0, 200);

      if (deliveryType === "delivery" && deliveryAddress.length < 5) {
        return publicJson(req, null, "Informe o endereço completo para entrega.", 400);
      }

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

        const freeAbove = tenant.free_delivery_above !== null ? Number(tenant.free_delivery_above) : null;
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
            phone_raw: String(body.customer_phone ?? "").trim().slice(0, 30),
            phone_sanitized: phoneCheck.sanitized,
            address: deliveryAddress,
            neighborhood,
            last_order_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "tenant_id,phone_sanitized" },
        )
        .select("id, total_orders, total_spent")
        .single();

      const orderCode = `BV-${Math.floor(1000 + Math.random() * 9000)}`;
      const { data: order, error: ordErr } = await admin
        .from("bv_orders")
        .insert({
          tenant_id: tenant.id,
          order_code: orderCode,
          client_id: client?.id ?? null,
          customer_name: customerName,
          customer_phone_sanitized: phoneCheck.sanitized,
          delivery_type: deliveryType,
          delivery_address: deliveryAddress,
          neighborhood,
          payment_method: ["pix", "cartao", "dinheiro"].includes(String(body.payment_method))
            ? String(body.payment_method)
            : "pix",
          change_for:
            body.payment_method === "dinheiro" && body.change_for
              ? Math.max(0, Number(body.change_for) || 0)
              : null,
          items: verifiedItems,
          subtotal,
          delivery_fee: deliveryFee,
          total,
          status: "novo",
          source: "public_page",
          notes: String(body.notes ?? "").trim().slice(0, 400),
        })
        .select("*")
        .single();

      if (ordErr || !order) {
        return publicJson(req, null, "Não foi possível registrar seu pedido.", 500);
      }

      if (client) {
        await admin
          .from("bv_clients")
          .update({
            total_orders: (client.total_orders ?? 0) + 1,
            total_spent: Number(client.total_spent ?? 0) + total,
          })
          .eq("id", client.id);
      }

      // Disparo automático via Evolution API se habilitado
      let whatsappNotified = false;
      const { data: evoCfg } = await admin
        .from("bv_evolution_config")
        .select("*")
        .eq("tenant_id", tenant.id)
        .maybeSingle();

      if (
        evoCfg?.auto_on_order_created &&
        evoCfg.base_url &&
        evoCfg.api_key &&
        evoCfg.selected_instance
      ) {
        const itemsSummary = verifiedItems
          .map(
            (i) =>
              `${i.quantity}x ${i.name}${i.extras.length ? ` (${i.extras.join(", ")})` : ""}`,
          )
          .join("\n");

        const baseText = renderTemplate(
          evoCfg.tpl_order_created ||
            "Olá {{nome}}! Recebemos seu pedido #{{codigo}} no valor de {{total}}.",
          {
            nome: customerName,
            codigo: orderCode,
            total: formatCurrencyBRL(total),
            loja: tenant.name,
          },
        );

        const dispatch = await dispatchEvolutionText({
          admin,
          tenantId: tenant.id,
          phoneRaw: phoneCheck.sanitized,
          message: `${baseText}\n\n${itemsSummary}`,
          clientId: client?.id ?? null,
          orderId: order.id,
          eventType: "order_created",
          maxRetries: 2,
        });
        whatsappNotified = dispatch.ok;
      }

      return publicJson(
        req,
        {
          order_code: orderCode,
          order_id: order.id,
          subtotal,
          delivery_fee: deliveryFee,
          total,
          whatsapp_notified: whatsappNotified,
        },
        null,
        201,
      );
    }

    return publicJson(req, null, "Método não suportado.", 405);
  } catch {
    return publicJson(req, null, "Erro interno na loja pública.", 500);
  }
});
