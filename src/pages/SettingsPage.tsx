import React, { useEffect, useState } from 'react';
import {
  Radio,
  RefreshCw,
  Save,
  Plus,
  Trash2,
  Upload,
  Store,
  Copy,
  Check,
  KeyRound,
  QrCode,
  Printer,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNiche } from '../contexts/NicheContext';
import { useToast } from '../components/Toast';
import type { NicheId } from '../config/niches';
import type { Attendant, DeliveryZone, EvolutionConfig, EvolutionInstance } from '../types';

export function SettingsPage() {
  const { api, workspace, setWorkspaceLocal, isDemo, refreshWorkspace } = useAuth();
  const { niche, nicheId, allNiches, setNicheId } = useNiche();
  const { notify } = useToast();

  // Evolution API Config (READ-ONLY instance list)
  const [evo, setEvo] = useState<EvolutionConfig | null>(null);
  const [newEvoKey, setNewEvoKey] = useState('');
  const [instances, setInstances] = useState<EvolutionInstance[]>([]);
  const [loadingInstances, setLoadingInstances] = useState(false);
  const [savingEvo, setSavingEvo] = useState(false);

  // Store Profile & Delivery Zones
  const [storeName, setStoreName] = useState(workspace?.name ?? '');
  const [description, setDescription] = useState(workspace?.description ?? '');
  const [whatsapp, setWhatsapp] = useState(workspace?.whatsapp_number ?? '');
  const [address, setAddress] = useState(workspace?.address ?? '');
  const [openingHours, setOpeningHours] = useState(workspace?.opening_hours ?? '');
  const [logoUrl, setLogoUrl] = useState(workspace?.logo_url ?? '');
  const [bannerUrl, setBannerUrl] = useState(workspace?.banner_url ?? '');
  const [deliveryDefault, setDeliveryDefault] = useState(String(workspace?.delivery_fee_default ?? 7));
  const [freeAbove, setFreeAbove] = useState(
    workspace?.free_delivery_above !== null && workspace?.free_delivery_above !== undefined
      ? String(workspace.free_delivery_above)
      : '',
  );
  const [minOrder, setMinOrder] = useState(String(workspace?.min_order_value ?? 20));
  const [zones, setZones] = useState<DeliveryZone[]>(workspace?.delivery_zones ?? []);
  const [savingStore, setSavingStore] = useState(false);
  const [uploadingField, setUploadingField] = useState<'logo' | 'banner' | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [tableCount, setTableCount] = useState(6);

  // Attendants (Garçons / Comanda Mobile)
  const [attendants, setAttendants] = useState<Attendant[]>([]);
  const [newAttName, setNewAttName] = useState('');
  const [newAttPin, setNewAttPin] = useState('');
  const [savingAtt, setSavingAtt] = useState(false);

  useEffect(() => {
    api
      .getEvolutionConfig()
      .then((cfg) => setEvo(cfg))
      .catch((err) => notify(err instanceof Error ? err.message : 'Erro ao carregar Evolution API.', 'error'));
    api
      .getAttendants()
      .then((list) => setAttendants(list))
      .catch(() => {});
  }, [api]);

  useEffect(() => {
    if (!workspace) return;
    setStoreName(workspace.name);
    setDescription(workspace.description);
    setWhatsapp(workspace.whatsapp_number);
    setAddress(workspace.address);
    setOpeningHours(workspace.opening_hours);
    setLogoUrl(workspace.logo_url);
    setBannerUrl(workspace.banner_url);
    setDeliveryDefault(String(workspace.delivery_fee_default));
    setFreeAbove(workspace.free_delivery_above !== null ? String(workspace.free_delivery_above) : '');
    setMinOrder(String(workspace.min_order_value));
    setZones(workspace.delivery_zones ?? []);
  }, [workspace]);

  const handleListInstances = async () => {
    if (!evo) return;
    setLoadingInstances(true);
    try {
      const res = await api.listEvolutionInstances({
        base_url: evo.base_url.trim() || undefined,
        api_key: newEvoKey.trim() || undefined,
      });
      setInstances(res.instances);
      notify(
        res.instances.length > 0
          ? `${res.instances.length} instância(s) encontrada(s) na Evolution API.`
          : 'Conexão concluída, nenhuma instância encontrada.',
        res.instances.length > 0 ? 'success' : 'info',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Falha ao listar instâncias.', 'error');
    } finally {
      setLoadingInstances(false);
    }
  };

  const handleSaveEvolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evo) return;
    setSavingEvo(true);
    try {
      const saved = await api.saveEvolutionConfig({
        base_url: evo.base_url.trim(),
        api_key: newEvoKey.trim() || undefined,
        selected_instance: evo.selected_instance,
      });
      setEvo(saved);
      setNewEvoKey('');
      notify('Configuração da Evolution API e instância ativa salvas no banco.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar Evolution API.', 'error');
    } finally {
      setSavingEvo(false);
    }
  };

  const handleUploadStoreAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logo' | 'banner',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(field);
    try {
      const { url } = await api.uploadMedia(file, 'store');
      if (field === 'logo') setLogoUrl(url);
      else setBannerUrl(url);
      notify('Mídia enviada para o bucket Supabase bv-media.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Falha no upload de imagem.', 'error');
    } finally {
      setUploadingField(null);
      e.target.value = '';
    }
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStore(true);
    try {
      const { workspace: updated } = await api.updateWorkspace({
        name: storeName.trim(),
        description: description.trim(),
        whatsapp_number: whatsapp.trim(),
        address: address.trim(),
        opening_hours: openingHours.trim(),
        logo_url: logoUrl.trim(),
        banner_url: bannerUrl.trim(),
        delivery_fee_default: Math.max(0, Number(deliveryDefault.replace(',', '.')) || 0),
        free_delivery_above: freeAbove.trim()
          ? Math.max(0, Number(freeAbove.replace(',', '.')) || 0)
          : null,
        min_order_value: Math.max(0, Number(minOrder.replace(',', '.')) || 0),
        delivery_zones: zones.filter((z) => z.name.trim()),
      });
      setWorkspaceLocal(updated);
      notify('Perfil da loja e taxas por bairro atualizados (sincronizados com a IA).', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar loja.', 'error');
    } finally {
      setSavingStore(false);
    }
  };

  const publicLink = `${window.location.origin}/loja/${workspace?.slug || niche.demoStore.slug}`;

  const availableNiches =
    !isDemo && workspace?.allowed_niches && workspace.allowed_niches.length > 0
      ? allNiches.filter((n) => workspace.allowed_niches!.includes(n.id))
      : allNiches;

  const [nicheNames, setNicheNames] = useState<Record<string, string>>({});
  const [savingNicheNames, setSavingNicheNames] = useState(false);

  useEffect(() => {
    if (!workspace?.niche_profiles) return;
    const mapped: Record<string, string> = {};
    for (const [k, v] of Object.entries(workspace.niche_profiles)) {
      if (v?.store_name) mapped[k] = v.store_name;
    }
    setNicheNames(mapped);
  }, [workspace?.niche_profiles]);

  const handleSelectNiche = async (nextId: NicheId) => {
    setNicheId(nextId);
    if (isDemo) {
      await refreshWorkspace();
    } else if (workspace) {
      const updated = await api.updateWorkspace({ active_niche: nextId }).catch(() => null);
      if (updated?.workspace) setWorkspaceLocal(updated.workspace);
    }
    notify('Segmento do sistema atualizado com sucesso!', 'success');
  };

  const handleSaveNicheProfiles = async () => {
    setSavingNicheNames(true);
    try {
      const profiles: Record<string, { store_name?: string }> = {};
      for (const item of availableNiches) {
        const val = (nicheNames[item.id] ?? '').trim();
        if (val) profiles[item.id] = { store_name: val };
      }
      const res = await api.updateWorkspace({ niche_profiles: profiles });
      setWorkspaceLocal(res.workspace);
      notify('Nomes personalizados por nicho salvos!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar nomes por nicho.', 'error');
    } finally {
      setSavingNicheNames(false);
    }
  };

  const copyPublicLink = async () => {
    await navigator.clipboard.writeText(publicLink).catch(() => {});
    setCopiedLink(true);
    notify('Link público da loja copiado!', 'success');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* SECTION 0: NICHE / SEGMENT SWITCHER */}
      <section className="bv-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2.5">
            <Store className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">
                Segmento & Denominações (RCS Prime Food)
              </h2>
              <p className="text-xs text-[var(--ink-3)]">
                Troque o nicho para adaptar automaticamente cores, categorias do cardápio, colunas do Kanban e textos da loja.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent-text)]">
            Ativo: {niche.name}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {availableNiches.map((item) => {
            const active = item.id === nicheId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNiche(item.id as NicheId)}
                className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)] shadow-sm'
                    : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--ink-2)] hover:border-[var(--line-2)]'
                }`}
              >
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: item.accent }}
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{item.shortName}</p>
                  <p className="text-[10px] opacity-75 truncate">
                    {nicheNames[item.id] ? nicheNames[item.id] : `Prefixo #${item.orderPrefix}`}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {availableNiches.length > 1 && (
          <div className="pt-4 border-t border-[var(--line)] space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <p className="text-xs font-bold text-[var(--ink)]">
                  Nome personalizado por nicho
                </p>
                <p className="text-[11px] text-[var(--ink-3)]">
                  Defina um nome diferente para cada segmento liberado (ex.: um nome para Pizzaria e outro para Pastelaria).
                </p>
              </div>
              <button
                type="button"
                disabled={savingNicheNames}
                onClick={handleSaveNicheProfiles}
                className="bv-btn-secondary text-xs py-2 px-3"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingNicheNames ? 'Salvando...' : 'Salvar Nomes'}</span>
              </button>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {availableNiches.map((item) => (
                <div key={item.id} className="space-y-1">
                  <label className="text-[11px] font-semibold text-[var(--ink-2)]">
                    Nome para {item.shortName}
                  </label>
                  <input
                    type="text"
                    value={nicheNames[item.id] ?? ''}
                    onChange={(e) =>
                      setNicheNames((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder={item.terminology.businessPlaceholder}
                    className="bv-input text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 1: EVOLUTION API (LIST & SELECT ONLY — STRICTLY READ-ONLY) */}
      <section className="bv-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2.5">
            <Radio className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">
                Integração Evolution API (v2 / v1)
              </h2>
              <p className="text-xs text-[var(--ink-3)]">
                Credenciais salvas no banco por workspace. Instâncias são estritamente somente leitura (listar e selecionar).
              </p>
            </div>
          </div>
          {evo?.has_api_key && (
            <span className="text-xs font-mono-tabular font-semibold text-[var(--good)]">
              API Key salva: {evo.api_key_masked}
            </span>
          )}
        </div>

        {evo && (
          <form onSubmit={handleSaveEvolution} className="space-y-5">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">
                  Base URL da Evolution API
                </label>
                <input
                  type="url"
                  value={evo.base_url}
                  onChange={(e) => setEvo({ ...evo, base_url: e.target.value })}
                  placeholder="https://api.suaevolution.com.br"
                  className="bv-input font-mono-tabular text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>API Key Global</span>
                </label>
                <input
                  type="password"
                  value={newEvoKey}
                  onChange={(e) => setNewEvoKey(e.target.value)}
                  placeholder={
                    evo.has_api_key
                      ? 'Deixe vazio para manter a chave atual'
                      : 'Informe sua Global API Key'
                  }
                  className="bv-input font-mono-tabular text-xs"
                />
              </div>
            </div>

            {/* Read-Only Instances Listing Panel */}
            <div className="bv-card-sub p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    Instâncias Disponíveis (Somente Leitura)
                  </h3>
                  <p className="text-xs text-[var(--ink-3)]">
                    Consulta <code className="font-mono-tabular">GET /instance/fetchInstances</code> via Edge Function para escolher a instância de disparo.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={loadingInstances}
                  onClick={handleListInstances}
                  className="bv-btn-secondary text-xs py-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingInstances ? 'animate-spin' : ''}`} />
                  <span>{loadingInstances ? 'Buscando...' : 'Listar instâncias'}</span>
                </button>
              </div>

              {instances.length > 0 ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {instances.map((inst) => {
                    const selected = evo.selected_instance === inst.instanceName;
                    return (
                      <button
                        key={inst.instanceName}
                        type="button"
                        onClick={() => setEvo({ ...evo, selected_instance: inst.instanceName })}
                        className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                          selected
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                            : 'bg-[var(--card)] border-[var(--line)] hover:border-[var(--ink-4)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular text-xs font-bold text-[var(--ink)] truncate">
                            {inst.instanceName}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              inst.status === 'open' ? 'text-[var(--good)]' : 'text-[var(--warn)]'
                            }`}
                          >
                            {inst.status}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--ink-3)] truncate mt-1">
                          {inst.profileName || inst.ownerJid || 'Instância Evolution'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[var(--ink-3)]">
                  Instância selecionada atualmente:{' '}
                  <strong className="font-mono-tabular text-[var(--ink)]">
                    {evo.selected_instance || 'Nenhuma selecionada'}
                  </strong>
                  . Clique em &ldquo;Listar instâncias&rdquo; para carregar da sua Evolution API.
                </p>
              )}
            </div>

            <button type="submit" disabled={savingEvo} className="bv-btn-primary">
              <Save className="w-4 h-4" />
              <span>{savingEvo ? 'Salvando...' : 'Salvar Configuração Evolution API'}</span>
            </button>
          </form>
        )}
      </section>

      {/* SECTION 2 & 3: STORE PROFILE, PUBLIC LINK & DELIVERY ZONES */}
      <form onSubmit={handleSaveStore} className="bv-card p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2.5">
            <Store className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">
                Dados da Loja Pública & Taxas por Bairro
              </h2>
              <p className="text-xs text-[var(--ink-3)]">
                Sincronizado automaticamente com o cardápio público e com o Agente IA no WhatsApp
              </p>
            </div>
          </div>

          <button type="button" onClick={copyPublicLink} className="bv-btn-secondary text-xs py-2">
            {copiedLink ? <Check className="w-3.5 h-3.5 text-[var(--good)]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Link copiado' : 'Copiar link público'}</span>
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ink-2)]">Nome da Churrascaria</label>
            <input
              required
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="bv-input"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ink-2)]">WhatsApp de Contato</label>
            <input
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="(11) 99999-1234"
              className="bv-input"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ink-2)]">Endereço (Retirada)</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="bv-input"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ink-2)]">Horário de Funcionamento</label>
            <input
              value={openingHours}
              onChange={(e) => setOpeningHours(e.target.value)}
              className="bv-input"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[var(--ink-2)]">Descrição da Loja</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="bv-input"
          />
        </div>

        {/* Media Uploads to bv-media */}
        <div className="grid md:grid-cols-2 gap-4">
          <div className="bv-card-sub p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-2)]">Banner da Loja (bv-media)</span>
              <label className="bv-btn-secondary text-xs py-1 px-2.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingField === 'banner' ? 'Enviando...' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleUploadStoreAsset(e, 'banner')}
                  className="hidden"
                />
              </label>
            </div>
            <input
              value={bannerUrl}
              onChange={(e) => setBannerUrl(e.target.value)}
              placeholder="URL do banner"
              className="bv-input text-xs"
            />
          </div>

          <div className="bv-card-sub p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-2)]">Logotipo (bv-media)</span>
              <label className="bv-btn-secondary text-xs py-1 px-2.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingField === 'logo' ? 'Enviando...' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleUploadStoreAsset(e, 'logo')}
                  className="hidden"
                />
              </label>
            </div>
            <input
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="URL da logo"
              className="bv-input text-xs"
            />
          </div>
        </div>

        {/* Fees */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ink-2)]">Taxa padrão (R$)</label>
            <input
              type="number"
              step="0.50"
              min={0}
              value={deliveryDefault}
              onChange={(e) => setDeliveryDefault(e.target.value)}
              className="bv-input font-mono-tabular"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ink-2)]">Frete grátis acima de (R$)</label>
            <input
              type="number"
              step="1"
              min={0}
              value={freeAbove}
              onChange={(e) => setFreeAbove(e.target.value)}
              placeholder="Opcional"
              className="bv-input font-mono-tabular"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ink-2)]">Pedido mínimo (R$)</label>
            <input
              type="number"
              step="1"
              min={0}
              value={minOrder}
              onChange={(e) => setMinOrder(e.target.value)}
              className="bv-input font-mono-tabular"
            />
          </div>
        </div>

        {/* Neighborhood Zones */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--ink)]">Taxas por Bairro</h3>
            <button
              type="button"
              onClick={() => setZones([...zones, { name: '', fee: 7, eta: '30-45 min' }])}
              className="bv-btn-secondary text-xs py-1.5 px-2.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Bairro</span>
            </button>
          </div>

          <div className="space-y-2">
            {zones.map((z, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  value={z.name}
                  onChange={(e) =>
                    setZones(zones.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                  }
                  placeholder="Nome do bairro"
                  className="bv-input col-span-5 text-xs"
                />
                <input
                  type="number"
                  step="0.50"
                  min={0}
                  value={z.fee}
                  onChange={(e) =>
                    setZones(
                      zones.map((x, i) => (i === idx ? { ...x, fee: Number(e.target.value) } : x)),
                    )
                  }
                  placeholder="Taxa R$"
                  className="bv-input col-span-3 font-mono-tabular text-xs"
                />
                <input
                  value={z.eta}
                  onChange={(e) =>
                    setZones(zones.map((x, i) => (i === idx ? { ...x, eta: e.target.value } : x)))
                  }
                  placeholder="30-45 min"
                  className="bv-input col-span-3 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setZones(zones.filter((_, i) => i !== idx))}
                  aria-label="Remover bairro"
                  className="col-span-1 h-9 rounded-xl bg-[var(--card-2)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)] flex items-center justify-center text-[var(--ink-3)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <button type="submit" disabled={savingStore} className="bv-btn-primary">
          <Save className="w-4 h-4" />
          <span>{savingStore ? 'Salvando...' : 'Salvar Dados da Loja'}</span>
        </button>
      </form>

      {/* SECTION 3: TABLE QR CODE GENERATOR */}
      <section className="bv-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">
                Placas QR Code para Mesas
              </h2>
              <p className="text-xs text-[var(--ink-3)]">
                O cliente escaneia na mesa, escolhe os itens sem frete e o pedido cai direto no Kanban marcado com a mesa.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-2)]">
              <span>Qtd. Mesas:</span>
              <input
                type="number"
                min={1}
                max={40}
                value={tableCount}
                onChange={(e) => setTableCount(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                className="bv-input w-20 text-center font-mono-tabular py-1.5"
              />
            </label>
            <button
              type="button"
              onClick={() => window.print()}
              className="bv-btn-secondary text-xs py-2 px-3"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir Placas</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: tableCount }, (_, idx) => {
            const num = String(idx + 1).padStart(2, '0');
            const tableUrl = `${publicLink}?mesa=${num}`;
            const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(tableUrl)}`;
            return (
              <div
                key={num}
                className="p-4 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] flex flex-col items-center text-center gap-2.5"
              >
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent)] text-white text-xs font-bold">
                  Mesa {num}
                </span>
                <img
                  src={qrSrc}
                  alt={`QR Code Mesa ${num}`}
                  className="w-28 h-28 rounded-xl bg-white p-1.5 border border-[var(--line)]"
                  loading="lazy"
                />
                <a
                  href={`/loja/${workspace?.slug || niche.demoStore.slug}?mesa=${num}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline"
                >
                  Testar Mesa {num} →
                </a>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 4: ATENDENTES / GARÇONS (COMANDA MOBILE) */}
      <section className="bv-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2.5">
            <UserCheck className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">
                Atendentes & Garçons (Comanda no Celular)
              </h2>
              <p className="text-xs text-[var(--ink-3)]">
                Cadastre sua equipe com um PIN de 4 a 6 dígitos. O garçom escaneia o QR Code da mesa ou acessa o link do garçom para lançar direto para a cozinha.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              const waiterUrl = `${publicLink}?garcom=1`;
              await navigator.clipboard.writeText(waiterUrl).catch(() => {});
              notify(`Link do Garçom copiado: ${waiterUrl}`, 'success');
            }}
            className="bv-btn-secondary text-xs py-2 px-3"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copiar Link do Garçom</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-6">
            <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
              Nome do Atendente / Garçom
            </label>
            <input
              value={newAttName}
              onChange={(e) => setNewAttName(e.target.value)}
              placeholder="Ex.: João Silva"
              className="bv-input text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
              PIN (4 a 6 dígitos)
            </label>
            <input
              value={newAttPin}
              onChange={(e) => setNewAttPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="1234"
              inputMode="numeric"
              className="bv-input text-sm font-mono-tabular"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="button"
              disabled={savingAtt}
              onClick={async () => {
                if (newAttName.trim().length < 2) {
                  notify('Informe o nome do atendente.', 'error');
                  return;
                }
                if (newAttPin.length < 4) {
                  notify('Informe um PIN de 4 a 6 dígitos.', 'error');
                  return;
                }
                setSavingAtt(true);
                try {
                  const created = await api.createAttendant({
                    name: newAttName.trim(),
                    pin: newAttPin,
                  });
                  setAttendants((prev) => [...prev, created]);
                  setNewAttName('');
                  setNewAttPin('');
                  notify(`Atendente "${created.name}" cadastrado!`, 'success');
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Erro ao cadastrar atendente.', 'error');
                } finally {
                  setSavingAtt(false);
                }
              }}
              className="bv-btn-primary w-full py-2.5 text-xs"
            >
              <Plus className="w-4 h-4" />
              <span>{savingAtt ? 'Salvando...' : 'Adicionar Atendente'}</span>
            </button>
          </div>
        </div>

        {attendants.length === 0 ? (
          <p className="text-xs text-[var(--ink-3)] py-3">
            Nenhum atendente cadastrado ainda. Adicione acima para liberar o Modo Garçom na loja.
          </p>
        ) : (
          <div className="divide-y divide-[var(--line)]">
            {attendants.map((att) => (
              <div key={att.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      att.is_active ? 'bg-[var(--good)]' : 'bg-[var(--ink-4)]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--ink)] truncate">{att.name}</p>
                    <p className="text-xs font-mono-tabular text-[var(--ink-3)]">
                      PIN: {att.pin} · {att.is_active ? 'Ativo' : 'Inativo'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const updated = await api.updateAttendant(att.id, { is_active: !att.is_active });
                      setAttendants((prev) => prev.map((a) => (a.id === att.id ? updated : a)));
                    }}
                    className="bv-btn-secondary py-1.5 px-2.5 text-xs"
                  >
                    {att.is_active ? 'Desativar' : 'Ativar'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteAttendant(att.id);
                      setAttendants((prev) => prev.filter((a) => a.id !== att.id));
                      notify('Atendente removido.', 'info');
                    }}
                    aria-label="Remover atendente"
                    className="w-8 h-8 rounded-xl bg-[var(--card-2)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)] flex items-center justify-center text-[var(--ink-3)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
