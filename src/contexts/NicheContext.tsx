import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  BRAND_NAME,
  NICHE_LIST,
  NICHE_STORAGE_KEY,
  getNicheConfig,
  resolveInitialNicheId,
  type NicheConfig,
  type NicheId,
} from '../config/niches';
import { syncDemoStateWithNiche } from '../services/api';

interface NicheContextValue {
  nicheId: NicheId;
  niche: NicheConfig;
  allNiches: NicheConfig[];
  setNicheId: (id: NicheId) => void;
}

const NicheContext = createContext<NicheContextValue | null>(null);

export function NicheProvider({ children }: { children: React.ReactNode }) {
  const [nicheId, setNicheIdState] = useState<NicheId>(() => resolveInitialNicheId());

  const niche = useMemo(() => getNicheConfig(nicheId), [nicheId]);

  const setNicheId = useCallback((id: NicheId) => {
    setNicheIdState(id);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(NICHE_STORAGE_KEY, id);
      } catch {
        // ignore storage errors
      }
    }
    syncDemoStateWithNiche(id);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--accent', niche.accent);
    root.style.setProperty('--accent-hover', niche.accentHover);
    root.style.setProperty('--accent-text', niche.accentText);
    root.style.setProperty('--accent-soft', niche.accentSoft);
    root.style.setProperty('--scroll-thumb-hover', niche.accent);
    document.title = `${BRAND_NAME} · ${niche.shortName} | CRM & WhatsApp IA`;
  }, [niche]);

  const value = useMemo<NicheContextValue>(
    () => ({
      nicheId,
      niche,
      allNiches: NICHE_LIST,
      setNicheId,
    }),
    [nicheId, niche, setNicheId],
  );

  return <NicheContext.Provider value={value}>{children}</NicheContext.Provider>;
}

export function useNiche() {
  const ctx = useContext(NicheContext);
  if (!ctx) {
    throw new Error('useNiche deve ser usado dentro de NicheProvider.');
  }
  return ctx;
}
