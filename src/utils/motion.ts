export const MOTION_EASE = {
  archOut: 'expo.out',
  uiOut: 'power3.out',
  splitOut: 'power4.out',
  flipInOut: 'power3.inOut',
  drawInOut: 'power2.inOut',
  fastIn: 'power2.in',
  panelIn: 'power3.in',
  springModal: 'back.out(1.5)',
  springSnap: 'back.out(1.7)',
  springToast: 'back.out(1.8)',
  springPop: 'back.out(2.4)',
} as const;

export const MOTION_DURATION = {
  micro: 0.16,
  routeExit: 0.18,
  modalClose: 0.22,
  scrimIn: 0.28,
  drawerClose: 0.3,
  errorShake: 0.4,
  flip: 0.45,
  rowEnter: 0.48,
  drawerOpen: 0.52,
  routeEnter: 0.58,
  cardEnter: 0.65,
  counter: 1.0,
} as const;

export const MOTION_STAGGER = {
  row: 0.035,
  card: 0.055,
  spineStep: 0.075,
} as const;

export function isReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function q(seconds: number): number {
  return isReducedMotion() ? 0 : seconds;
}
