import { formatCurrencyBRL } from "./evolution.ts";

export const ALLOWED_OPENAI_MODELS = [
  "gpt-4o-mini",
  "gpt-4.1-mini",
  "gpt-4o",
  "gpt-4.1",
] as const;

export const DEFAULT_WORKFLOW_NODES = [
  {
    id: "trigger-webhook",
    type: "trigger",
    title: "Webhook Evolution API",
    subtitle: "Recebe mensagens no evento messages.upsert e sanitiza telefone BR (+55)",
    enabled: true,
    config: { event: "messages.upsert", ignoreGroups: true, handleLid: true },
  },
  {
    id: "catalog-sync",
    type: "context",
    title: "Contexto Cardápio, Taxas & Base",
    subtitle: "Carrega em tempo real espetinhos, combos, acompanhamentos, bairros e FAQ do painel",
    enabled: true,
    config: { includeCatalog: true, includeDeliveryZones: true, includeKnowledgeBase: true },
  },
  {
    id: "ai-agent",
    type: "ai",
    title: "Agente IA OpenAI",
    subtitle: "Responde dúvidas, monta o pedido, soma taxa de entrega e valida pagamento",
    enabled: true,
    config: { confirmBeforeCreate: true, collectAddressAndPayment: true },
  },
  {
    id: "order-create",
    type: "action",
    title: "Criar Pedido no CRM",
    subtitle: "Lança o pedido confirmado no Kanban (Novo) e atualiza histórico do cliente",
    enabled: true,
    config: { initialStatus: "novo", source: "whatsapp_ai" },
  },
  {
    id: "evolution-reply",
    type: "reply",
    title: "Disparo Evolution API",
    subtitle: "Envia confirmação no WhatsApp e grava log completo em bv_messages",
    enabled: true,
    config: { sanitizePhone: true, retryOnFail: true },
  },
];

