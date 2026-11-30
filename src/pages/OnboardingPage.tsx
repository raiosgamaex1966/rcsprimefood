import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNiche } from '../contexts/NicheContext';
import { BrandLogo } from '../components/BrandLogo';
import { useToast } from '../components/Toast';
import type { NicheId } from '../config/niches';

export function OnboardingPage() {
  const { completeWorkspaceSetup, userEmail, signOut } = useAuth();
  const { niche, nicheId, allNiches, setNicheId } = useNiche();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [storeName, setStoreName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim()) {
      notify(`Informe o nome da sua loja (${niche.shortName}).`, 'error');
      return;
    }

    setSaving(true);
    try {
      await completeWorkspaceSetup({
        name: storeName.trim(),
        whatsapp_number: whatsapp.trim(),
        address: address.trim(),
      });
      notify(`Sua loja (${niche.shortName}) foi criada com sucesso!`, 'success');
      navigate('/app', { replace: true });
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Não foi possível criar o espaço da loja.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)] flex items-center justify-center p-5">
      <div className="bv-card max-w-lg w-full p-7 space-y-6">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <BrandLogo size="md" subtitle={`Configure sua ${niche.shortName}`} />
            <p className="text-xs text-[var(--ink-3)] pl-11">{userEmail}</p>
          </div>
          <button
            type="button"
            onClick={() => signOut().then(() => navigate('/login'))}
            aria-label="Sair"
            className="w-9 h-9 rounded-xl bg-[var(--card-2)] flex items-center justify-center text-[var(--ink-3)] hover:text-[var(--bad)] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[var(--ink-2)]">
            1. Escolha o segmento da sua loja
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {allNiches.map((item) => {
              const active = item.id === nicheId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setNicheId(item.id as NicheId)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                      : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--ink-2)] hover:border-[var(--line-2)]'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.accent }}
                  />
                  <span className="truncate">{item.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-sm text-[var(--ink-2)] leading-relaxed">
          Falta só um passo! Informe os dados da sua loja para gerar automaticamente seu cardápio
          público, categorias de {niche.shortName.toLowerCase()}, fluxo IA e painel de pedidos.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
              Nome da Loja ({niche.terminology.businessType}) *
            </label>
            <input
              type="text"
              required
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder={niche.terminology.businessPlaceholder}
              className="bv-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
              WhatsApp de atendimento (opcional)
            </label>
            <input
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="(11) 99999-1234"
              className="bv-input font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
              Endereço para retirada (opcional)
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Rua, número e bairro"
              className="bv-input"
            />
          </div>

          <button type="submit" disabled={saving} className="bv-btn-primary w-full py-3 mt-2">
            <span>{saving ? 'Preparando seu painel...' : 'Entrar no Painel'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
