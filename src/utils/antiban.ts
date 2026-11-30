import type { AntiBanSettings } from '../types';

export const DEFAULT_ANTIBAN_SETTINGS: AntiBanSettings = {
  antiban_enabled: true,
  delay_min_sec: 8,
  delay_max_sec: 18,
  batch_size: 10,
  batch_pause_sec: 45,
  hourly_limit: 35,
  daily_limit: 120,
  quiet_hours_enabled: true,
  quiet_start_hour: 22,
  quiet_end_hour: 8,
  simulate_typing: true,
  spintax_enabled: true,
  dedup_window_hours: 24,
};

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function clampAntiBanSettings(partial?: Partial<AntiBanSettings> | null): AntiBanSettings {
  const src = partial ?? {};
  const delay_min_sec = clampInt(src.delay_min_sec, DEFAULT_ANTIBAN_SETTINGS.delay_min_sec, 2, 60);
  const delay_max_sec = clampInt(
    src.delay_max_sec,
    DEFAULT_ANTIBAN_SETTINGS.delay_max_sec,
    delay_min_sec,
    120,
  );
  const batch_size = clampInt(src.batch_size, DEFAULT_ANTIBAN_SETTINGS.batch_size, 3, 50);
  const batch_pause_sec = clampInt(
    src.batch_pause_sec,
    DEFAULT_ANTIBAN_SETTINGS.batch_pause_sec,
    10,
    300,
  );
  const hourly_limit = clampInt(src.hourly_limit, DEFAULT_ANTIBAN_SETTINGS.hourly_limit, 5, 200);
  const daily_limit = clampInt(
    src.daily_limit,
    DEFAULT_ANTIBAN_SETTINGS.daily_limit,
    hourly_limit,
    1000,
  );
  const quiet_start_hour = clampInt(
    src.quiet_start_hour,
    DEFAULT_ANTIBAN_SETTINGS.quiet_start_hour,
    0,
    23,
  );
  const quiet_end_hour = clampInt(
    src.quiet_end_hour,
    DEFAULT_ANTIBAN_SETTINGS.quiet_end_hour,
    0,
    23,
  );
  const dedup_window_hours = clampInt(
    src.dedup_window_hours,
    DEFAULT_ANTIBAN_SETTINGS.dedup_window_hours,
    0,
    168,
  );

  return {
    antiban_enabled:
      typeof src.antiban_enabled === 'boolean'
        ? src.antiban_enabled
        : DEFAULT_ANTIBAN_SETTINGS.antiban_enabled,
    delay_min_sec,
    delay_max_sec,
    batch_size,
    batch_pause_sec,
    hourly_limit,
    daily_limit,
    quiet_hours_enabled:
      typeof src.quiet_hours_enabled === 'boolean'
        ? src.quiet_hours_enabled
        : DEFAULT_ANTIBAN_SETTINGS.quiet_hours_enabled,
    quiet_start_hour,
    quiet_end_hour,
    simulate_typing:
      typeof src.simulate_typing === 'boolean'
        ? src.simulate_typing
        : DEFAULT_ANTIBAN_SETTINGS.simulate_typing,
    spintax_enabled:
      typeof src.spintax_enabled === 'boolean'
        ? src.spintax_enabled
        : DEFAULT_ANTIBAN_SETTINGS.spintax_enabled,
    dedup_window_hours,
  };
}

export function computeRandomDelayMs(
  minSec: number,
  maxSec: number,
  rng: () => number = Math.random,
): number {
  const safeMin = Math.max(1, minSec);
  const safeMax = Math.max(safeMin, maxSec);
  return Math.round((safeMin + rng() * (safeMax - safeMin)) * 1000);
}

export function computeTypingDelayMs(text: string): number {
  return Math.min(4500, Math.max(1200, Math.round(1000 + text.trim().length * 28)));
}

export function resolveSpintax(template: string, rng: () => number = Math.random): string {
  let result = template;
  const rx = /\{([^{}]+)\}/g;
  let guard = 0;
  while (rx.test(result) && guard < 8) {
    guard += 1;
    rx.lastIndex = 0;
    result = result.replace(rx, (full, inner: string) => {
      if (!inner.includes('|')) return full;
      const options = inner
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!options.length) return '';
      const idx = Math.min(options.length - 1, Math.floor(rng() * options.length));
      return options[idx];
    });
  }
  return result;
}

export function isWithinQuietHours(
  currentHour: number,
  startHour: number,
  endHour: number,
): boolean {
  if (startHour === endHour) return false;
  return startHour > endHour
    ? currentHour >= startHour || currentHour < endHour
    : currentHour >= startHour && currentHour < endHour;
}

export function getBrasiliaHour(now: Date = new Date()): number {
  const utcHour = now.getUTCHours();
  return (utcHour - 3 + 24) % 24;
}

export interface AntiBanGuardInput {
  settings: AntiBanSettings;
  sentLastHour: number;
  sentToday: number;
  currentHourBrt: number;
  isBulk: boolean;
  wasRecentlySentToPhone: boolean;
}

export interface AntiBanGuardResult {
  allowed: boolean;
  reason?: string;
}

export function evaluateAntiBanGuard(input: AntiBanGuardInput): AntiBanGuardResult {
  const { settings } = input;
  if (!settings.antiban_enabled) {
    return { allowed: true };
  }

  if (input.sentLastHour >= settings.hourly_limit) {
    return {
      allowed: false,
      reason: `Limite por hora atingido (${input.sentLastHour}/${settings.hourly_limit}).`,
    };
  }

  if (input.sentToday >= settings.daily_limit) {
    return {
      allowed: false,
      reason: `Limite diário (24h) atingido (${input.sentToday}/${settings.daily_limit}).`,
    };
  }

  if (
    input.isBulk &&
    settings.quiet_hours_enabled &&
    isWithinQuietHours(input.currentHourBrt, settings.quiet_start_hour, settings.quiet_end_hour)
  ) {
    return {
      allowed: false,
      reason: `Horário de descanso ativo (${settings.quiet_start_hour}h às ${settings.quiet_end_hour}h BRT).`,
    };
  }

  if (input.isBulk && settings.dedup_window_hours > 0 && input.wasRecentlySentToPhone) {
    return {
      allowed: false,
      reason: `Contato já recebeu mensagem nas últimas ${settings.dedup_window_hours}h.`,
    };
  }

  return { allowed: true };
}

export function estimateCampaignDurationSec(
  recipientCount: number,
  cfg: AntiBanSettings,
): number {
  if (recipientCount <= 1 || !cfg.antiban_enabled) return 0;
  const avgDelay = (cfg.delay_min_sec + cfg.delay_max_sec) / 2;
  const transitions = recipientCount - 1;
  const batchPauses = cfg.batch_size > 0 ? Math.floor(transitions / cfg.batch_size) : 0;
  return Math.round(transitions * avgDelay + batchPauses * cfg.batch_pause_sec);
}

export function formatDurationHuman(totalSec: number): string {
  if (totalSec <= 0) return 'Imediato';
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}
