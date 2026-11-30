import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ANTIBAN_SETTINGS,
  clampAntiBanSettings,
  computeRandomDelayMs,
  computeTypingDelayMs,
  resolveSpintax,
  isWithinQuietHours,
  evaluateAntiBanGuard,
  estimateCampaignDurationSec,
} from './antiban';

test('resolveSpintax chooses variation while preserving {{nome}} variable', () => {
  const tpl = '{Olá|Oi|Fala} {{nome}}, {espetinho|churrasquinho} saindo da brasa!';
  const first = resolveSpintax(tpl, () => 0);
  const last = resolveSpintax(tpl, () => 0.99);
  assert.equal(first, 'Olá {{nome}}, espetinho saindo da brasa!');
  assert.equal(last, 'Fala {{nome}}, churrasquinho saindo da brasa!');
});

test('computeRandomDelayMs strictly respects [minSec, maxSec]', () => {
  assert.equal(computeRandomDelayMs(8, 18, () => 0), 8000);
  assert.equal(computeRandomDelayMs(8, 18, () => 1), 18000);
  assert.equal(computeRandomDelayMs(8, 18, () => 0.5), 13000);
});

test('computeTypingDelayMs stays within 1200ms and 4500ms', () => {
  assert.equal(computeTypingDelayMs('Oi'), 1200);
  assert.equal(computeTypingDelayMs('A'.repeat(300)), 4500);
  const mid = computeTypingDelayMs('Seu pedido de picanha está saindo da brasa!');
  assert.ok(mid >= 1200 && mid <= 4500);
});

test('isWithinQuietHours handles overnight (22->8) and daytime (1->6) ranges', () => {
  assert.equal(isWithinQuietHours(23, 22, 8), true);
  assert.equal(isWithinQuietHours(3, 22, 8), true);
  assert.equal(isWithinQuietHours(14, 22, 8), false);
  assert.equal(isWithinQuietHours(4, 1, 6), true);
  assert.equal(isWithinQuietHours(8, 1, 6), false);
});

test('evaluateAntiBanGuard enforces hourly, daily, quiet hours, and dedup rules', () => {
  const base = {
    settings: DEFAULT_ANTIBAN_SETTINGS,
    sentLastHour: 5,
    sentToday: 20,
    currentHourBrt: 19,
    isBulk: true,
    wasRecentlySentToPhone: false,
  };

  assert.equal(evaluateAntiBanGuard(base).allowed, true);
  assert.equal(evaluateAntiBanGuard({ ...base, sentLastHour: 35 }).allowed, false);
  assert.equal(evaluateAntiBanGuard({ ...base, sentToday: 120 }).allowed, false);
  assert.equal(evaluateAntiBanGuard({ ...base, currentHourBrt: 23 }).allowed, false);
  assert.equal(evaluateAntiBanGuard({ ...base, currentHourBrt: 23, isBulk: false }).allowed, true);
  assert.equal(evaluateAntiBanGuard({ ...base, wasRecentlySentToPhone: true }).allowed, false);
  assert.equal(
    evaluateAntiBanGuard({ ...base, wasRecentlySentToPhone: true, isBulk: false }).allowed,
    true,
  );
  assert.equal(
    evaluateAntiBanGuard({
      ...base,
      sentLastHour: 999,
      settings: { ...DEFAULT_ANTIBAN_SETTINGS, antiban_enabled: false },
    }).allowed,
    true,
  );
});

test('clampAntiBanSettings enforces min <= max and hourly <= daily', () => {
  const clamped = clampAntiBanSettings({
    delay_min_sec: 25,
    delay_max_sec: 10,
    hourly_limit: 90,
    daily_limit: 40,
  });
  assert.equal(clamped.delay_min_sec, 25);
  assert.equal(clamped.delay_max_sec, 25);
  assert.equal(clamped.hourly_limit, 90);
  assert.equal(clamped.daily_limit, 90);
});

test('estimateCampaignDurationSec includes average delays and batch pauses', () => {
  // 20 recipients => 19 transitions * 13s avg = 247s + 1 batch pause (floor(19/10)=1 * 45s) = 292s
  const sec = estimateCampaignDurationSec(20, DEFAULT_ANTIBAN_SETTINGS);
  assert.equal(sec, 292);
});
