import React, { useEffect, useState } from 'react';
import { Plus, Upload, Trash2, Edit3, Flame, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNiche } from '../contexts/NicheContext';
import { useToast } from '../components/Toast';
import { ToggleSwitch } from '../components/ToggleSwitch';
import type { Product, ProductCategory } from '../types';
import { formatCurrencyBRL } from '../utils/orderMath';

const CATEGORY_TABS: Array<{ key: 'all' | ProductCategory; label: string }> = [
  { key: 'all', label: 'Todos' },
  { key: 'espetinho', label: 'Espetinhos' },
  { key: 'combo', label: 'Combos' },
  { key: 'porcao', label: 'Porções' },
  { key: 'acompanhamento', label: 'Acompanhamentos' },
  { key: 'bebida', label: 'Bebidas' },
];

const EMPTY_FORM = {
  name: '',
  category: 'espetinho' as ProductCategory,
  description: '',
  price: '15.00',
  unit_label: 'Unidade',
  image_url: '',
  is_available: true,
  is_featured: false,
  max_free_extras: 2,
};

export function ProductsPage() {
  const { api } = useAuth();
  const { niche, nicheId } = useNiche();
  const { notify } = useToast();

  const categoryTabs: Array<{ key: 'all' | ProductCategory; label: string }> = [
    { key: 'all', label: 'Todos' },
    { key: 'espetinho', label: niche.terminology.categories.espetinho },
    { key: 'combo', label: niche.terminology.categories.combo },
    { key: 'porcao', label: niche.terminology.categories.porcao },
    { key: 'acompanhamento', label: niche.terminology.categories.acompanhamento },
    { key: 'bebida', label: niche.terminology.categories.bebida },
  ];

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | ProductCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const list = await api.getProducts();
      setProducts(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar cardápio.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, [api, nicheId]);

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      category: p.category,
      description: p.description,
      price: String(p.price),
      unit_label: p.unit_label || 'Unidade',
      image_url: p.image_url || '',
      is_available: p.is_available,
      is_featured: p.is_featured,
      max_free_extras: p.max_free_extras,
    });
    setModalOpen(true);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { url } = await api.uploadMedia(file, 'products');
      setForm((prev) => ({ ...prev, image_url: url }));
      notify('Imagem enviada para o bucket bv-media com sucesso.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Falha ao enviar imagem.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      notify('Informe o nome do item.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim(),
        price: Math.max(0, Number(form.price.replace(',', '.')) || 0),
        unit_label: form.unit_label.trim() || 'Unidade',
        image_url: form.image_url.trim(),
        is_available: form.is_available,
        is_featured: form.is_featured,
        max_free_extras: Math.max(0, Number(form.max_free_extras) || 0),
      };

      if (editingId) {
        const updated = await api.updateProduct(editingId, payload);
        setProducts((prev) => prev.map((p) => (p.id === editingId ? updated : p)));
        notify('Produto atualizado. A IA e a Loja Pública já refletem o novo valor.', 'success');
      } else {
        const created = await api.createProduct(payload);
        setProducts((prev) => [...prev, created]);
        notify('Item adicionado ao cardápio!', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar item.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailable = async (p: Product) => {
    try {
      const updated = await api.updateProduct(p.id, { is_available: !p.is_available });
      setProducts((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
      notify(
        updated.is_available
          ? `${p.name} disponível no cardápio e no WhatsApp IA.`
          : `${p.name} pausado temporariamente.`,
        'info',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao atualizar disponibilidade.', 'error');
    }
  };

  const handleDelete = async (p: Product) => {
    try {
      await api.deleteProduct(p.id);
      setProducts((prev) => prev.filter((x) => x.id !== p.id));
      notify(`${p.name} removido do cardápio.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao excluir item.', 'error');
    }
  };

  const filtered =
    filter === 'all' ? products : products.filter((p) => p.category === filter);

  return (
    <div className="space-y-5">
      {/* Filter Bar & CTA */}
      <div className="bv-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--well)]">
          {categoryTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab.key
                  ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button type="button" onClick={openNew} className="bv-btn-primary text-xs sm:text-sm py-2">
          <Plus className="w-4 h-4" />
          <span>Novo Item</span>
        </button>
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-52 rounded-[20px] bg-[var(--card)] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bv-card p-12 text-center space-y-3">
          <p className="text-base font-bold text-[var(--ink)]">Nenhum item nesta categoria</p>
          <p className="text-sm text-[var(--ink-3)]">
            Cadastre itens de {niche.shortName.toLowerCase()}, combos, {niche.terminology.extrasLabel.toLowerCase()} ou bebidas — tudo sincroniza automaticamente com a IA e a página pública.
          </p>
          <button type="button" onClick={openNew} className="bv-btn-primary">
            <Plus className="w-4 h-4" />
            <span>Cadastrar primeiro item</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <article
              key={p.id}
              className={`bv-card overflow-hidden flex flex-col justify-between transition-opacity ${
                p.is_available ? '' : 'opacity-65'
              }`}
            >
              <div className="aspect-[16/10] bg-[var(--card-2)] relative overflow-hidden">
                {p.image_url ? (
                  <img
                    src={p.image_url}
                    alt={p.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[var(--ink-4)]">
                    <Flame className="w-7 h-7" />
                    <span className="text-xs font-medium">{p.unit_label}</span>
                  </div>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-3)]">
                    <span className="capitalize">
                      {p.category} · {p.unit_label}
                    </span>
                    {p.is_featured && (
                      <span className="font-semibold text-[var(--accent-text)]">Destaque</span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-[var(--ink)] leading-snug">{p.name}</h3>
                  {p.description && (
                    <p className="text-xs text-[var(--ink-3)] line-clamp-2">{p.description}</p>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold font-mono-tabular text-[var(--ink)]">
                      {p.price === 0 ? 'Incluso' : formatCurrencyBRL(p.price)}
                    </p>
                    {p.max_free_extras > 0 && p.category !== 'acompanhamento' && (
                      <p className="text-[11px] text-[var(--ink-3)]">
                        Até {p.max_free_extras} acomp. grátis
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <ToggleSwitch
                      checked={p.is_available}
                      onChange={() => handleToggleAvailable(p)}
                      label={`Disponibilidade de ${p.name}`}
                    />
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      aria-label={`Editar ${p.name}`}
                      className="w-8 h-8 rounded-lg bg-[var(--card-2)] hover:bg-[var(--well)] flex items-center justify-center text-[var(--ink-2)] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      aria-label={`Excluir ${p.name}`}
                      className="w-8 h-8 rounded-lg bg-[var(--card-2)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)] flex items-center justify-center text-[var(--ink-3)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create / Edit Modal with Supabase Bucket Upload */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bv-panel rounded-[22px] p-6 max-h-[90dvh] overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[var(--ink)]">
                {editingId ? 'Editar Item do Cardápio' : 'Novo Item do Cardápio'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-lg bg-[var(--card-2)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Nome do produto</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex.: Espetinho de Picanha Premium"
                  className="bv-input"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">Categoria</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as ProductCategory })
                    }
                    className="bv-input"
                  >
                    <option value="espetinho">{niche.terminology.categories.espetinho}</option>
                    <option value="combo">{niche.terminology.categories.combo}</option>
                    <option value="porcao">{niche.terminology.categories.porcao}</option>
                    <option value="acompanhamento">{niche.terminology.categories.acompanhamento}</option>
                    <option value="bebida">{niche.terminology.categories.bebida}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">Preço (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className="bv-input font-mono-tabular"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">Unidade</label>
                  <input
                    value={form.unit_label}
                    onChange={(e) => setForm({ ...form, unit_label: e.target.value })}
                    placeholder="Ex.: Unidade · 150g"
                    className="bv-input"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Descrição</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Ingredientes, corte, tempero ou sugestão de ponto"
                  className="bv-input"
                />
              </div>

              {/* Upload de Mídia via Bucket Supabase bv-media */}
              <div className="bv-card-sub p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ink-2)]">
                    Foto do Produto (Bucket Supabase bv-media)
                  </span>
                  <label className="bv-btn-secondary text-xs py-1.5 px-3 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploading ? 'Enviando...' : 'Enviar Foto'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleUploadImage}
                      className="hidden"
                      disabled={uploading}
                    />
                  </label>
                </div>

                <input
                  value={form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  placeholder="URL da imagem ou faça upload acima"
                  className="bv-input text-xs"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3 items-center">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">
                    Acomp. grátis inclusos
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={form.max_free_extras}
                    onChange={(e) => setForm({ ...form, max_free_extras: Number(e.target.value) })}
                    className="bv-input font-mono-tabular"
                  />
                </div>

                <div className="flex items-center gap-2.5 pt-4">
                  <ToggleSwitch
                    checked={form.is_available}
                    onChange={(v) => setForm({ ...form, is_available: v })}
                    label="Disponível"
                  />
                  <span className="text-xs font-semibold">Disponível</span>
                </div>

                <div className="flex items-center gap-2.5 pt-4">
                  <ToggleSwitch
                    checked={form.is_featured}
                    onChange={(v) => setForm({ ...form, is_featured: v })}
                    label="Destaque"
                  />
                  <span className="text-xs font-semibold">Destaque</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="bv-btn-secondary"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="bv-btn-primary">
                  {saving ? 'Salvando...' : editingId ? 'Salvar Alterações' : 'Adicionar Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
