import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDeliveryFee, calculateItemUnitPrice, renderTemplate } from './orderMath';
import type { Product } from '../types';

const picanha: Product = {
  id: 'p1',
  tenant_id: 't1',
  name: 'Espetinho de Picanha',
  category: 'espetinho',
  description: '',
  price: 16,
  unit_label: 'Unidade',
  image_url: '',
  is_available: true,
  is_featured: true,
  max_free_extras: 2,
  sort_order: 1,
};

const farofa: Product = {
  ...picanha,
  id: 'e1',
  name: 'Farofa Crocante',
  category: 'acompanhamento',
  price: 0,
};

const molhoAlho: Product = {
  ...picanha,
  id: 'e2',
  name: 'Molho de Alho Artesanal',
  category: 'acompanhamento',
  price: 3,
};

const cheddar: Product = {
  ...picanha,
  id: 'e3',
  name: 'Cheddar Cremoso',
  category: 'acompanhamento',
  price: 4,
};

test('calculateItemUnitPrice honors free extras quota and charges excess paid extras', () => {
  assert.equal(calculateItemUnitPrice(picanha, [farofa, molhoAlho]), 16);
  assert.equal(calculateItemUnitPrice(picanha, [farofa, molhoAlho, cheddar]), 20);
});

test('calculateDeliveryFee applies neighborhood rate, pickup zero, and free threshold', () => {
  const zones = [
    { name: 'Centro', fee: 5, eta: '25-35 min' },
    { name: 'Jardins', fee: 8, eta: '30-45 min' },
  ];

  assert.equal(
    calculateDeliveryFee({
      deliveryType: 'pickup',
      neighborhood: 'Jardins',
      subtotal: 40,
      defaultFee: 7,
      freeDeliveryAbove: 80,
      zones,
    }),
    0,
  );

  assert.equal(
    calculateDeliveryFee({
      deliveryType: 'delivery',
      neighborhood: 'jardins',
      subtotal: 40,
      defaultFee: 7,
      freeDeliveryAbove: 80,
      zones,
    }),
    8,
  );

  assert.equal(
    calculateDeliveryFee({
      deliveryType: 'delivery',
      neighborhood: 'Outro Bairro',
      subtotal: 40,
      defaultFee: 7,
      freeDeliveryAbove: 80,
      zones,
    }),
    7,
  );

  assert.equal(
    calculateDeliveryFee({
      deliveryType: 'delivery',
      neighborhood: 'Jardins',
      subtotal: 85,
      defaultFee: 7,
      freeDeliveryAbove: 80,
      zones,
    }),
    0,
  );
});

test('renderTemplate interpolates variables safely', () => {
  const out = renderTemplate('Olá {{nome}}! Pedido #{{codigo}} ({{total}}) na {{loja}}.', {
    nome: 'Lucas',
    codigo: 'BV-1042',
    total: 'R$ 54,00',
    loja: 'BrasaViva',
  });
  assert.equal(out, 'Olá Lucas! Pedido #BV-1042 (R$ 54,00) na BrasaViva.');
});
