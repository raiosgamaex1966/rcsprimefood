import type { DeliveryZone, Product } from '../types';

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? '');
}

export function calculateItemUnitPrice(product: Product, selectedExtras: Product[]): number {
  const maxFree = Math.max(0, product.max_free_extras || 0);
  let freeUsed = 0;
  let extrasCost = 0;

  for (const extra of selectedExtras) {
    const price = Math.max(0, Number(extra.price) || 0);
    if (price === 0 || freeUsed < maxFree) {
      freeUsed += 1;
    } else {
      extrasCost += price;
    }
  }

  return Math.max(0, Number(product.price) || 0) + extrasCost;
}

export function calculateDeliveryFee(params: {
  deliveryType: 'delivery' | 'pickup';
  neighborhood: string;
  subtotal: number;
  defaultFee: number;
  freeDeliveryAbove: number | null;
  zones: DeliveryZone[];
}): number {
  if (params.deliveryType === 'pickup') return 0;

  if (
    params.freeDeliveryAbove !== null &&
    params.freeDeliveryAbove > 0 &&
    params.subtotal >= params.freeDeliveryAbove
  ) {
    return 0;
  }

  const normalized = params.neighborhood.trim().toLowerCase();
  const matched = params.zones.find((z) => z.name.trim().toLowerCase() === normalized);
  return matched ? Math.max(0, Number(matched.fee) || 0) : Math.max(0, Number(params.defaultFee) || 0);
}