export const DEFAULT_WORKFLOW_EDGES = [
  { from: "trigger-webhook", to: "catalog-sync" },
  { from: "catalog-sync", to: "ai-agent" },
  { from: "ai-agent", to: "order-create" },
  { from: "order-create", to: "evolution-reply" },
];

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export function buildDynamicSystemPrompt(params: {
  tenant: Record<string, unknown>;
  agent: Record<string, unknown>;
  products: Array<{
    id: string;
    name: string;
    category: string;
    description: string;
    price: number;
    unit_label: string;
    max_free_extras: number;
  }>;
  knowledge: Array<{ title: string; category: string; content: string }>;
  includeCatalog?: boolean;
}): string {
  const includeCatalog = params.includeCatalog !== false;
  const espetinhos = params.products.filter((p) => p.category === "espetinho");
  const combos = params.products.filter((p) => p.category === "combo" || p.category === "porcao");
  const extras = params.products.filter((p) => p.category === "acompanhamento");
  const drinks = params.products.filter((p) => p.category === "bebida");
  const zones = Array.isArray(params.tenant.delivery_zones) ? params.tenant.delivery_zones : [];

  const catalogLines: string[] = [];
  if (includeCatalog) {
    if (espetinhos.length > 0) {
      catalogLines.push("ESPETINHOS NA BRASA DISPONÍVEIS:");
      for (const p of espetinhos) {
        catalogLines.push(
          `- ${p.name} (${p.unit_label || "Unidade"}): ${formatCurrencyBRL(Number(p.price))} — ${p.description || "Assado na brasa na hora"} (até ${p.max_free_extras} acompanhamentos grátis)`,
        );
      }
    }
    if (combos.length > 0) {
      catalogLines.push("\nCOMBOS E PORÇÕES:");
      for (const p of combos) {
        catalogLines.push(
          `- ${p.name} (${p.unit_label || "Porção"}): ${formatCurrencyBRL(Number(p.price))} — ${p.description || "Ideal para compartilhar"} (até ${p.max_free_extras} acompanhamentos grátis)`,
        );
      }
    }
    if (extras.length > 0) {
      catalogLines.push("\nACOMPANHAMENTOS / EXTRAS:");
      for (const p of extras) {
        catalogLines.push(
          `- ${p.name}: ${Number(p.price) === 0 ? "Incluso / Grátis" : formatCurrencyBRL(Number(p.price))}`,
        );
      }
    }
    if (drinks.length > 0) {
      catalogLines.push("\nBEBIDAS:");
      for (const p of drinks) {
        catalogLines.push(`- ${p.name} (${p.unit_label || "Unidade"}): ${formatCurrencyBRL(Number(p.price))}`);
      }
    }
  }

  const deliveryLines = [
    `Taxa de entrega padrão: ${formatCurrencyBRL(Number(params.tenant.delivery_fee_default || 0))}`,
    params.tenant.free_delivery_above
      ? `Frete grátis para pedidos acima de: ${formatCurrencyBRL(Number(params.tenant.free_delivery_above))}`
      : "",
    `Pedido mínimo: ${formatCurrencyBRL(Number(params.tenant.min_order_value || 0))}`,
    `Horário de funcionamento: ${params.tenant.opening_hours || "Consultar"}`,
    `Endereço para retirada no balcão: ${params.tenant.address || "Consultar"}`,
  ].filter(Boolean);

  if (zones.length > 0) {
    deliveryLines.push("Taxas de entrega por bairro:");
    for (const z of zones as Array<{ name: string; fee: number; eta: string }>) {
      deliveryLines.push(
        `- ${z.name}: ${formatCurrencyBRL(Number(z.fee || 0))} (${z.eta || "30-40 min"})`,
      );
    }
  }

  const kbLines = params.knowledge.map(
    (k) => `[${k.category.toUpperCase()}] ${k.title}: ${k.content}`,
  );

  return [
    `Você é ${params.agent.agent_name || "Beto · Atendente da Brasa"} da churrascaria/churrasquinho "${params.tenant.name}".`,
    `Tom de voz: ${params.agent.tone || "Simpático, ágil e acolhedor"}.`,
    String(params.agent.system_prompt || ""),
    "",
    includeCatalog
      ? "=== CARDÁPIO E VALORES ATUALIZADOS DO PAINEL ===\n" +
        (catalogLines.join("\n") || "Nenhum produto cadastrado ainda.")
      : "",
    "",
    "=== ENTREGA E REGRAS DA LOJA ===",
    deliveryLines.join("\n"),
    "",
    kbLines.length > 0 ? "=== BASE DE CONHECIMENTO ===\n" + kbLines.join("\n") : "",
    "",
    "=== INSTRUÇÃO DE SAÍDA ESTRUTURADA ===",
    "Responda em português do Brasil de forma natural para WhatsApp (concisa, clara e sem markdown pesado).",
    "Sempre calcule e informe o subtotal + taxa de entrega + total exato com base nos dados acima.",
    "Quando o cliente confirmar explicitamente todos os detalhes do pedido (itens, entrega ou retirada, endereço/bairro se entrega, forma de pagamento: pix, cartao ou dinheiro), inclua ao final da sua resposta EXATAMENTE um bloco JSON delimitado por <ORDER_JSON> e </ORDER_JSON> no formato:",
    '<ORDER_JSON>{"customer_name":"Nome","delivery_type":"delivery","delivery_address":"Rua X, 123","neighborhood":"Centro","payment_method":"pix","items":[{"name":"Espetinho de Picanha","quantity":2,"unit_price":16.0,"extras":["Farofa","Vinagrete"]}],"subtotal":32.0,"delivery_fee":5.0,"total":37.0,"notes":"Carne ao ponto"}</ORDER_JSON>',
    "NUNCA invente produtos, acompanhamentos ou preços fora da lista acima. Só emita <ORDER_JSON> após confirmação explícita do cliente.",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function runOpenAiTurn(params: {
  apiKey: string;
  model: string;
  temperature: number;
  systemPrompt: string;
  history: ChatTurn[];
}): Promise<{ reply: string; extractedOrder: Record<string, unknown> | null }> {
  const safeModel = ALLOWED_OPENAI_MODELS.includes(
    params.model as (typeof ALLOWED_OPENAI_MODELS)[number],
  )
    ? params.model
    : "gpt-4o-mini";

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: safeModel,
      temperature: Number.isFinite(params.temperature)
        ? Math.min(1, Math.max(0, params.temperature))
        : 0.4,
      messages: [
        { role: "system", content: params.systemPrompt },
        ...params.history.slice(-12),
      ],
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!resp.ok) {
    const errTxt = await resp.text().catch(() => "");
    throw new Error(`OpenAI HTTP ${resp.status}: ${errTxt.slice(0, 120)}`);
  }

  const data = await resp.json();
  const rawReply = String(data?.choices?.[0]?.message?.content ?? "").trim();

  let extractedOrder: Record<string, unknown> | null = null;
  let cleanReply = rawReply;
  const match = rawReply.match(/<ORDER_JSON>([\s\S]*?)<\/ORDER_JSON>/);

  if (match && match[1]) {
    try {
      extractedOrder = JSON.parse(match[1].trim());
    } catch {
      extractedOrder = null;
    }
    cleanReply = rawReply.replace(/<ORDER_JSON>[\s\S]*?<\/ORDER_JSON>/, "").trim();
  }

  return {
    reply: cleanReply || "Perfeito! Como posso ajudar com seu churrasquinho hoje?",
    extractedOrder,
  };
}
