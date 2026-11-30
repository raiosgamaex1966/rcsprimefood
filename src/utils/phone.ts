const VALID_BR_DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19,
  21, 22, 24, 27, 28,
  31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49,
  51, 53, 54, 55,
  61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79,
  81, 82, 83, 84, 85, 86, 87, 88, 89,
  91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

export interface PhoneSanitizeResult {
  valid: boolean;
  sanitized: string | null;
  error?: string;
}

export function sanitizePhoneNumber(input: string | null | undefined): PhoneSanitizeResult {
  if (!input || typeof input !== 'string') {
    return { valid: false, sanitized: null, error: 'Número de telefone não informado.' };
  }

  const digits = input.replace(/\D/g, '');
  if (!digits) {
    return {
      valid: false,
      sanitized: null,
      error: 'Número inválido: informe dígitos no padrão brasileiro.',
    };
  }

  let normalized = digits;
  if (normalized.length === 10 || normalized.length === 11) {
    normalized = `55${normalized}`;
  }

  if (normalized.length !== 12 && normalized.length !== 13) {
    return {
      valid: false,
      sanitized: null,
      error: 'Formato inválido. Use DDD + número (10 ou 11 dígitos) ou +55 + DDD + número.',
    };
  }

  if (!normalized.startsWith('55')) {
    return {
      valid: false,
      sanitized: null,
      error: 'Apenas números brasileiros (DDI +55) são aceitos.',
    };
  }

  const dddStr = normalized.slice(2, 4);
  const ddd = Number(dddStr);
  if (!VALID_BR_DDDS.has(ddd)) {
    return {
      valid: false,
      sanitized: null,
      error: `DDD ${dddStr} inválido no padrão brasileiro.`,
    };
  }

  const subscriber = normalized.slice(4);
  if (subscriber.length === 9 && !subscriber.startsWith('9')) {
    return {
      valid: false,
      sanitized: null,
      error: 'Celulares de 9 dígitos devem iniciar com o dígito 9.',
    };
  }

  if (/^(\d)\1+$/.test(subscriber)) {
    return {
      valid: false,
      sanitized: null,
      error: 'Número inválido (sequência repetida).',
    };
  }

  return { valid: true, sanitized: normalized };
}

export function formatPhoneBR(sanitized: string | null | undefined): string {
  const digits = String(sanitized ?? '').replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('55')) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 12 && digits.startsWith('55')) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 8)}-${digits.slice(8)}`;
  }
  return sanitized ?? '';
}

export interface ParsedBulkRecipient {
  raw: string;
  valid: boolean;
  sanitized: string | null;
  error?: string;
}

export function parseBulkPhones(rawText: string): ParsedBulkRecipient[] {
  const parts = rawText
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const out: ParsedBulkRecipient[] = [];

  for (const raw of parts) {
    const res = sanitizePhoneNumber(raw);
    if (res.valid && res.sanitized) {
      if (seen.has(res.sanitized)) continue;
      seen.add(res.sanitized);
    }
    out.push({
      raw,
      valid: res.valid,
      sanitized: res.sanitized,
      error: res.error,
    });
  }

  return out;
}
