import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import {
  Flame,
  ClipboardList,
  Users,
  Send,
  ArrowUpRight,
  Store,
  Workflow,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { DashboardKpis, Order } from '../types';
import { formatCurrencyBRL } from '../utils/orderMath';
import { MOTION_DURATION, MOTION_EASE, MOTION_STAGGER, q } from '../utils/motion';

const STATUS_LABELS: Record<Order['status'], string> = {
  novo: 'Novo',
  preparo: 'Em Preparo',
  entrega: 'Saiu p/ Entrega',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

const SOURCE_LABELS: Record<Order['source'], string> = {
  whatsapp_ai: 'WhatsApp IA',
  public_page: 'Loja Pública',
  crm: 'Painel CRM',
};

function Sparkline({ points, color }: { points: number[]; color: string }) {
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const span = Math.max(max - min, 1);
  const d = points
    .map((v, i) => {
      const x = (i / Math.max(points.length - 1, 1)) * 88;
      const y = 26 - ((v - min) / span) * 20;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width="88" height="30" viewBox="0 0 88 30" fill="none" aria-hidden="true">
      <path d={d} stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DashboardPage() {
  const { api, workspace } = useAuth();
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getDashboard()
      .then((res) => {
        if (!active) return;
        setKpis(res.kpis);
        setRecentOrders(res.recent_orders);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api]);

  useEffect(() => {
    if (!loading && gridRef.current) {
      const cards = gridRef.current.querySelectorAll('.bv-anim-card');
      gsap.fromTo(
        cards,
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: q(MOTION_DURATION.cardEnter),
          stagger: MOTION_STAGGER.card,
          ease: MOTION_EASE.archOut,
          clearProps: 'transform,opacity',
        },
      );
    }
  }, [loading]);

  if (loading || !kpis) {
    return (
      <div className="space-y-5">
        <div className="h-44 rounded-[20px] bg-[var(--card)] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-32 rounded-[18px] bg-[var(--card)] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const totalByChannel = Math.max(1, kpis.total_orders);
  const whatsappPct = Math.round((kpis.whatsapp_ai_orders / totalByChannel) * 100);
  const publicPct = Math.round((kpis.public_page_orders / totalByChannel) * 100);
  const crmPct = Math.max(0, 100 - whatsappPct - publicPct);

  return (
    <div ref={gridRef} className="space-y-6">
      {/* Row 1: Single Anchoring Noir Hero Card + Quick Operational Actions */}
      <section className="bv-anim-card bv-card-noir p-6 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-2.5">
          <p className="text-[11px] font-semibold tracking-[0.08em] uppercase text-[#C7BEB2]">
            Receita Acumulada · Operação na Brasa
          </p>
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
            <span className="text-4xl sm:text-[46px] font-bold tracking-tight leading-none tabular-nums text-[#FAF6F0]">
              {formatCurrencyBRL(kpis.total_revenue)}
            </span>
            <span className="text-sm font-medium text-[#E9A97E] tabular-nums">
              {kpis.open_orders} {kpis.open_orders === 1 ? 'pedido ativo' : 'pedidos ativos'} na fila
            </span>
          </div>
          <p className="text-sm text-[#B8B0A6] max-w-xl">
            Cardápio público e fluxo WhatsApp IA sincronizados em tempo real com{' '}
            <span className="text-[#FAF6F0] font-semibold">{kpis.active_products} itens disponíveis</span>.
          </p>
        </div>

        <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-2.5">
          <Link to="/app/pedidos" className="bv-btn-primary">
            <ClipboardList className="w-4 h-4" />
            <span>Abrir Kanban</span>
          </Link>
          <Link
            to="/app/workflow"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[11px] bg-white/10 hover:bg-white/15 text-[#FAF6F0] font-semibold text-sm transition-colors whitespace-nowrap"
          >
            <Workflow className="w-4 h-4" />
            <span>Fluxo WhatsApp IA</span>
          </Link>
          <Link
            to={`/loja/${workspace?.slug || 'brasa-demo'}`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[11px] bg-white/10 hover:bg-white/15 text-[#FAF6F0] font-semibold text-sm transition-colors whitespace-nowrap"
          >
            <Store className="w-4 h-4" />
            <span>Página Pública</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>

      {/* Row 2: 4 Tinted Pastel KPI Tiles (GSAP Architectural Style) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bv-anim-card bv-tile-1 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-2)]">Pedidos Totais</span>
            <span className="w-8 h-8 rounded-lg bg-white/60 dark:bg-white/10 flex items-center justify-center text-[var(--accent)]">
              <Flame className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-3xl font-bold tracking-tight tabular-nums leading-none">
                {kpis.total_orders}
              </p>
              <p className="text-xs text-[var(--ink-3)] mt-1.5 tabular-nums">
                {kpis.whatsapp_ai_orders} via WhatsApp IA
              </p>
            </div>
            <Sparkline points={[4, 7, 6, 10, 9, 14, 16]} color="var(--accent)" />
          </div>
        </div>

        <div className="bv-anim-card bv-tile-2 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-2)]">Ticket Médio</span>
            <span className="w-8 h-8 rounded-lg bg-white/60 dark:bg-white/10 flex items-center justify-center text-[var(--good)]">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-3xl font-bold tracking-tight tabular-nums leading-none">
                {formatCurrencyBRL(kpis.avg_ticket)}
              </p>
              <p className="text-xs text-[var(--ink-3)] mt-1.5">Por pedido confirmado</p>
            </div>
            <Sparkline points={[42, 48, 45, 53, 58, 56, 63]} color="var(--good)" />
          </div>
        </div>

        <div className="bv-anim-card bv-tile-3 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-2)]">Clientes na Base</span>
            <span className="w-8 h-8 rounded-lg bg-white/60 dark:bg-white/10 flex items-center justify-center text-[var(--warn)]">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-3xl font-bold tracking-tight tabular-nums leading-none">
                {kpis.total_clients}
              </p>
              <p className="text-xs text-[var(--ink-3)] mt-1.5">Telefones +55 validados</p>
            </div>
            <Sparkline points={[12, 16, 19, 23, 28, 32, 37]} color="var(--warn)" />
          </div>
        </div>

        <div className="bv-anim-card bv-tile-4 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-2)]">Mensagens Enviadas</span>
            <span className="w-8 h-8 rounded-lg bg-white/60 dark:bg-white/10 flex items-center justify-center text-[var(--info)]">
              <Send className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-3xl font-bold tracking-tight tabular-nums leading-none">
                {kpis.sent_messages}
              </p>
              <p className="text-xs text-[var(--ink-3)] mt-1.5">Disparos Evolution API</p>
            </div>
            <Sparkline points={[8, 12, 11, 18, 22, 19, 27]} color="var(--info)" />
          </div>
        </div>
      </section>

      {/* Row 3: Recent Orders Table + Channels Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="bv-anim-card bv-card lg:col-span-8 p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">Pedidos Recentes</h2>
              <p className="text-xs text-[var(--ink-3)]">
                Pedidos vindos do cardápio público, WhatsApp IA e lançamentos do CRM
              </p>
            </div>
            <Link
              to="/app/pedidos"
              className="text-xs font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap"
            >
              Ver todos no Kanban
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--ink-2)]">
                Nenhum pedido registrado ainda.
              </p>
              <p className="text-xs text-[var(--ink-3)]">
                Compartilhe sua página pública ou conecte o webhook da Evolution API para começar.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    <th className="py-2.5 pr-4">Código</th>
                    <th className="py-2.5 pr-4">Cliente</th>
                    <th className="py-2.5 pr-4">Origem</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)] text-sm">
                  {recentOrders.map((ord) => (
                    <tr
                      key={ord.id}
                      className="hover:bg-[var(--card-2)]/70 transition-colors"
                    >
                      <td className="py-3 pr-4 font-mono-tabular text-xs font-semibold text-[var(--ink)]">
                        #{ord.order_code}
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[var(--ink)]">
                        {ord.customer_name}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[var(--ink-3)]">
                        {SOURCE_LABELS[ord.source]}
                      </td>
                      <td className="py-3 pr-4 text-xs font-semibold text-[var(--ink-2)]">
                        {STATUS_LABELS[ord.status]}
                      </td>
                      <td className="py-3 text-right font-mono-tabular font-semibold text-[var(--ink)]">
                        {formatCurrencyBRL(Number(ord.total || 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bv-anim-card bv-card lg:col-span-4 p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">Origem dos Pedidos</h2>
              <p className="text-xs text-[var(--ink-3)]">
                Distribuição entre canais conectados ao painel
              </p>
            </div>

            <div className="space-y-3.5">
              {[
                { label: 'WhatsApp IA (Evolution)', pct: whatsappPct, color: 'var(--accent)' },
                { label: 'Página Pública de Pedidos', pct: publicPct, color: 'var(--good)' },
                { label: 'Lançamento Manual CRM', pct: crmPct, color: 'var(--info)' },
              ].map((ch) => (
                <div key={ch.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-[var(--ink-2)]">{ch.label}</span>
                    <span className="font-mono-tabular text-[var(--ink)]">{ch.pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--well)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${ch.pct}%`, backgroundColor: ch.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--line)] space-y-2.5">
            <p className="text-xs font-semibold text-[var(--ink-2)]">Atalhos rápidos</p>
            <div className="grid grid-cols-2 gap-2">
              <Link to="/app/disparos" className="bv-btn-secondary text-xs py-2">
                Disparar Mensagem
              </Link>
              <Link to="/app/cardapio" className="bv-btn-secondary text-xs py-2">
                Editar Cardápio
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
