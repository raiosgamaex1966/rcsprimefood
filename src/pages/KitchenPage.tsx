import React, { useEffect, useRef, useState } from 'react';
import {
  ChefHat,
  Printer,
  Volume2,
  VolumeX,
  RefreshCw,
  CheckCircle2,
  Clock,
  UserCheck,
  Utensils,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNiche } from '../contexts/NicheContext';
import { useToast } from '../components/Toast';
import { ToggleSwitch } from '../components/ToggleSwitch';
import type { Order } from '../types';

function playKitchenBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore audio autoplay restrictions
  }
}

export function KitchenPage() {
  const { api, workspace } = useAuth();
  const { niche } = useNiche();
  const { notify } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [autoPrint, setAutoPrint] = useState(false);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [advancingId, setAdvancingId] = useState<string | null>(null);

  const seenPrepIdsRef = useRef<Set<string>>(new Set());
  const initialLoadRef = useRef(true);

  const triggerPrint = (order: Order) => {
    setPrintOrder(order);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const loadOrders = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await api.getOrders();
      const prepOrders = list.filter((o) => o.status === 'preparo');

      if (initialLoadRef.current) {
        prepOrders.forEach((o) => seenPrepIdsRef.current.add(o.id));
        initialLoadRef.current = false;
      } else {
        const newlyArrived = prepOrders.filter((o) => !seenPrepIdsRef.current.has(o.id));
        if (newlyArrived.length > 0) {
          newlyArrived.forEach((o) => seenPrepIdsRef.current.add(o.id));
          if (soundEnabled) playKitchenBeep();
          notify(`${newlyArrived.length} novo(s) pedido(s) na produção!`, 'info');
          if (autoPrint) {
            triggerPrint(newlyArrived[0]);
          }
        }
      }

      setOrders(list);
    } catch (err) {
      if (!silent) {
        notify(err instanceof Error ? err.message : 'Erro ao carregar fila da cozinha.', 'error');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    initialLoadRef.current = true;
    seenPrepIdsRef.current.clear();
    loadOrders(false);
  }, [api]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      loadOrders(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [autoRefresh, soundEnabled, autoPrint]);

  const handleMarkReady = async (order: Order) => {
    setAdvancingId(order.id);
    try {
      const nextStatus = order.delivery_type === 'pickup' ? 'entregue' : 'entrega';
      const res = await api.updateOrderStatus(order.id, nextStatus, true);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? res.order : o)));
      notify(`Pedido #${order.order_code} finalizado na produção!`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao finalizar pedido.', 'error');
    } finally {
      setAdvancingId(null);
    }
  };

  const prepOrders = orders.filter((o) => o.status === 'preparo');
  const waitingOrders = orders.filter((o) => o.status === 'novo');

  return (
    <div className="space-y-5">
      {/* Print-only 58mm/80mm Thermal Comanda */}
      {printOrder && (
        <div className="hidden print:block p-2 text-black bg-white font-mono text-xs leading-tight max-w-[80mm]">
          <div className="text-center border-b border-dashed border-black pb-2 mb-2">
            <p className="font-bold text-sm uppercase">{workspace?.name || niche.shortName}</p>
            <p className="font-bold text-base mt-1">COMANDA DE PRODUÇÃO</p>
            <p className="text-lg font-extrabold">#{printOrder.order_code}</p>
            <p>{new Date(printOrder.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
          </div>

          <div className="border-b border-dashed border-black pb-2 mb-2 space-y-0.5">
            {printOrder.table_number ? (
              <p className="font-extrabold text-base">MESA: {printOrder.table_number}</p>
            ) : (
              <p className="font-bold">
                TIPO: {printOrder.delivery_type === 'pickup' ? 'RETIRADA / BALCÃO' : 'DELIVERY'}
              </p>
            )}
            <p>CLIENTE: {printOrder.customer_name}</p>
            {printOrder.attendant_name && (
              <p className="font-bold">ATENDENTE: {printOrder.attendant_name}</p>
            )}
          </div>

          <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1.5">
            {printOrder.items.map((item, idx) => (
              <div key={idx}>
                <p className="font-bold text-sm">
                  {item.quantity}x {item.name}
                </p>
                {item.extras && item.extras.length > 0 && (
                  <p className="pl-3 text-[11px]">+ {item.extras.join(', ')}</p>
                )}
              </div>
            ))}
          </div>

          {printOrder.notes && (
            <div className="border border-black p-1.5 mb-2">
              <p className="font-bold uppercase">OBS: {printOrder.notes}</p>
            </div>
          )}

          <p className="text-center text-[10px] mt-2">RCS Prime Food · Cozinha</p>
        </div>
      )}

      {/* Screen UI */}
      <div className="print:hidden space-y-5">
        <div className="bv-card p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center">
              <ChefHat className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">
                Painel da Cozinha (KDS) · {prepOrders.length} em produção
              </h2>
              <p className="text-xs text-[var(--ink-3)]">
                Deixe esta tela aberta na cozinha ou conectada à impressora térmica. {waitingOrders.length} aguardando no caixa.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--card-2)] border border-[var(--line)]">
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[var(--accent)]" />
              ) : (
                <VolumeX className="w-4 h-4 text-[var(--ink-3)]" />
              )}
              <ToggleSwitch checked={soundEnabled} onChange={setSoundEnabled} label="Som" />
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--card-2)] border border-[var(--line)]">
              <Printer className="w-4 h-4 text-[var(--ink-2)]" />
              <ToggleSwitch
                checked={autoPrint}
                onChange={setAutoPrint}
                label="Auto-imprimir"
              />
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--card-2)] border border-[var(--line)]">
              <ToggleSwitch
                checked={autoRefresh}
                onChange={setAutoRefresh}
                label="Tempo real (5s)"
              />
            </div>

            <button
              type="button"
              onClick={() => loadOrders(false)}
              className="bv-btn-secondary py-2 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>
        </div>

        {prepOrders.length === 0 ? (
          <div className="bv-card p-10 text-center space-y-2">
            <Utensils className="w-8 h-8 text-[var(--ink-3)] mx-auto" />
            <p className="text-base font-bold text-[var(--ink)]">Nenhum pedido em produção agora</p>
            <p className="text-xs text-[var(--ink-3)] max-w-md mx-auto">
              Quando o caixa clicar em &ldquo;Enviar para Produção&rdquo; ou um garçom lançar um pedido pela mesa, ele aparecerá aqui automaticamente com alerta sonoro.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {prepOrders.map((order) => (
              <div
                key={order.id}
                className="bv-card p-4 flex flex-col justify-between gap-4 border-l-4 border-l-[var(--warn)]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-lg font-extrabold font-mono-tabular text-[var(--ink)]">
                          #{order.order_code}
                        </span>
                        {order.table_number ? (
                          <span className="bv-badge bg-[var(--accent)] text-white font-bold">
                            Mesa {order.table_number}
                          </span>
                        ) : (
                          <span className="bv-badge bg-[var(--card-2)] text-[var(--ink-2)]">
                            {order.delivery_type === 'pickup' ? 'Balcão / Retirada' : 'Delivery'}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[var(--ink)] mt-1">
                        {order.customer_name}
                      </p>
                      {order.attendant_name && (
                        <p className="text-xs text-[var(--accent-text)] font-semibold flex items-center gap-1 mt-0.5">
                          <UserCheck className="w-3.5 h-3.5" />
                          Atendente: {order.attendant_name}
                        </p>
                      )}
                    </div>

                    <span className="text-xs font-mono-tabular text-[var(--ink-3)] flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(order.sent_to_production_at || order.created_at).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <div className="rounded-xl bg-[var(--card-2)] p-3 space-y-2 border border-[var(--line)]">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="text-sm">
                        <p className="font-bold text-[var(--ink)]">
                          {item.quantity}x {item.name}
                        </p>
                        {item.extras && item.extras.length > 0 && (
                          <p className="text-xs text-[var(--ink-3)] pl-4">
                            + {item.extras.join(', ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>

                  {order.notes && (
                    <div className="rounded-xl bg-[var(--warn-soft)] border border-[var(--warn)]/30 px-3 py-2 text-xs font-bold text-[var(--warn)]">
                      OBS: {order.notes}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => triggerPrint(order)}
                    className="bv-btn-secondary py-2 px-3 text-xs"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimir
                  </button>
                  <button
                    type="button"
                    disabled={advancingId === order.id}
                    onClick={() => handleMarkReady(order)}
                    className="bv-btn-primary py-2 px-3 text-xs flex-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {order.delivery_type === 'pickup' ? 'Pronto / Entregue' : 'Pronto p/ Entrega'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
