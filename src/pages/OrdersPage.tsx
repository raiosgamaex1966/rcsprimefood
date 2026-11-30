import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  ChevronRight,
  Phone,
  MapPin,
  CreditCard,
  X,
  RefreshCw,
  Check,
  ChefHat,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNiche } from '../contexts/NicheContext';
import { useToast } from '../components/Toast';
import { ToggleSwitch } from '../components/ToggleSwitch';
import type { Order, OrderStatus, Product } from '../types';
import { formatCurrencyBRL } from '../utils/orderMath';
import { formatPhoneBR, sanitizePhoneNumber } from '../utils/phone';

const COLUMNS: Array<{
  key: OrderStatus;
  title: string;
  next?: OrderStatus;
  nextLabel?: string;
  accent: string;
}> = [
  { key: 'novo', title: 'Novos', next: 'preparo', nextLabel: 'Enviar p/ Produção', accent: 'var(--accent)' },
  { key: 'preparo', title: 'Na Brasa', next: 'entrega', nextLabel: 'Saiu p/ Entrega', accent: 'var(--warn)' },
  { key: 'entrega', title: 'Em Entrega', next: 'entregue', nextLabel: 'Marcar Entregue', accent: 'var(--info)' },
  { key: 'entregue', title: 'Entregues', accent: 'var(--good)' },
];

const SOURCE_LABELS: Record<Order['source'], string> = {
  whatsapp_ai: 'WhatsApp IA',
  public_page: 'Loja Pública',
  crm: 'CRM Manual',
};

const PAYMENT_LABELS: Record<Order['payment_method'], string> = {
  pix: 'PIX',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
};

