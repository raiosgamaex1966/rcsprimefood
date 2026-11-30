import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Search,
  Check,
  RefreshCw,
  ExternalLink,
  Users,
  ShoppingBag,
  Ban,
  CheckCircle2,
  Clock,
  Store,
  Copy,
  QrCode,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { NICHE_LIST, type NicheId } from '../config/niches';
import type { AdminTenant, SubscriptionStatus } from '../types';

const STATUS_META: Record<
  SubscriptionStatus,
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  active: {
    label: 'Ativo',
    badgeClass: 'bg-[var(--good-soft)] text-[var(--good)]',
    icon: CheckCircle2,
  },
  trial: {
    label: 'Trial',
    badgeClass: 'bg-[var(--warn-soft)] text-[var(--warn)]',
    icon: Clock,
  },
  suspended: {
    label: 'Suspenso',
    badgeClass: 'bg-[var(--bad-soft)] text-[var(--bad)]',
    icon: Ban,
  },
};

export function AdminPage() {
  const { api, isSuperAdmin, isDemo } = useAuth();
  const { notify } = useToast();

  const [tenants, setTenants] = useState<AdminTenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const copyDemoUrl = async (slug: string) => {
    const fullUrl = `${window.location.origin}/loja/${slug}`;
    await navigator.clipboard.writeText(fullUrl).catch(() => {});
    setCopiedSlug(slug);
    notify(`Link demo copiado: ${fullUrl}`, 'success');
    setTimeout(() => setCopiedSlug(null), 1800);
  };

  const loadTenants = async () => {
    setLoading(true);
    try {
      const res = await api.getAdminTenants();
      setTenants(res.tenants);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar clientes SaaS.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTenants();
  }, [api]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tenants;
    return tenants.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.owner_email.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.whatsapp_number.includes(q),
    );
  }, [tenants, search]);

  const stats = useMemo(
    () => ({
      total: tenants.length,
      active: tenants.filter((t) => t.subscription_status === 'active').length,
      trial: tenants.filter((t) => t.subscription_status === 'trial').length,
      suspended: tenants.filter((t) => t.subscription_status === 'suspended').length,
    }),
    [tenants],
  );

  const handleToggleNiche = async (tenant: AdminTenant, nicheId: NicheId) => {
    const current = tenant.allowed_niches ?? ['churrascaria'];
    const exists = current.includes(nicheId);
    const next = exists ? current.filter((n) => n !== nicheId) : [...current, nicheId];

    if (next.length === 0) {
      notify('O cliente precisa ter pelo menos 1 nicho liberado.', 'error');
      return;
    }

    setSavingId(tenant.id);
    try {
      const res = await api.updateAdminTenant({
        tenant_id: tenant.id,
        allowed_niches: next,
        active_niche: next.includes(tenant.active_niche) ? tenant.active_niche : next[0],
      });
      setTenants((prev) => prev.map((t) => (t.id === tenant.id ? res.tenant : t)));
      notify(`Nichos de "${tenant.name}" atualizados.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao atualizar nichos.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleStatusChange = async (tenant: AdminTenant, status: SubscriptionStatus) => {
    setSavingId(tenant.id);
    try {
      const res = await api.updateAdminTenant({
        tenant_id: tenant.id,
        subscription_status: status,
      });
      setTenants((prev) => prev.map((t) => (t.id === tenant.id ? res.tenant : t)));
      notify(`Status de "${tenant.name}" alterado para ${STATUS_META[status].label}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao alterar status.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  if (!isSuperAdmin && !isDemo) {
    return (
      <div className="bv-card p-8 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 text-[var(--bad)] mx-auto" />
        <h2 className="text-lg font-bold text-[var(--ink)]">Acesso Restrito ao Super Admin</h2>
        <p className="text-sm text-[var(--ink-3)]">
          Esta área é exclusiva para o administrador da plataforma RCS Prime Food.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bv-card p-4">
          <p className="text-xs font-semibold text-[var(--ink-3)]">Total de Assinantes</p>
          <p className="text-2xl font-bold font-mono-tabular text-[var(--ink)] mt-1">{stats.total}</p>
        </div>
        <div className="bv-card p-4">
          <p className="text-xs font-semibold text-[var(--good)]">Planos Ativos</p>
          <p className="text-2xl font-bold font-mono-tabular text-[var(--ink)] mt-1">{stats.active}</p>
        </div>
        <div className="bv-card p-4">
          <p className="text-xs font-semibold text-[var(--warn)]">Em Trial</p>
          <p className="text-2xl font-bold font-mono-tabular text-[var(--ink)] mt-1">{stats.trial}</p>
        </div>
        <div className="bv-card p-4">
          <p className="text-xs font-semibold text-[var(--bad)]">Suspensos</p>
          <p className="text-2xl font-bold font-mono-tabular text-[var(--ink)] mt-1">{stats.suspended}</p>
        </div>
      </div>

      {/* Quick Demo Links per Niche */}
      <div className="bv-card p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--line)]">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="text-sm font-bold text-[var(--ink)]">
              Links das Lojas Demo por Nicho (para apresentação a clientes)
            </h2>
          </div>
          <a
            href="/guia.html"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[var(--accent-text)] hover:underline inline-flex items-center gap-1"
          >
            Guia Interativo <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {NICHE_LIST.map((item) => {
            const demoPath = `/loja/${item.demoStore.slug}`;
            return (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-[var(--card-2)] border border-[var(--line)] flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.accent }}
                    />
                    <span className="text-xs font-bold text-[var(--ink)] truncate">
                      {item.shortName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyDemoUrl(item.demoStore.slug)}
                    title="Copiar link"
                    className="text-[11px] font-semibold text-[var(--ink-3)] hover:text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedSlug === item.demoStore.slug ? (
                      <Check className="w-3.5 h-3.5 text-[var(--good)]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <a
                    href={demoPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono-tabular text-[var(--accent-text)] hover:underline inline-flex items-center gap-1 truncate"
                  >
                    {demoPath}
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                  <a
                    href={`${demoPath}?mesa=05`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir simulação QR Code Mesa 05"
                    className="px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)] inline-flex items-center gap-1 shrink-0"
                  >
                    <QrCode className="w-3 h-3" />
                    Mesa
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bv-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente por nome, e-mail, slug ou WhatsApp..."
            className="bv-input pl-9"
          />
        </div>
        <button type="button" onClick={loadTenants} className="bv-btn-secondary text-xs py-2.5 px-3.5">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {/* Tenants List */}
      {loading ? (
        <div className="bv-card p-8 text-center text-sm text-[var(--ink-3)]">
          Carregando clientes cadastrados...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bv-card p-8 text-center text-sm text-[var(--ink-3)]">
          Nenhum cliente encontrado.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((tenant) => {
            const meta = STATUS_META[tenant.subscription_status] ?? STATUS_META.trial;
            const StatusIcon = meta.icon;
            const isSaving = savingId === tenant.id;

            return (
              <div key={tenant.id} className="bv-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-base font-bold text-[var(--ink)]">{tenant.name}</h3>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.badgeClass}`}>
                        <StatusIcon className="w-3 h-3" />
                        {meta.label}
                      </span>
                      <a
                        href={`/loja/${tenant.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-mono-tabular text-[var(--accent-text)] hover:underline"
                      >
                        /loja/{tenant.slug}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <p className="text-xs text-[var(--ink-3)]">
                      {tenant.owner_email || 'Sem e-mail'} · WhatsApp: {tenant.whatsapp_number || 'Não informado'}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-[var(--ink-2)]">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <ShoppingBag className="w-3.5 h-3.5 text-[var(--accent)]" />
                      {tenant.orders_count} pedidos
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Users className="w-3.5 h-3.5 text-[var(--info)]" />
                      {tenant.clients_count} clientes
                    </span>
                    <div className="flex items-center gap-1 bg-[var(--well)] p-1 rounded-xl">
                      {(['trial', 'active', 'suspended'] as SubscriptionStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleStatusChange(tenant, st)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                            tenant.subscription_status === st
                              ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                              : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {STATUS_META[st].label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Niche Toggle Buttons */}
                <div className="pt-3 border-t border-[var(--line)] space-y-2">
                  <p className="text-xs font-semibold text-[var(--ink-2)]">
                    Nichos liberados para este cliente (clique para ativar/desativar):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {NICHE_LIST.map((item) => {
                      const enabled = (tenant.allowed_niches ?? ['churrascaria']).includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleToggleNiche(tenant, item.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                            enabled
                              ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)] shadow-sm'
                              : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--ink-3)] hover:text-[var(--ink)]'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: item.accent }}
                          />
                          <span>{item.shortName}</span>
                          {enabled && <Check className="w-3.5 h-3.5" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
