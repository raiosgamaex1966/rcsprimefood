import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Check,
  QrCode,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  Moon,
  Workflow,
  Zap,
  Layers,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useNiche } from '../contexts/NicheContext';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { BRAND_NAME, type NicheId } from '../config/niches';

const PLANS = [
  {
    name: 'Starter · 1 Nicho',
    price: 'R$ 97',
    period: '/mês',
    description: 'Ideal para quem opera em um único segmento (ex.: só Salgaderia ou só Pizzaria).',
    features: [
      '1 Nicho liberado à escolha',
      'Cardápio Digital + QR Code de Mesas',
      'Kanban de Pedidos em Tempo Real',
      'Evolution API + Anti-Ban 7 Camadas',
      'Agente WhatsApp IA (5 Nós)',
    ],
    highlighted: false,
  },
  {
    name: 'Multi-Nicho Pro',
    price: 'R$ 167',
    period: '/mês',
    description: 'Para operações híbridas (ex.: Pizzaria + Pastelaria ou Churrascaria + Bebidas).',
    features: [
      'Até 3 Nichos liberados no mesmo painel',
      'Nome personalizado por nicho',
      'Cardápio Digital + QR Code de Mesas ilimitado',
      'Disparos em massa com Anti-Ban',
      'Base de Conhecimento IA avançada',
    ],
    highlighted: true,
  },
  {
    name: 'Prime Full · Todos os Nichos',
    price: 'R$ 247',
    period: '/mês',
    description: 'Para redes, dark kitchens e grupos gastronômicos com múltiplas marcas.',
    features: [
      'Todos os 7 Nichos liberados',
      'Multi-lojas e nomes independentes',
      'Suporte prioritário na implantação',
      'Workflow IA completo + Webhook dedicado',
      'Atualizações contínuas sem custo extra',
    ],
    highlighted: false,
  },
];

