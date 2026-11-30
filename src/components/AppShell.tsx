import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import {
  LayoutDashboard,
  ClipboardList,
  Flame,
  Users,
  Send,
  Workflow,
  Bot,
  Settings,
  Store,
  BookOpen,
  Sun,
  Moon,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  Menu,
  X,
  ShieldCheck,
  ChefHat,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useNiche } from '../contexts/NicheContext';
import { BrandLogo } from './BrandLogo';
import { BRAND_NAME, type NicheId } from '../config/niches';
import { MOTION_DURATION, MOTION_EASE, q } from '../utils/motion';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

const PRIMARY_ITEMS: NavItem[] = [
  { to: '/app', label: 'Visão Geral', icon: LayoutDashboard, end: true },
  { to: '/app/pedidos', label: 'Pedidos', icon: ClipboardList },
  { to: '/app/cozinha', label: 'Cozinha (KDS)', icon: ChefHat },
  { to: '/app/cardapio', label: 'Cardápio', icon: Flame },
  { to: '/app/clientes', label: 'Clientes', icon: Users },
];

const AUTOMATION_ITEMS: NavItem[] = [
  { to: '/app/disparos', label: 'Disparos & Anti-Ban', icon: Send },
  { to: '/app/workflow', label: 'Fluxo IA (5 Nós)', icon: Workflow },
  { to: '/app/agente-ia', label: 'Agente IA & Base', icon: Bot },
];