export function OrdersPage() {
  const { api, workspace } = useAuth();
  const { niche } = useNiche();
  const { notify } = useToast();

  const dynamicColumns = COLUMNS.map((col) =>
    col.key === 'preparo' ? { ...col, title: niche.terminology.kanbanPrepTitle } : col,
  );

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notifyWhatsapp, setNotifyWhatsapp] = useState(true);
  const [showCancelled, setShowCancelled] = useState(false);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Manual Order Form State
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState(workspace?.delivery_zones?.[0]?.name || 'Centro');
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'cartao' | 'dinheiro'>('pix');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState(2);
  const [notes, setNotes] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [ordList, prodList] = await Promise.all([api.getOrders(), api.getProducts()]);
      setOrders(ordList);
      setProducts(prodList.filter((p) => p.is_available && p.category !== 'acompanhamento'));
      if (prodList.length > 0 && !selectedProductId) {
        const first = prodList.find((p) => p.category !== 'acompanhamento') ?? prodList[0];
        setSelectedProductId(first.id);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar pedidos.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [api]);

  const handleAdvance = async (order: Order, nextStatus: OrderStatus) => {
    setMovingId(order.id);
    try {
      const res = await api.updateOrderStatus(order.id, nextStatus, notifyWhatsapp);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? res.order : o)));
      if (selectedOrder?.id === order.id) setSelectedOrder(res.order);

      if (res.whatsapp_sent) {
        notify(`Pedido #${order.order_code} atualizado e cliente avisado no WhatsApp.`, 'success');
      } else if (res.whatsapp_error) {
        notify(`Status atualizado, mas houve falha no WhatsApp: ${res.whatsapp_error}`, 'info');
      } else {
        notify(`Pedido #${order.order_code} movido para ${nextStatus}.`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Falha ao mover pedido.', 'error');
    } finally {
      setMovingId(null);
    }
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const phoneCheck = sanitizePhoneNumber(customerPhone);
    if (!phoneCheck.valid) {
      notify(phoneCheck.error || 'Telefone brasileiro inválido.', 'error');
      return;
    }
    const prod = products.find((p) => p.id === selectedProductId);
    if (!prod) {
      notify('Selecione um produto do cardápio.', 'error');
      return;
    }

    const zone = workspace?.delivery_zones?.find(
      (z) => z.name.toLowerCase() === neighborhood.toLowerCase(),
    );
    const fee =
      deliveryType === 'pickup' ? 0 : (zone?.fee ?? workspace?.delivery_fee_default ?? 7);

    setSavingOrder(true);
    try {
      const created = await api.createCrmOrder({
        customer_name: customerName.trim(),
        customer_phone: customerPhone,
        delivery_type: deliveryType,
        delivery_address: deliveryType === 'pickup' ? 'Retirada no balcão' : deliveryAddress.trim(),
        neighborhood,
        payment_method: paymentMethod,
        delivery_fee: fee,
        notes: notes.trim(),
        items: [
          {
            name: prod.name,
            quantity: Math.max(1, quantity),
            unit_price: prod.price,
            extras: [],
          },
        ],
      });
      setOrders((prev) => [created, ...prev]);
      setCreateOpen(false);
      setCustomerName('');
      setCustomerPhone('');
      setDeliveryAddress('');
      setNotes('');
      notify(`Pedido #${created.order_code} lançado na fila!`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao criar pedido.', 'error');
    } finally {
      setSavingOrder(false);
    }
  };

  const cancelledOrders = orders.filter((o) => o.status === 'cancelado');

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bv-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2.5">
            <ToggleSwitch
              id="notify-whatsapp-kanban"
              checked={notifyWhatsapp}
              onChange={setNotifyWhatsapp}
              label="Avisar cliente no WhatsApp ao avançar etapa"
            />
            <label
              htmlFor="notify-whatsapp-kanban"
              className="text-sm font-semibold text-[var(--ink)] cursor-pointer"
            >
              Notificar cliente no WhatsApp ao avançar
            </label>
          </div>

          <button
            type="button"
            onClick={() => setShowCancelled((v) => !v)}
            className="text-xs font-semibold text-[var(--ink-3)] hover:text-[var(--ink)] cursor-pointer"
          >
            {showCancelled ? 'Ocultar cancelados' : `Cancelados (${cancelledOrders.length})`}
          </button>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Link to="/app/cozinha" className="bv-btn-secondary text-xs py-2 px-3">
            <ChefHat className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Cozinha (KDS)</span>
          </Link>
          <button type="button" onClick={loadData} className="bv-btn-secondary text-xs py-2 px-3">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Atualizar</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="bv-btn-primary text-xs sm:text-sm py-2"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Pedido</span>
          </button>
        </div>
      </div>

      {/* Kanban Columns */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-80 rounded-[20px] bg-[var(--card)] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {dynamicColumns.map((col) => {
            const colOrders = orders.filter((o) => o.status === col.key);
            return (
              <section
                key={col.key}
                data-testid={`kanban-col-${col.key}`}
                className="bv-card p-4 space-y-3.5 min-h-[260px]"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: col.accent }}
                    />
                    <h2 className="text-sm font-bold text-[var(--ink)]">{col.title}</h2>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold text-[var(--ink-3)]">
                    {colOrders.length}
                  </span>
                </div>

                {colOrders.length === 0 ? (
                  <p className="text-xs text-[var(--ink-4)] py-8 text-center">
                    Nenhum pedido nesta etapa
                  </p>
                ) : (
                  <div className="space-y-3">
                    {colOrders.map((ord) => (
                      <article
                        key={ord.id}
                        className="bv-card-sub p-3.5 space-y-2.5 transition-transform duration-150 hover:-translate-y-0.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedOrder(ord)}
                            className="text-left group cursor-pointer"
                          >
                            <p className="text-xs font-mono-tabular font-bold text-[var(--accent-text)]">
                              #{ord.order_code}
                            </p>
                            <h3 className="text-sm font-bold text-[var(--ink)] group-hover:underline">
                              {ord.customer_name}
                            </h3>
                          </button>
                          <span className="font-mono-tabular text-sm font-bold text-[var(--ink)]">
                            {formatCurrencyBRL(ord.total)}
                          </span>
                        </div>

                        <div className="text-xs text-[var(--ink-3)] flex flex-wrap items-center gap-x-1.5 gap-y-1">
                          <span>{SOURCE_LABELS[ord.source]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{PAYMENT_LABELS[ord.payment_method]}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {ord.table_number
                              ? `Mesa ${ord.table_number}`
                              : ord.delivery_type === 'pickup'
                                ? 'Retirada'
                                : ord.neighborhood || 'Entrega'}
                          </span>
                        </div>

                        {(ord.table_number || ord.attendant_name) && (
                          <div className="flex flex-wrap gap-1.5">
                            {ord.table_number && (
                              <span className="bv-badge bg-[var(--accent-soft)] text-[var(--accent-text)] text-[10px]">
                                Mesa {ord.table_number}
                              </span>
                            )}
                            {ord.attendant_name && (
                              <span className="bv-badge bg-[var(--good-soft)] text-[var(--good)] text-[10px] flex items-center gap-1">
                                <UserCheck className="w-3 h-3" />
                                {ord.attendant_name}
                              </span>
                            )}
                          </div>
                        )}

                        <ul className="text-xs text-[var(--ink-2)] space-y-1 pt-1 border-t border-[var(--line)]">
                          {ord.items.slice(0, 3).map((item, idx) => (
                            <li key={idx} className="truncate">
                              <span className="font-mono-tabular font-semibold">{item.quantity}x</span>{' '}
                              {item.name}
                            </li>
                          ))}
                          {ord.items.length > 3 && (
                            <li className="text-[var(--ink-3)]">
                              + {ord.items.length - 3} item(ns)
                            </li>
                          )}
                        </ul>

                        {col.next && (
                          <div className="pt-1 flex items-center gap-2">
                            <button
                              type="button"
                              disabled={movingId === ord.id}
                              onClick={() => handleAdvance(ord, col.next!)}
                              className="bv-btn-primary w-full py-2 text-xs"
                            >
                              <span>{movingId === ord.id ? 'Atualizando...' : col.nextLabel}</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Cancelled Orders Section */}
      {showCancelled && cancelledOrders.length > 0 && (
        <section className="bv-card p-5 space-y-3">
          <h2 className="text-sm font-bold text-[var(--ink)]">Pedidos Cancelados</h2>
          <div className="divide-y divide-[var(--line)]">
            {cancelledOrders.map((ord) => (
              <div key={ord.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <span className="font-mono-tabular font-semibold mr-2">#{ord.order_code}</span>
                  <span className="font-semibold">{ord.customer_name}</span>
                </div>
                <span className="font-mono-tabular text-[var(--ink-3)]">
                  {formatCurrencyBRL(ord.total)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Order Detail Drawer */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-end"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bv-panel h-full overflow-y-auto p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono-tabular text-xs font-bold text-[var(--accent-text)]">
                  Pedido #{selectedOrder.order_code} · {SOURCE_LABELS[selectedOrder.source]}
                </p>
                <h2 className="text-xl font-bold text-[var(--ink)]">
                  {selectedOrder.customer_name}
                </h2>
                {(selectedOrder.table_number || selectedOrder.attendant_name) && (
                  <p className="text-xs font-semibold text-[var(--accent-text)] mt-0.5">
                    {selectedOrder.table_number ? `Mesa ${selectedOrder.table_number}` : ''}
                    {selectedOrder.table_number && selectedOrder.attendant_name ? ' · ' : ''}
                    {selectedOrder.attendant_name ? `Atendente: ${selectedOrder.attendant_name}` : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Fechar detalhes"
                className="w-9 h-9 rounded-xl bg-[var(--card-2)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bv-card-sub p-4 space-y-2 text-xs text-[var(--ink-2)]">
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="font-mono-tabular">
                  {formatPhoneBR(selectedOrder.customer_phone_sanitized)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>
                  {selectedOrder.delivery_type === 'pickup'
                    ? 'Retirada no balcão'
                    : `${selectedOrder.delivery_address} · ${selectedOrder.neighborhood}`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CreditCard className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>
                  {PAYMENT_LABELS[selectedOrder.payment_method]}
                  {selectedOrder.change_for
                    ? ` · Troco para ${formatCurrencyBRL(selectedOrder.change_for)}`
                    : ''}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                Itens do Pedido
              </h3>
              <div className="divide-y divide-[var(--line)] border-t border-b border-[var(--line)]">
                {selectedOrder.items.map((it, idx) => (
                  <div key={idx} className="py-2.5 flex justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-[var(--ink)]">
                        {it.quantity}x {it.name}
                      </p>
                      {it.extras?.length > 0 && (
                        <p className="text-xs text-[var(--ink-3)]">{it.extras.join(', ')}</p>
                      )}
                    </div>
                    <span className="font-mono-tabular font-semibold">
                      {formatCurrencyBRL(it.quantity * it.unit_price)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-2 space-y-1 text-sm">
                <div className="flex justify-between text-[var(--ink-3)]">
                  <span>Subtotal</span>
                  <span className="font-mono-tabular">{formatCurrencyBRL(selectedOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[var(--ink-3)]">
                  <span>Taxa de entrega</span>
                  <span className="font-mono-tabular">
                    {formatCurrencyBRL(selectedOrder.delivery_fee)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-base pt-1">
                  <span>Total</span>
                  <span className="font-mono-tabular">{formatCurrencyBRL(selectedOrder.total)}</span>
                </div>
              </div>
            </div>

            {selectedOrder.notes && (
              <div className="bv-card-sub p-3.5 text-xs text-[var(--ink-2)]">
                <span className="font-semibold block mb-1">Observações</span>
                {selectedOrder.notes}
              </div>
            )}

            <div className="pt-2 space-y-2">
              <p className="text-xs font-semibold text-[var(--ink-3)]">Alterar etapa manualmente</p>
              <div className="grid grid-cols-2 gap-2">
                {(['novo', 'preparo', 'entrega', 'entregue', 'cancelado'] as OrderStatus[]).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={selectedOrder.status === st || movingId === selectedOrder.id}
                      onClick={() => handleAdvance(selectedOrder, st)}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                        selectedOrder.status === st
                          ? 'bg-[var(--accent)] text-white border-transparent'
                          : 'bg-[var(--card-2)] text-[var(--ink)] border-[var(--line-2)] hover:bg-[var(--well)]'
                      }`}
                    >
                      {selectedOrder.status === st && <Check className="w-3.5 h-3.5" />}
                      <span className="capitalize">{st}</span>
                    </button>
                  ),
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual CRM Order Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bv-panel rounded-[22px] p-6 max-h-[90dvh] overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[var(--ink)]">Lançar Pedido Manual</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Fechar modal"
                className="w-8 h-8 rounded-lg bg-[var(--card-2)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateManualOrder} className="space-y-3.5">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">Cliente</label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nome do cliente"
                    className="bv-input"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">WhatsApp</label>
                  <input
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="(11) 99999-1234"
                    className="bv-input"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">Produto</label>
                  <select
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="bv-input"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatCurrencyBRL(p.price)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">Qtd.</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="bv-input"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">Modalidade</label>
                  <select
                    value={deliveryType}
                    onChange={(e) => setDeliveryType(e.target.value as 'delivery' | 'pickup')}
                    className="bv-input"
                  >
                    <option value="delivery">Entrega</option>
                    <option value="pickup">Retirada no balcão</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">Pagamento</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as 'pix' | 'cartao' | 'dinheiro')
                    }
                    className="bv-input"
                  >
                    <option value="pix">PIX</option>
                    <option value="cartao">Cartão</option>
                    <option value="dinheiro">Dinheiro</option>
                  </select>
                </div>
              </div>

              {deliveryType === 'delivery' && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[var(--ink-2)]">Endereço</label>
                    <input
                      required
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Rua, número e complemento"
                      className="bv-input"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[var(--ink-2)]">Bairro</label>
                    <input
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      placeholder="Centro"
                      className="bv-input"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Observações</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Picanha ao ponto, sem cebola no vinagrete"
                  className="bv-input"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="bv-btn-secondary"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={savingOrder} className="bv-btn-primary">
                  {savingOrder ? 'Lançando...' : 'Criar Pedido'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
