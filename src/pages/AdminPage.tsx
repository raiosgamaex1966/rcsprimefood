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
  Upload,
  Save,
  Plus,
  Trash2,
  Image as ImageIcon,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { NICHE_LIST, getNicheConfig, type NicheId } from '../config/niches';
import { buildDemoProductsForNiche, buildDemoWorkspaceForNiche } from '../services/demoData';
import type {
  AdminTenant,
  DemoOverride,
  DemoProductOverride,
  ProductCategory,
  SubscriptionStatus,
} from '../types';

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
  const { api, isSuperAdmin, isDemo, workspace, setWorkspaceLocal } = useAuth();
  const { notify } = useToast();

  const [tenants, setTenants] = useState<AdminTenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Demo Editor State
  const [overridesMap, setOverridesMap] = useState<Record<string, DemoOverride>>({});
  const [editingNiche, setEditingNiche] = useState<NicheId>('churrascaria');
  const [demoStoreName, setDemoStoreName] = useState('');
  const [demoDescription, setDemoDescription] = useState('');
  const [demoBannerUrl, setDemoBannerUrl] = useState('');
  const [demoProducts, setDemoProducts] = useState<DemoProductOverride[]>([]);
  const [savingDemo, setSavingDemo] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);

  const hydrateDemoEditor = (nicheId: NicheId, map: Record<string, DemoOverride>) => {
    const ov = map[nicheId];
    const baseWs = buildDemoWorkspaceForNiche(nicheId);
    const baseProducts = buildDemoProductsForNiche(nicheId);
    setDemoStoreName(ov?.store_name || baseWs.name);
    setDemoDescription(ov?.description || baseWs.description);
    setDemoBannerUrl(ov?.banner_url || baseWs.banner_url);
    if (ov?.products && ov.products.length > 0) {
      setDemoProducts(ov.products);
    } else {
      setDemoProducts(
        baseProducts.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          description: p.description,
          price: p.price,
          unit_label: p.unit_label,
          image_url: p.image_url,
          is_featured: p.is_featured,
          max_free_extras: p.max_free_extras,
        })),
      );
    }
  };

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
      const map: Record<string, DemoOverride> = {};
      for (const ov of res.demo_overrides ?? []) {
        map[ov.niche_id] = ov;
      }
      setOverridesMap(map);
      hydrateDemoEditor(editingNiche, map);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar clientes SaaS.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectEditNiche = (id: NicheId) => {
    setEditingNiche(id);
    hydrateDemoEditor(id, overridesMap);
  };

  const handleUploadDemoAsset = async (file: File, target: 'banner' | number) => {
    const key = String(target);
    setUploadingTarget(key);
    try {
      const res = await api.uploadDemoImage(file, editingNiche);
      if (target === 'banner') {
        setDemoBannerUrl(res.url);
      } else {
        setDemoProducts((prev) =>
          prev.map((p, idx) => (idx === target ? { ...p, image_url: res.url } : p)),
        );
      }
      notify('Imagem enviada! Clique em "Salvar Alterações do Demo" para publicar.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao enviar imagem.', 'error');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleSaveDemoOverride = async () => {
    setSavingDemo(true);
    try {
      const payload: DemoOverride = {
        niche_id: editingNiche,
        store_name: demoStoreName.trim(),
        description: demoDescription.trim(),
        banner_url: demoBannerUrl.trim(),
        products: demoProducts,
      };
      const res = await api.saveDemoOverride(payload);
      setOverridesMap((prev) => ({ ...prev, [editingNiche]: res.override }));
      notify(`Demo "${getNicheConfig(editingNiche).shortName}" atualizado com sucesso!`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar demo.', 'error');
    } finally {
      setSavingDemo(false);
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
      if (workspace && tenant.id === workspace.id) {
        setWorkspaceLocal({
          ...workspace,
          allowed_niches: res.tenant.allowed_niches,
          active_niche: res.tenant.active_niche,
        });
      }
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
      if (workspace && tenant.id === workspace.id) {
        setWorkspaceLocal({
          ...workspace,
          subscription_status: res.tenant.subscription_status,
        });
      }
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

      {/* Demo Editor (Super Admin can customize images & texts for each niche demo) */}
      <div className="bv-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-[var(--accent)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--ink)]">
                Editor das Lojas Demo (Trocar Imagens e Textos)
              </h2>
              <p className="text-[11px] text-[var(--ink-3)]">
                Escolha o nicho abaixo, envie suas fotos ou edite os nomes/descrições e salve direto no banco.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={savingDemo}
            onClick={handleSaveDemoOverride}
            className="bv-btn-primary text-xs py-2 px-4"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingDemo ? 'Salvando...' : 'Salvar Alterações do Demo'}</span>
          </button>
        </div>

        {/* Niche Selector Tabs */}
        <div className="flex flex-wrap gap-2">
          {NICHE_LIST.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectEditNiche(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                editingNiche === item.id
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: editingNiche === item.id ? '#fff' : item.accent }}
              />
              <span>{item.shortName}</span>
            </button>
          ))}
        </div>

        {/* Store Header Fields */}
        <div className="grid md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-4 space-y-2">
            <label className="block text-xs font-semibold text-[var(--ink-2)]">Banner Principal</label>
            <div className="rounded-xl overflow-hidden border border-[var(--line)] bg-[var(--card-2)] aspect-[16/9]">
              {demoBannerUrl ? (
                <img src={demoBannerUrl} alt="Banner demo" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-[var(--ink-3)]">
                  Sem banner
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <label className="bv-btn-secondary text-xs py-1.5 px-3 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingTarget === 'banner' ? 'Enviando...' : 'Enviar Foto'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadDemoAsset(f, 'banner');
                  }}
                />
              </label>
              <input
                type="text"
                value={demoBannerUrl}
                onChange={(e) => setDemoBannerUrl(e.target.value)}
                placeholder="URL da imagem..."
                className="bv-input text-xs flex-1"
              />
            </div>
          </div>

          <div className="md:col-span-8 space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--ink-2)]">Nome da Loja Demo</label>
              <input
                type="text"
                value={demoStoreName}
                onChange={(e) => setDemoStoreName(e.target.value)}
                className="bv-input text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--ink-2)]">Descrição / Chamada da Loja</label>
              <textarea
                rows={3}
                value={demoDescription}
                onChange={(e) => setDemoDescription(e.target.value)}
                className="bv-input text-xs resize-none"
              />
            </div>
          </div>
        </div>

        {/* Demo Products List */}
        <div className="space-y-3 pt-2 border-t border-[var(--line)]">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-3)]">
              Produtos do Demo ({demoProducts.length})
            </h3>
            <button
              type="button"
              onClick={() =>
                setDemoProducts((prev) => [
                  ...prev,
                  {
                    id: `prod-${Date.now()}`,
                    name: 'Novo Item Demo',
                    category: 'espetinho',
                    description: 'Descrição do produto...',
                    price: 19.9,
                    unit_label: 'Unidade',
                    image_url: '',
                    is_featured: false,
                    max_free_extras: 2,
                  },
                ])
              }
              className="bv-btn-secondary text-xs py-1.5 px-3"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Produto</span>
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            {demoProducts.map((prod, idx) => (
              <div
                key={prod.id + idx}
                className="p-3.5 rounded-xl bg-[var(--card-2)] border border-[var(--line)] space-y-2.5"
              >
                <div className="flex gap-3 items-start">
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-[var(--card)] border border-[var(--line)] shrink-0">
                    {prod.image_url ? (
                      <img src={prod.image_url} alt={prod.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-[var(--ink-3)]">
                        Sem foto
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={prod.name}
                        onChange={(e) =>
                          setDemoProducts((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                          )
                        }
                        placeholder="Nome do produto"
                        className="bv-input text-xs font-semibold flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => setDemoProducts((prev) => prev.filter((_, i) => i !== idx))}
                        title="Remover item"
                        className="w-8 h-8 rounded-lg bg-[var(--card)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)] flex items-center justify-center text-[var(--ink-3)] shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={prod.category}
                        onChange={(e) =>
                          setDemoProducts((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, category: e.target.value as ProductCategory } : x,
                            ),
                          )
                        }
                        className="bv-input text-[11px]"
                      >
                        {Object.entries(getNicheConfig(editingNiche).terminology.categories).map(
                          ([catKey, catLabel]) => (
                            <option key={catKey} value={catKey}>
                              {catLabel}
                            </option>
                          ),
                        )}
                      </select>
                      <input
                        type="number"
                        step="0.50"
                        value={prod.price}
                        onChange={(e) =>
                          setDemoProducts((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, price: Number(e.target.value) || 0 } : x)),
                          )
                        }
                        placeholder="Preço"
                        className="bv-input text-[11px] font-mono-tabular"
                      />
                      <input
                        type="text"
                        value={prod.unit_label}
                        onChange={(e) =>
                          setDemoProducts((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, unit_label: e.target.value } : x)),
                          )
                        }
                        placeholder="Unidade"
                        className="bv-input text-[11px]"
                      />
                    </div>
                  </div>
                </div>

                <input
                  type="text"
                  value={prod.description}
                  onChange={(e) =>
                    setDemoProducts((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)),
                    )
                  }
                  placeholder="Descrição do produto"
                  className="bv-input text-xs"
                />

                <div className="flex gap-2 items-center">
                  <label className="bv-btn-secondary text-[11px] py-1.5 px-2.5 cursor-pointer shrink-0">
                    <Upload className="w-3 h-3" />
                    <span>{uploadingTarget === String(idx) ? 'Enviando...' : 'Trocar Foto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadDemoAsset(f, idx);
                      }}
                    />
                  </label>
                  <input
                    type="text"
                    value={prod.image_url}
                    onChange={(e) =>
                      setDemoProducts((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, image_url: e.target.value } : x)),
                      )
                    }
                    placeholder="URL da foto..."
                    className="bv-input text-[11px] flex-1"
                  />
                </div>
              </div>
            ))}
          </div>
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
