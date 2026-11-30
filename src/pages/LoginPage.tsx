import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ArrowRight, Sun, Moon, Store, CheckCircle2, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useNiche } from '../contexts/NicheContext';
import { BrandLogo } from '../components/BrandLogo';
import { BRAND_NAME, type NicheId } from '../config/niches';
import { DEMO_IMAGES, NICHE_HERO_IMAGES } from '../services/demoData';
import { MOTION_EASE, q } from '../utils/motion';

export function LoginPage() {
  const { signIn, signUpWithWorkspace, enterDemoMode } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { niche, nicheId, allNiches, setNicheId } = useNiche();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [storeName, setStoreName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (panelRef.current) {
      gsap.fromTo(
        panelRef.current,
        { opacity: 0, y: 18 },
        {
          opacity: 1,
          y: 0,
          duration: q(0.6),
          ease: MOTION_EASE.archOut,
          clearProps: 'transform,opacity',
        },
      );
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!email.trim() || !password) {
      setErrorMsg('Preencha seu e-mail e sua senha para continuar.');
      return;
    }

    if (mode === 'signup' && storeName.trim().length < 2) {
      setErrorMsg(`Informe o nome da sua loja (${niche.shortName}).`);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
        navigate('/app');
      } else {
        const res = await signUpWithWorkspace({
          email,
          password,
          storeName,
          whatsapp,
        });
        if (res.requiresEmailConfirmation) {
          setSuccessMsg(
            'Conta criada! Enviamos um link de confirmação para o seu e-mail. Assim que confirmar, faça login para entrar.',
          );
          setMode('login');
        } else {
          navigate('/app');
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir o acesso agora. Tente novamente.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = () => {
    enterDemoMode();
    navigate('/app');
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)] grid lg:grid-cols-12">
      {/* Left Editorial Hero Column (Desktop) */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-[#141210] text-[#FAF6F0] p-12 flex-col justify-between">
        <img
          src={NICHE_HERO_IMAGES[nicheId] || DEMO_IMAGES.hero}
          alt={niche.name}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#141210] via-[#141210]/55 to-[#141210]/30" />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <BrandLogo size="lg" tone="light" subtitle={niche.name} />
        </div>

        <div className="relative z-10 max-w-lg space-y-5">
          <div className="flex flex-wrap gap-1.5">
            {allNiches.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setNicheId(item.id as NicheId)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                  item.id === nicheId
                    ? 'bg-[var(--accent)] text-white border-[var(--accent)] shadow-sm'
                    : 'bg-white/10 text-[#DFD8CE] border-white/15 hover:bg-white/20'
                }`}
              >
                {item.shortName}
              </button>
            ))}
          </div>
          <h2 className="text-4xl xl:text-[42px] font-bold tracking-tight leading-[1.08] [text-wrap:balance]">
            {niche.terminology.heroHeadline}
          </h2>
          <p className="text-[16px] text-[#DFD8CE] leading-relaxed">
            {niche.terminology.heroSubheadline}
          </p>
          <div className="pt-2 grid grid-cols-3 gap-4 border-t border-white/15">
            <div>
              <p className="text-sm font-semibold text-white">Cardápio Online</p>
              <p className="text-xs text-[#C7BEB2] mt-0.5">Pedidos direto no seu painel</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Atendimento no WhatsApp</p>
              <p className="text-xs text-[#C7BEB2] mt-0.5">Respostas rápidas 24h</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Avisos Automáticos</p>
              <p className="text-xs text-[#C7BEB2] mt-0.5">Do preparo até a entrega</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-[#C7BEB2]">
          <span>{BRAND_NAME} · Gestão Multi-Nicho de Pedidos e WhatsApp IA</span>
          <Link to={`/loja/${niche.demoStore.slug}`} className="text-white hover:underline font-semibold">
            Ver loja de demonstração
          </Link>
        </div>
      </div>

      {/* Right Friendly Auth Column */}
      <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <div className="lg:hidden">
            <BrandLogo size="md" subtitle={niche.shortName} />
          </div>
          <div className="hidden lg:block" />

          <div className="flex items-center gap-2.5">
            <Link to={`/loja/${niche.demoStore.slug}`} className="bv-btn-secondary text-xs py-2 px-3">
              <Store className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Ver Cardápio Demo</span>
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
              className="w-9 h-9 rounded-xl bg-[var(--card)] border border-[var(--line)] flex items-center justify-center text-[var(--ink-2)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div ref={panelRef} className="w-full max-w-md mx-auto my-8">
          <div className="bv-card p-7 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--ink)]">
                {mode === 'login' ? 'Bem-vindo de volta' : 'Crie o espaço da sua loja'}
              </h1>
              <p className="text-sm text-[var(--ink-3)]">
                {mode === 'login'
                  ? 'Entre com seu e-mail para acompanhar pedidos, clientes e mensagens.'
                  : `Comece gratuitamente a receber pedidos no segmento ${niche.shortName}.`}
              </p>
            </div>

            {/* Segmented Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--well)]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                }}
                className={`py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg('');
                }}
                className={`py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
                }`}
              >
                Criar Conta
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] text-sm font-medium"
              >
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="p-3.5 rounded-xl bg-[var(--good-soft)] text-[var(--good)] text-sm font-medium flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="store-name" className="block text-xs font-semibold text-[var(--ink-2)]">
                      Nome da sua Loja ({niche.shortName})
                    </label>
                    <input
                      id="store-name"
                      type="text"
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      placeholder={niche.terminology.businessPlaceholder}
                      className="bv-input"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="store-whatsapp" className="block text-xs font-semibold text-[var(--ink-2)]">
                      WhatsApp de atendimento (opcional)
                    </label>
                    <input
                      id="store-whatsapp"
                      type="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="(11) 99999-1234"
                      className="bv-input"
                    />
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-xs font-semibold text-[var(--ink-2)]">
                  Seu e-mail
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@sualoja.com.br"
                  className="bv-input"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="block text-xs font-semibold text-[var(--ink-2)]">
                  Senha
                </label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="bv-input"
                  minLength={6}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="bv-btn-primary w-full py-2.5 text-[15px]"
              >
                <span>
                  {submitting
                    ? 'Aguarde um instante...'
                    : mode === 'login'
                      ? 'Acessar painel'
                      : 'Criar meu espaço'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="pt-4 border-t border-[var(--line)] space-y-3">
              <p className="text-xs text-center text-[var(--ink-3)]">
                Quer conhecer todas as telas com pedidos de exemplo antes de criar sua conta?
              </p>
              <button
                type="button"
                onClick={handleDemo}
                className="bv-btn-secondary w-full py-2.5"
              >
                <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                <span>Explorar Demonstração ({niche.shortName})</span>
              </button>
            </div>
          </div>
        </div>

        <div className="text-center text-xs text-[var(--ink-3)]">
          Precisa de ajuda para começar?{' '}
          <a
            href={`/guia.html?nicho=${nicheId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--accent-text)] font-semibold hover:underline"
          >
            Abrir Guia de Uso Interativo
          </a>
        </div>
      </div>
    </div>
  );
}
