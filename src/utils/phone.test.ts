import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizePhoneNumber, formatPhoneBR, parseBulkPhones } from './phone';

test('sanitizes formatted 11-digit mobile with parentheses and dash', () => {
  const res = sanitizePhoneNumber('(11) 99999-1234');
  assert.equal(res.valid, true);
  assert.equal(res.sanitized, '5511999991234');
});

test('sanitizes raw 11-digit mobile adding +55', () => {
  const res = sanitizePhoneNumber('11999991234');
  assert.equal(res.valid, true);
  assert.equal(res.sanitized, '5511999991234');
});

test('sanitizes raw 10-digit landline adding +55', () => {
  const res = sanitizePhoneNumber('1133334444');
  assert.equal(res.valid, true);
  assert.equal(res.sanitized, '551133334444');
});

test('sanitizes number already prefixed with +55', () => {
  const res = sanitizePhoneNumber('+5511999991234');
  assert.equal(res.valid, true);
  assert.equal(res.sanitized, '5511999991234');
});

test('sanitizes number with dots and spaces', () => {
  const res = sanitizePhoneNumber('+55 (21) 9.8877-6655');
  assert.equal(res.valid, true);
  assert.equal(res.sanitized, '5521988776655');
});

test('rejects invalid Brazilian DDD (00)', () => {
  const res = sanitizePhoneNumber('00999991234');
  assert.equal(res.valid, false);
  assert.equal(res.sanitized, null);
});

test('rejects 9-digit mobile not starting with 9', () => {
  const res = sanitizePhoneNumber('11899991234');
  assert.equal(res.valid, false);
  assert.equal(res.sanitized, null);
});

test('rejects repeated digit sequence', () => {
  const res = sanitizePhoneNumber('11999999999');
  assert.equal(res.valid, false);
  assert.equal(res.sanitized, null);
});

test('rejects short number and non-Brazilian DDI', () => {
  assert.equal(sanitizePhoneNumber('1199999').valid, false);
  assert.equal(sanitizePhoneNumber('14155552671').valid, false);
});

test('formats sanitized mobile and landline cleanly', () => {
  assert.equal(formatPhoneBR('5511999991234'), '+55 (11) 99999-1234');
  assert.equal(formatPhoneBR('551133334444'), '+55 (11) 3333-4444');
});

test('parses and deduplicates bulk phone input', () => {
  const list = parseBulkPhones('(11) 99999-1234\n11999991234\n0012345678\n21988776655');
  assert.equal(list.length, 3);
  assert.equal(list.filter((r) => r.valid).length, 2);
  assert.equal(list.filter((r) => !r.valid).length, 1);
});
