import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Send, Trash2, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { ToggleSwitch } from '../components/ToggleSwitch';
import type { Client } from '../types';
import { formatPhoneBR, sanitizePhoneNumber } from '../utils/phone';
import { formatCurrencyBRL } from '../utils/orderMath';

export function ClientsPage() {
  const { api } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [notes, setNotes] = useState('');
  const [sendWelcome, setSendWelcome] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadClients = async () => {
    setLoading(true);
    try {
      const list = await api.getClients();
      setClients(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao listar clientes.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, [api]);

  const phonePreview = sanitizePhoneNumber(phone);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phonePreview.valid) {
      notify(phonePreview.error || 'Número de telefone brasileiro inválido.', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await api.saveClient({
        name: name.trim(),
        phone,
        address: address.trim(),
        neighborhood: neighborhood.trim(),
        notes: notes.trim(),
        notify_whatsapp: sendWelcome,
      });
      setClients((prev) => {
        const exists = prev.some((c) => c.id === res.client.id);
        return exists
          ? prev.map((c) => (c.id === res.client.id ? res.client : c))
          : [res.client, ...prev];
      });
      setModalOpen(false);
      setName('');
      setPhone('');
      setAddress('');
      setNeighborhood('');
      setNotes('');
      notify(
        res.welcome_dispatched
          ? 'Cliente salvo e mensagem de boas-vindas disparada no WhatsApp!'
          : 'Cliente salvo com telefone brasileiro sanitizado (+55).',
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar cliente.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: Client) => {
    try {
      await api.deleteClient(c.id);
      setClients((prev) => prev.filter((x) => x.id !== c.id));
      notify(`${c.name} removido da base.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao remover cliente.', 'error');
    }
  };

  const filtered = clients.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone_sanitized.includes(q.replace(/\D/g, '')) ||
      c.neighborhood.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Search + Add Toolbar */}
      <div className="bv-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[var(--ink-4)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome, telefone ou bairro..."
            className="bv-input pl-10"
          />
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="bv-btn-primary text-xs sm:text-sm py-2"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Cliente</span>
        </button>
      </div>

      {/* Clients Table */}
      <div className="bv-card overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-12 rounded-xl bg-[var(--card-2)] animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-base font-bold text-[var(--ink)]">Nenhum cliente encontrado</p>
            <p className="text-xs text-[var(--ink-3)]">
              Clientes são cadastrados automaticamente quando fazem pedidos pela loja pública ou WhatsApp IA.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                  <th className="py-3 px-5">Cliente</th>
                  <th className="py-3 px-4">WhatsApp Sanitizado</th>
                  <th className="py-3 px-4">Bairro / Endereço</th>
                  <th className="py-3 px-4 text-right">Pedidos</th>
                  <th className="py-3 px-4 text-right">Total Gasto</th>
                  <th className="py-3 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)] text-sm">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--card-2)]/70 transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-bold text-[var(--ink)]">{c.name}</p>
                      {c.notes && (
                        <p className="text-xs text-[var(--ink-3)] truncate max-w-xs">{c.notes}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono-tabular text-xs">
                      <p className="font-semibold text-[var(--ink)]">
                        {formatPhoneBR(c.phone_sanitized)}
                      </p>
                      <p className="text-[11px] text-[var(--ink-3)]">{c.phone_sanitized}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[var(--ink-2)]">
                      <p className="font-semibold">{c.neighborhood || '—'}</p>
                      <p className="text-[var(--ink-3)] truncate max-w-[220px]">{c.address}</p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold">
                      {c.total_orders}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-[var(--ink)]">
                      {formatCurrencyBRL(Number(c.total_spent || 0))}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/app/disparos?phone=${encodeURIComponent(c.phone_sanitized)}&name=${encodeURIComponent(c.name)}&clientId=${encodeURIComponent(c.id)}`,
                            )
                          }
                          aria-label={`Enviar WhatsApp para ${c.name}`}
                          className="bv-btn-secondary text-xs py-1.5 px-2.5"
                        >
                          <Send className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span className="hidden sm:inline">WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          aria-label={`Excluir ${c.name}`}
                          className="w-8 h-8 rounded-lg bg-[var(--card-2)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)] flex items-center justify-center text-[var(--ink-3)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Client Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bv-panel rounded-[22px] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[var(--ink)]">Cadastrar Cliente</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-lg bg-[var(--card-2)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Nome completo</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Fernanda Lima"
                  className="bv-input"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">
                  Telefone WhatsApp (BR)
                </label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 99999-1234"
                  className="bv-input"
                />
                {phone.trim() && (
                  <p
                    className={`text-xs flex items-center gap-1.5 font-medium ${
                      phonePreview.valid ? 'text-[var(--good)]' : 'text-[var(--bad)]'
                    }`}
                  >
                    {phonePreview.valid ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span className="font-mono-tabular">
                          Sanitizado: {phonePreview.sanitized}
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>{phonePreview.error}</span>
                      </>
                    )}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">Bairro</label>
                  <input
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    placeholder="Centro"
                    className="bv-input"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink-2)]">Endereço</label>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Rua, número"
                    className="bv-input"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink-2)]">Preferências</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Picanha ao ponto, gosta de farofa extra"
                  className="bv-input"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-semibold text-[var(--ink-2)]">
                  Disparar boas-vindas (se ativo nos eventos)
                </span>
                <ToggleSwitch
                  checked={sendWelcome}
                  onChange={setSendWelcome}
                  label="Disparar mensagem de boas-vindas"
                />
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
                  {saving ? 'Salvando...' : 'Salvar Cliente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