const ROUTE_TITLES: Record<string, string> = {
  '/app': 'Visão Geral',
  '/app/pedidos': 'Pedidos · Kanban',
  '/app/cozinha': 'Cozinha (KDS) · Produção',
  '/app/cardapio': 'Cardápio na Brasa',
  '/app/clientes': 'Clientes CRM',
  '/app/disparos': 'Central de Disparos WhatsApp',
  '/app/workflow': 'Fluxo WhatsApp IA (5 Nós)',
  '/app/agente-ia': 'Agente IA & Base de Conhecimento',
  '/app/configuracoes': 'Configurações & Evolution API',
  '/admin': 'Super Admin · Gestão SaaS',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { workspace, isDemo, isSuperAdmin, userEmail, signOut, refreshWorkspace, setWorkspaceLocal, api } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { niche, nicheId, allNiches, setNicheId } = useNiche();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('brasaviva_sidebar_collapsed') === '1';
  });
  const [automationOpen, setAutomationOpen] = useState(true);
  const [collapsedFlyoutOpen, setCollapsedFlyoutOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const mainRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  const isAutomationActive = AUTOMATION_ITEMS.some((item) =>
    location.pathname.startsWith(item.to),
  );

  // Keyboard shortcut '[' toggles sidebar on desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === '[' && window.innerWidth >= 768) {
        e.preventDefault();
        setCollapsed((prev) => {
          const next = !prev;
          window.localStorage.setItem('brasaviva_sidebar_collapsed', next ? '1' : '0');
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // GSAP staggered label fade on sidebar expand
  useEffect(() => {
    if (!collapsed && labelsRef.current) {
      const labels = labelsRef.current.querySelectorAll('.bv-nav-label');
      if (labels.length > 0) {
        gsap.fromTo(
          labels,
          { opacity: 0, x: -6 },
          {
            opacity: 1,
            x: 0,
            duration: q(0.24),
            stagger: 0.015,
            ease: MOTION_EASE.uiOut,
            clearProps: 'transform,opacity',
          },
        );
      }
    }
    if (!collapsed) {
      setCollapsedFlyoutOpen(false);
    }
  }, [collapsed]);

  // GSAP subtle route transition
  useEffect(() => {
    if (mainRef.current) {
      gsap.fromTo(
        mainRef.current,
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: q(MOTION_DURATION.routeEnter * 0.65),
          ease: MOTION_EASE.archOut,
          clearProps: 'transform,opacity',
        },
      );
    }
    setMobileMenuOpen(false);
    setCollapsedFlyoutOpen(false);
  }, [location.pathname]);

  // GSAP bottom sheet entrance on mobile
  useEffect(() => {
    if (mobileMenuOpen && sheetRef.current) {
      gsap.fromTo(
        sheetRef.current,
        { y: 40, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: q(0.32),
          ease: MOTION_EASE.archOut,
          clearProps: 'transform,opacity',
        },
      );
    }
  }, [mobileMenuOpen]);

  const toggleSidebar = () => {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem('brasaviva_sidebar_collapsed', next ? '1' : '0');
      return next;
    });
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const pageTitle =
    location.pathname === '/app/cardapio'
      ? niche.terminology.menuTitle
      : ROUTE_TITLES[location.pathname] ?? BRAND_NAME;
  const publicStoreUrl = workspace?.slug ? `/loja/${workspace.slug}` : `/loja/${niche.demoStore.slug}`;

  const availableNiches =
    !isDemo && workspace?.allowed_niches && workspace.allowed_niches.length > 0
      ? allNiches.filter((n) => workspace.allowed_niches!.includes(n.id))
      : allNiches;

  const activeStoreDisplayName =
    workspace?.niche_profiles?.[nicheId]?.store_name?.trim() ||
    workspace?.name ||
    `Minha ${niche.shortName}`;

  const handleNicheSwitch = async (nextId: NicheId) => {
    setNicheId(nextId);
    if (isDemo) {
      await refreshWorkspace();
    } else if (workspace) {
      try {
        const res = await api.updateWorkspace({ active_niche: nextId });
        if (res.workspace) setWorkspaceLocal(res.workspace);
      } catch {
        // keep local selection if network fails
      }
    }
  };

  const isPrimaryMobileRoute =
    location.pathname === '/app' ||
    location.pathname === '/app/pedidos' ||
    location.pathname === '/app/disparos' ||
    location.pathname === '/app/workflow';

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)] flex flex-col">
      {/* =====================================================================
          DESKTOP FLOATING SIDEBAR (Expanded 248px ↔ Collapsed 76px)
         ===================================================================== */}
      <aside
        ref={labelsRef}
        aria-label="Navegação principal"
        data-testid="desktop-sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        style={{ width: collapsed ? 76 : 248 }}
        className="hidden md:flex fixed left-3 top-3 bottom-3 z-30 rounded-[22px] bv-sidebar-surface flex-col transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] select-none"
      >
        {/* Sidebar Header — adapts cleanly between horizontal (expanded) and stacked (collapsed) */}
        <div
          className={`shrink-0 border-b border-[var(--line)] ${
            collapsed
              ? 'flex flex-col items-center gap-2 py-3 px-2'
              : 'flex items-center justify-between h-16 px-4'
          }`}
        >
          <Link
            to="/app"
            title={`${BRAND_NAME} · Visão Geral`}
            className="flex items-center gap-2.5 min-w-0"
          >
            <BrandLogo size="md" collapsed={collapsed} />
          </Link>

          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            title={collapsed ? 'Expandir menu ([)' : 'Recolher menu ([)'}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-3)] hover:text-[var(--ink)] hover:bg-[var(--card-2)] transition-colors shrink-0 cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Navigation Links Area */}
        <nav className="flex-1 overflow-y-auto overflow-x-visible py-3 px-2.5 space-y-1">
          {PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center rounded-xl transition-colors font-semibold text-[13.5px] ${
                    collapsed
                      ? 'w-11 h-11 mx-auto justify-center'
                      : 'gap-3 px-3 py-2.5 w-full'
                  } ${
                    isActive
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'text-[var(--ink-2)] hover:bg-[var(--card-2)] hover:text-[var(--ink)]'
                  }`
                }
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {!collapsed && (
                  <span className="bv-nav-label whitespace-nowrap truncate">{item.label}</span>
                )}
              </NavLink>
            );
          })}

          {/* Submenu Group: Automação & WhatsApp IA */}
          <div className="pt-2 relative">
            {collapsed ? (
              <div className="relative flex justify-center">
                <button
                  type="button"
                  onClick={() => setCollapsedFlyoutOpen((v) => !v)}
                  aria-label="Automação WhatsApp"
                  aria-expanded={collapsedFlyoutOpen}
                  title="Automação WhatsApp"
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    isAutomationActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'text-[var(--ink-2)] hover:bg-[var(--card-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Workflow className="w-[18px] h-[18px] shrink-0" />
                </button>

                {collapsedFlyoutOpen && (
                  <div className="absolute left-[calc(100%+14px)] top-0 z-50 w-56 bv-panel rounded-2xl p-2 space-y-1">
                    <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider uppercase text-[var(--ink-3)]">
                      Automação WhatsApp
                    </div>
                    {AUTOMATION_ITEMS.map((sub) => {
                      const SubIcon = sub.icon;
                      return (
                        <NavLink
                          key={sub.to}
                          to={sub.to}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] font-semibold transition-colors ${
                              isActive
                                ? 'bg-[var(--accent)] text-white'
                                : 'text-[var(--ink-2)] hover:bg-[var(--card-2)] hover:text-[var(--ink)]'
                            }`
                          }
                        >
                          <SubIcon className="w-4 h-4 shrink-0" />
                          <span className="whitespace-nowrap truncate">{sub.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => setAutomationOpen((prev) => !prev)}
                  aria-expanded={automationOpen}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                    isAutomationActive
                      ? 'text-[var(--accent-text)] bg-[var(--accent-soft)]'
                      : 'text-[var(--ink-3)] hover:text-[var(--ink)] hover:bg-[var(--card-2)]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Workflow className="w-[18px] h-[18px] shrink-0" />
                    <span className="bv-nav-label whitespace-nowrap truncate">
                      WhatsApp & IA
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                      automationOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {automationOpen && (
                  <div className="mt-1 ml-[22px] pl-3 border-l border-[var(--line-2)] space-y-1">
                    {AUTOMATION_ITEMS.map((sub) => {
                      const SubIcon = sub.icon;
                      return (
                        <NavLink
                          key={sub.to}
                          to={sub.to}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] font-semibold transition-colors ${
                              isActive
                                ? 'bg-[var(--accent)] text-white shadow-sm'
                                : 'text-[var(--ink-2)] hover:bg-[var(--card-2)] hover:text-[var(--ink)]'
                            }`
                          }
                        >
                          <SubIcon className="w-4 h-4 shrink-0" />
                          <span className="bv-nav-label whitespace-nowrap truncate">
                            {sub.label}
                          </span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Settings */}
          <div className="pt-2 space-y-1">
            <NavLink
              to="/app/configuracoes"
              title={collapsed ? 'Configurações' : undefined}
              className={({ isActive }) =>
                `flex items-center rounded-xl transition-colors font-semibold text-[13.5px] ${
                  collapsed
                    ? 'w-11 h-11 mx-auto justify-center'
                    : 'gap-3 px-3 py-2.5 w-full'
                } ${
                  isActive
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--ink-2)] hover:bg-[var(--card-2)] hover:text-[var(--ink)]'
                }`
              }
            >
              <Settings className="w-[18px] h-[18px] shrink-0" />
              {!collapsed && (
                <span className="bv-nav-label whitespace-nowrap truncate">Configurações</span>
              )}
            </NavLink>

            {(isSuperAdmin || isDemo) && (
              <NavLink
                to="/admin"
                title={collapsed ? 'Super Admin SaaS' : undefined}
                className={({ isActive }) =>
                  `flex items-center rounded-xl transition-colors font-semibold text-[13.5px] ${
                    collapsed
                      ? 'w-11 h-11 mx-auto justify-center'
                      : 'gap-3 px-3 py-2.5 w-full'
                  } ${
                    isActive
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'text-[var(--ink-2)] hover:bg-[var(--card-2)] hover:text-[var(--ink)]'
                  }`
                }
              >
                <ShieldCheck className="w-[18px] h-[18px] shrink-0" />
                {!collapsed && (
                  <span className="bv-nav-label whitespace-nowrap truncate">Super Admin</span>
                )}
              </NavLink>
            )}
          </div>
        </nav>

        {/* Sidebar Footer Utilities */}
        <div className="shrink-0 border-t border-[var(--line)] p-2.5 space-y-1.5">
          <Link
            to={publicStoreUrl}
            title={collapsed ? 'Página Pública de Pedidos' : undefined}
            className={`flex items-center rounded-xl text-[13px] font-semibold text-[var(--ink-2)] hover:bg-[var(--card-2)] hover:text-[var(--ink)] transition-colors ${
              collapsed ? 'w-11 h-11 mx-auto justify-center' : 'gap-3 px-3 py-2 w-full'
            }`}
          >
            <Store className="w-[17px] h-[17px] shrink-0 text-[var(--accent)]" />
            {!collapsed && (
              <span className="bv-nav-label whitespace-nowrap truncate">Loja Pública</span>
            )}
          </Link>

          <a
            href={`/guia.html?nicho=${nicheId}`}
            target="_blank"
            rel="noopener noreferrer"
            title={collapsed ? 'Guia de Uso Interativo' : undefined}
            className={`flex items-center rounded-xl text-[13px] font-semibold text-[var(--ink-2)] hover:bg-[var(--card-2)] hover:text-[var(--ink)] transition-colors ${
              collapsed ? 'w-11 h-11 mx-auto justify-center' : 'gap-3 px-3 py-2 w-full'
            }`}
          >
            <BookOpen className="w-[17px] h-[17px] shrink-0" />
            {!collapsed && (
              <span className="bv-nav-label whitespace-nowrap truncate">Guia de Uso</span>
            )}
          </a>

          <div
            className={`pt-1.5 border-t border-[var(--line)] flex ${
              collapsed ? 'flex-col items-center gap-1.5' : 'items-center justify-between gap-2 px-1'
            }`}
          >
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
              title={theme === 'dark' ? 'Tema Claro' : 'Tema Escuro'}
              className={`flex items-center justify-center rounded-xl text-[13px] font-semibold text-[var(--ink-2)] hover:bg-[var(--card-2)] hover:text-[var(--ink)] transition-colors cursor-pointer ${
                collapsed ? 'w-11 h-9' : 'gap-2 px-2.5 py-2 flex-1'
              }`}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 shrink-0" />
              ) : (
                <Moon className="w-4 h-4 shrink-0" />
              )}
              {!collapsed && (
                <span className="bv-nav-label whitespace-nowrap">
                  {theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sair da conta"
              title="Sair"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--ink-3)] hover:text-[var(--bad)] hover:bg-[var(--bad-soft)] transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* =====================================================================
          MAIN VIEWPORT AREA (auto-adjusts seamlessly to sidebar width)
         ===================================================================== */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          collapsed ? 'md:pl-[100px]' : 'md:pl-[272px]'
        }`}
      >
        {/* Top Context Header (Desktop + Mobile compact bar) */}
        <header className="sticky top-0 z-20 bg-[var(--bg)]/90 backdrop-blur-md border-b border-[var(--line)] px-4 md:px-7 h-14 md:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/app"
              className="md:hidden shrink-0"
              aria-label={BRAND_NAME}
            >
              <BrandLogo size="sm" collapsed />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[var(--ink-3)] truncate">
                <span className="font-semibold text-[var(--ink-2)] truncate">
                  {activeStoreDisplayName}
                </span>
                {isDemo && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[var(--accent-text)] font-semibold whitespace-nowrap">
                      Demonstração
                    </span>
                  </>
                )}
              </div>
              <h1 className="text-[16px] md:text-[18px] font-bold tracking-tight text-[var(--ink)] leading-tight truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {availableNiches.length > 1 && (
              <label className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs">
                <span className="text-[var(--ink-3)] font-medium">Nicho:</span>
                <select
                  aria-label="Selecionar nicho do sistema"
                  value={nicheId}
                  onChange={(e) => handleNicheSwitch(e.target.value as NicheId)}
                  className="bg-transparent font-semibold text-[var(--ink)] focus:outline-none cursor-pointer"
                >
                  {availableNiches.map((n) => (
                    <option key={n.id} value={n.id} className="bg-[var(--card)] text-[var(--ink)]">
                      {n.shortName}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
              className="md:hidden w-9 h-9 rounded-xl bg-[var(--card)] border border-[var(--line)] flex items-center justify-center text-[var(--ink-2)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to={publicStoreUrl}
              className="bv-btn-secondary text-xs md:text-sm py-2 px-3"
            >
              <Store className="w-4 h-4 text-[var(--accent)]" />
              <span className="hidden sm:inline">Abrir Loja</span>
            </Link>
          </div>
        </header>

        {/* Main Content Container */}
        <main
          ref={mainRef}
          className="flex-1 w-full max-w-[1520px] mx-auto px-4 md:px-7 py-5 md:py-7 pb-24 md:pb-8 min-w-0"
        >
          {!isDemo && workspace?.subscription_status === 'suspended' && (
            <div className="mb-5 p-4 rounded-2xl bg-[var(--bad-soft)] border border-[var(--bad)]/30 text-[var(--bad)] text-sm font-semibold">
              Assinatura suspensa. Entre em contato com o suporte do RCS Prime Food para reativar sua loja.
            </div>
          )}
          {children}
        </main>
      </div>

      {/* =====================================================================
          MOBILE BOTTOM NAVBAR (< 768px · Compact Floating Tabbar)
         ===================================================================== */}
      <nav
        aria-label="Navegação mobile"
        data-testid="mobile-navbar"
        className="md:hidden fixed left-2.5 right-2.5 bottom-2.5 z-40 h-[62px] rounded-[20px] bv-panel grid grid-cols-5 items-center px-1.5"
      >
        {[
          { to: '/app', label: 'Visão', icon: LayoutDashboard, end: true },
          { to: '/app/pedidos', label: 'Pedidos', icon: ClipboardList },
          { to: '/app/disparos', label: 'Disparos', icon: Send },
          { to: '/app/workflow', label: 'Fluxo IA', icon: Workflow },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 h-12 rounded-2xl text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">{item.label}</span>
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Abrir mais opções"
          className={`flex flex-col items-center justify-center gap-0.5 h-12 rounded-2xl text-[11px] font-semibold transition-colors cursor-pointer ${
            !isPrimaryMobileRoute || mobileMenuOpen
              ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
              : 'text-[var(--ink-3)]'
          }`}
        >
          <Menu className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">Mais</span>
        </button>
      </nav>

      {/* Mobile Bottom Sheet Menu Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            ref={sheetRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full bv-panel rounded-t-[24px] p-5 pb-7 max-h-[85dvh] overflow-y-auto space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-[var(--ink-3)] font-medium">{userEmail}</p>
                <h2 className="text-lg font-bold text-[var(--ink)]">
                  {workspace?.name || 'BrasaViva'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="w-9 h-9 rounded-xl bg-[var(--card-2)] flex items-center justify-center text-[var(--ink-2)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { to: '/app/cozinha', label: 'Cozinha (KDS)', icon: ChefHat },
                { to: '/app/cardapio', label: 'Cardápio', icon: Flame },
                { to: '/app/clientes', label: 'Clientes CRM', icon: Users },
                { to: '/app/agente-ia', label: 'Agente IA & Base', icon: Bot },
                { to: '/app/configuracoes', label: 'Configurações', icon: Settings },
                { to: publicStoreUrl, label: 'Loja Pública', icon: Store },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--card-2)] text-[var(--ink)] font-semibold text-sm hover:bg-[var(--well)]"
                  >
                    <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}

              <a
                href="/guia.html"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--card-2)] text-[var(--ink)] font-semibold text-sm hover:bg-[var(--well)]"
              >
                <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span className="truncate">Guia de Uso</span>
              </a>
            </div>

            <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={toggleTheme}
                className="bv-btn-secondary flex-1"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{theme === 'dark' ? 'Tema Claro' : 'Tema Escuro'}</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="bv-btn-secondary text-[var(--bad)] border-[var(--bad-soft)]"
              >
                <LogOut className="w-4 h-4" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
