import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Workspace } from '../types';
import { supabaseAuth } from '../services/supabaseClient';
import { createApiClient, resetDemoState } from '../services/api';
import { useNiche } from './NicheContext';
import { isValidNicheId } from '../config/niches';

interface AuthContextValue {
  loading: boolean;
  isAuthenticated: boolean;
  isDemo: boolean;
  isSuperAdmin: boolean;
  userEmail: string;
  workspace: Workspace | null;
  needsOnboarding: boolean;
  api: ReturnType<typeof createApiClient>;
  signIn: (email: string, password: string) => Promise<void>;
  signUpWithWorkspace: (params: {
    email: string;
    password: string;
    storeName: string;
    whatsapp?: string;
  }) => Promise<{ requiresEmailConfirmation: boolean }>;
  completeWorkspaceSetup: (params: {
    name: string;
    whatsapp_number?: string;
    address?: string;
  }) => Promise<void>;
  enterDemoMode: () => void;
  signOut: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  setWorkspaceLocal: (ws: Workspace) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const DEMO_KEY = 'brasaviva_demo_mode';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { nicheId, setNicheId } = useNiche();
  const [loading, setLoading] = useState(true);
  const [isDemo, setIsDemo] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.sessionStorage.getItem(DEMO_KEY) === '1';
  });
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [hasSession, setHasSession] = useState(false);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  const api = useMemo(() => createApiClient(isDemo), [isDemo]);

  const refreshWorkspace = useCallback(async () => {
    if (isDemo) {
      const demoApi = createApiClient(true);
      const res = await demoApi.getWorkspace();
      setWorkspace(res.workspace);
      setIsSuperAdmin(true);
      setNeedsOnboarding(false);
      return;
    }

    const { data } = await supabaseAuth.auth.getSession();
    const session = data.session;
    if (!session) {
      setHasSession(false);
      setUserEmail('');
      setWorkspace(null);
      setIsSuperAdmin(false);
      setNeedsOnboarding(false);
      return;
    }

    setHasSession(true);
    setUserEmail(session.user.email ?? '');

    try {
      const realApi = createApiClient(false);
      const res = await realApi.getWorkspace();
      setWorkspace(res.workspace);
      setIsSuperAdmin(Boolean(res.is_super_admin));
      if (res.workspace?.active_niche && isValidNicheId(res.workspace.active_niche)) {
        setNicheId(res.workspace.active_niche);
      }
      setNeedsOnboarding(Boolean(res.needs_onboarding || !res.workspace));
    } catch {
      setWorkspace(null);
      setIsSuperAdmin(false);
      setNeedsOnboarding(true);
    }
  }, [isDemo, setNicheId]);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        await refreshWorkspace();
      } finally {
        if (mounted) setLoading(false);
      }
    };
    init();

    const { data: sub } = supabaseAuth.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session) {
        setIsDemo(false);
        window.sessionStorage.removeItem(DEMO_KEY);
        setHasSession(true);
        setUserEmail(session.user.email ?? '');
        refreshWorkspace();
      } else if (!window.sessionStorage.getItem(DEMO_KEY)) {
        setHasSession(false);
        setUserEmail('');
        setWorkspace(null);
        setNeedsOnboarding(false);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [refreshWorkspace]);

  const signIn = async (email: string, password: string) => {
    setIsDemo(false);
    window.sessionStorage.removeItem(DEMO_KEY);
    const { data, error } = await supabaseAuth.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || !data.session) {
      throw new Error('E-mail ou senha incorretos. Confira seus dados e tente novamente.');
    }
    setHasSession(true);
    setUserEmail(data.user?.email ?? email.trim());
    const realApi = createApiClient(false);
    const res = await realApi.getWorkspace();
    setWorkspace(res.workspace);
    setNeedsOnboarding(Boolean(res.needs_onboarding || !res.workspace));
  };

  const signUpWithWorkspace = async (params: {
    email: string;
    password: string;
    storeName: string;
    whatsapp?: string;
  }) => {
    setIsDemo(false);
    window.sessionStorage.removeItem(DEMO_KEY);
    const { data, error } = await supabaseAuth.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: {
        data: { store_name: params.storeName.trim() },
      },
    });
    if (error) {
      throw new Error(
        error.message.includes('already registered')
          ? 'Este e-mail já possui cadastro. Faça login para entrar.'
          : 'Não foi possível criar sua conta agora. Verifique os dados informados.',
      );
    }

    if (!data.session) {
      return { requiresEmailConfirmation: true };
    }

    setHasSession(true);
    setUserEmail(data.user?.email ?? params.email.trim());
    const realApi = createApiClient(false);
    const created = await realApi.createWorkspace({
      name: params.storeName.trim(),
      whatsapp_number: params.whatsapp?.trim() || '',
      active_niche: nicheId,
    });
    setWorkspace(created.workspace);
    setNeedsOnboarding(false);
    return { requiresEmailConfirmation: false };
  };

  const completeWorkspaceSetup = async (params: {
    name: string;
    whatsapp_number?: string;
    address?: string;
  }) => {
    const created = await api.createWorkspace({
      ...params,
      active_niche: nicheId,
    });
    setWorkspace(created.workspace);
    setNeedsOnboarding(false);
  };

  const enterDemoMode = () => {
    resetDemoState();
    window.sessionStorage.setItem(DEMO_KEY, '1');
    setIsDemo(true);
    setHasSession(true);
    setIsSuperAdmin(true);
    setUserEmail('demonstracao@rcsprimefood.com.br');
    const demoApi = createApiClient(true);
    demoApi.getWorkspace().then((res) => {
      setWorkspace(res.workspace);
      setNeedsOnboarding(false);
    });
  };

  const signOut = async () => {
    window.sessionStorage.removeItem(DEMO_KEY);
    setIsDemo(false);
    setHasSession(false);
    setUserEmail('');
    setWorkspace(null);
    setNeedsOnboarding(false);
    await supabaseAuth.auth.signOut().catch(() => {});
  };

  const isAuthenticated = isDemo || hasSession;

  return (
    <AuthContext.Provider
      value={{
        loading,
        isAuthenticated,
        isDemo,
        isSuperAdmin,
        userEmail,
        workspace,
        needsOnboarding,
        api,
        signIn,
        signUpWithWorkspace,
        completeWorkspaceSetup,
        enterDemoMode,
        signOut,
        refreshWorkspace,
        setWorkspaceLocal: setWorkspace,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return ctx;
}
