import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeMediaUrl, validateSafeExternalUrl } from '../../supabase/functions/_shared/ssrf.ts';

test('validateSafeExternalUrl accepts valid public HTTPS Evolution API domains including fc/fd prefixes', () => {
  const r1 = validateSafeExternalUrl('https://api.evolution-brasa.com.br/');
  assert.equal(r1.valid, true);
  assert.equal(r1.normalized, 'https://api.evolution-brasa.com.br');

  // Regression test: public domains starting with "fc" or "fd" must NOT be falsely blocked as IPv6 ULA
  const r2 = validateSafeExternalUrl('https://fc-evolution.minhaloja.com.br/v2/');
  assert.equal(r2.valid, true);
  assert.equal(r2.normalized, 'https://fc-evolution.minhaloja.com.br/v2');

  const r3 = validateSafeExternalUrl('https://fdapi.meuchurrasco.com');
  assert.equal(r3.valid, true);
  assert.equal(r3.normalized, 'https://fdapi.meuchurrasco.com');
});

test('validateSafeExternalUrl blocks loopback, RFC1918, cloud metadata, IPv6 private, and non-HTTP schemes', () => {
  const blocked = [
    'http://localhost:8080',
    'http://127.0.0.1:8080',
    'http://169.254.169.254/latest/meta-data/',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://10.0.0.5',
    'http://172.16.0.10',
    'http://192.168.1.1',
    'http://[::1]:8080',
    'http://[::ffff:127.0.0.1]:8080',
    'http://[fc00::1]/api',
    'http://[fd12:3456::1]/api',
    'http://[fe80::1]/api',
    'https://user:pass@api.example.com',
    'file:///etc/passwd',
    'javascript:alert(1)',
  ];

  for (const url of blocked) {
    const res = validateSafeExternalUrl(url);
    assert.equal(res.valid, false, `Expected ${url} to be blocked`);
  }
});

test('sanitizeMediaUrl allows https/http and safe local assets while blocking javascript: and data:', () => {
  assert.equal(
    sanitizeMediaUrl('https://rlzacbsszbxxeippceaw.supabase.co/storage/v1/object/public/bv-media/pic.jpg'),
    'https://rlzacbsszbxxeippceaw.supabase.co/storage/v1/object/public/bv-media/pic.jpg',
  );
  assert.equal(
    sanitizeMediaUrl('/src/assets/images/espetinho_picanha_premium_1795573284765.jpg'),
    '/src/assets/images/espetinho_picanha_premium_1795573284765.jpg',
  );
  assert.equal(sanitizeMediaUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeMediaUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeMediaUrl('vbscript:msgbox(1)'), '');
});