export function LandingPage() {
  const { niche, nicheId, allNiches, setNicheId } = useNiche();
  const { theme, toggleTheme } = useTheme();
  const { enterDemoMode } = useAuth();
  const navigate = useNavigate();

  const handleDemo = () => {
    enterDemoMode();
    navigate('/app');
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-30 bg-[var(--bg)]/90 backdrop-blur-md border-b border-[var(--line)]">
        <div className="max-w-6xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" aria-label={BRAND_NAME}>
            <BrandLogo size="md" subtitle="Plataforma SaaS Food" />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-[var(--ink-2)]">
            <a href="#recursos" className="hover:text-[var(--ink)] transition-colors">
              Recursos
            </a>
            <a href="#mesas" className="hover:text-[var(--ink)] transition-colors">
              QR Code Mesas
            </a>
            <a href="#planos" className="hover:text-[var(--ink)] transition-colors">
              Planos
            </a>
            <a href="/guia.html" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--ink)] transition-colors">
              Guia
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar tema"
              className="w-9 h-9 rounded-xl bg-[var(--card)] border border-[var(--line)] flex items-center justify-center text-[var(--ink-2)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link to="/login" className="bv-btn-secondary text-xs sm:text-sm py-2 px-3.5">
              Entrar
            </Link>
            <Link to="/login" className="bv-btn-primary text-xs sm:text-sm py-2 px-3.5">
              <span>Começar Grátis</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-4 md:px-6 pt-10 md:pt-16 pb-12">
        <div className="bv-card-noir rounded-[28px] p-7 md:p-12 relative overflow-hidden">
          <div className="max-w-3xl space-y-6 relative z-10">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-[#FAF6F0]">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Sistema único multi-nicho para Food Service & Delivery</span>
            </span>

            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
              {niche.terminology.heroHeadline}
            </h1>

            <p className="text-base sm:text-lg text-[#D5CEC4] leading-relaxed max-w-2xl">
              {niche.terminology.heroSubheadline}
            </p>

            {/* Live Niche Preview Switcher */}
            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B8B0A6]">
                Teste o sistema adaptado ao seu segmento em 1 clique:
              </p>
              <div className="flex flex-wrap gap-2">
                {allNiches.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setNicheId(item.id as NicheId)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      item.id === nicheId
                        ? 'bg-[var(--accent)] text-white border-[var(--accent)] shadow-sm'
                        : 'bg-white/10 text-[#E6DFD6] border-white/15 hover:bg-white/20'
                    }`}
                  >
                    {item.shortName}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button type="button" onClick={handleDemo} className="bv-btn-primary py-3 px-5 text-sm">
                <Zap className="w-4 h-4" />
                <span>Testar Painel Demonstração ({niche.shortName})</span>
              </button>
              <Link
                to={`/loja/${niche.demoStore.slug}`}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold border border-white/15 transition-colors"
              >
                <Store className="w-4 h-4 text-[var(--accent)]" />
                <span>Ver Cardápio Demo</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Core Features */}
      <section id="recursos" className="max-w-6xl mx-auto px-4 md:px-6 py-10 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-text)]">
            Tudo em um só lugar
          </p>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[var(--ink)]">
            Feito para vender mais no balcão, na mesa e no WhatsApp
          </h2>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bv-card p-5 space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center">
              <Store className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base text-[var(--ink)]">Cardápio Digital Próprio</h3>
            <p className="text-xs text-[var(--ink-3)] leading-relaxed">
              Link exclusivo sem comissão por pedido, com adicionais gratuitos/pagos e taxa automática por bairro.
            </p>
          </div>

          <div className="bv-card p-5 space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base text-[var(--ink)]">Atendente IA no WhatsApp</h3>
            <p className="text-xs text-[var(--ink-3)] leading-relaxed">
              Workflow de 5 nós integrado à OpenAI e Evolution API que tira dúvidas e fecha pedidos 24h por dia.
            </p>
          </div>

          <div className="bv-card p-5 space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base text-[var(--ink)]">Proteção Anti-Ban 7 Camadas</h3>
            <p className="text-xs text-[var(--ink-3)] leading-relaxed">
              Disparos e avisos de status com intervalos aleatórios, Spintax, horário de silêncio e cotas seguras.
            </p>
          </div>

          <div className="bv-card p-5 space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base text-[var(--ink)]">Multi-Nicho Configurável</h3>
            <p className="text-xs text-[var(--ink-3)] leading-relaxed">
              Opere 1 segmento ou combine vários (ex.: Pizzaria + Pastelaria) com nomes personalizados por nicho.
            </p>
          </div>
        </div>
      </section>

      {/* QR Code Table Ordering Highlight */}
      <section id="mesas" className="max-w-6xl mx-auto px-4 md:px-6 py-8">
        <div className="bv-card p-6 md:p-8 grid md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-8 space-y-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] text-xs font-bold">
              <QrCode className="w-3.5 h-3.5" />
              <span>Placas de Mesa com QR Code</span>
            </span>
            <h2 className="text-2xl font-bold text-[var(--ink)]">
              O cliente aponta a câmera na mesa e o pedido cai direto no seu Kanban
            </h2>
            <p className="text-sm text-[var(--ink-2)] leading-relaxed">
              Gere placas prontas para imprimir com QR Code exclusivo para cada mesa (ex.: <code>?mesa=05</code>).
              O cardápio abre já identificado com o número da mesa, sem cobrar frete e sem pedir endereço — enviando o pedido direto para a cozinha.
            </p>
          </div>
          <div className="md:col-span-4 flex flex-col gap-2.5">
            <Link to={`/loja/${niche.demoStore.slug}?mesa=05`} className="bv-btn-primary py-3 px-4 text-sm justify-center">
              <QrCode className="w-4 h-4" />
              <span>Simular Pedido na Mesa 05</span>
            </Link>
            <Link to="/login" className="bv-btn-secondary py-2.5 px-4 text-xs justify-center">
              <Workflow className="w-3.5 h-3.5" />
              <span>Criar minha loja agora</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Pricing Plans */}
      <section id="planos" className="max-w-6xl mx-auto px-4 md:px-6 py-12 space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-text)]">
            Planos SaaS
          </p>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[var(--ink)]">
            Escolha o plano ideal para a sua operação
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`bv-card p-6 flex flex-col justify-between space-y-6 ${
                plan.highlighted ? 'border-2 border-[var(--accent)] shadow-md' : ''
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-lg text-[var(--ink)]">{plan.name}</h3>
                  {plan.highlighted && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[var(--accent)] text-white">
                      Mais Popular
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold font-mono-tabular text-[var(--ink)]">
                    {plan.price}
                  </span>
                  <span className="text-xs text-[var(--ink-3)]">{plan.period}</span>
                </div>
                <p className="text-xs text-[var(--ink-3)] leading-relaxed">{plan.description}</p>
                <ul className="space-y-2 pt-2 border-t border-[var(--line)]">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-xs text-[var(--ink-2)]">
                      <Check className="w-4 h-4 text-[var(--good)] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                to="/login"
                className={plan.highlighted ? 'bv-btn-primary w-full py-2.5 text-sm' : 'bv-btn-secondary w-full py-2.5 text-sm'}
              >
                <span>Começar com {plan.name.split('·')[0].trim()}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--line)] py-8 px-4 text-center text-xs text-[var(--ink-3)]">
        <p>
          <strong>{BRAND_NAME}</strong> · CRM, Cardápio Digital, QR Code de Mesas & WhatsApp IA Multi-Nicho
        </p>
      </footer>
    </div>
  );
}
