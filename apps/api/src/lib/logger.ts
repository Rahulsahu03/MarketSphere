const REDACT_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'authorization',
  'apiKey',
  'secret',
  'creditCard',
  'ssn',
]);

export function redactSensitive(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') {
    return obj.replace(/sk-[a-zA-Z0-9]{10,}/g, '[REDACTED_KEY]');
  }
  if (Array.isArray(obj)) {
    return obj.map(redactSensitive);
  }
  if (typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (REDACT_KEYS.has(k) || REDACT_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitive(v);
      }
    }
    return out;
  }
  return obj;
}

export const logger = {
  info(message: string, meta: Record<string, unknown> = {}) {
    if (process.env.NODE_ENV === 'test' && process.env.LOG_IN_TEST !== 'true') return;
    console.log(
      JSON.stringify({
        level: 'info',
        timestamp: new Date().toISOString(),
        message,
        ...(redactSensitive(meta) as Record<string, unknown>),
      })
    );
  },
  warn(message: string, meta: Record<string, unknown> = {}) {
    if (process.env.NODE_ENV === 'test' && process.env.LOG_IN_TEST !== 'true') return;
    console.warn(
      JSON.stringify({
        level: 'warn',
        timestamp: new Date().toISOString(),
        message,
        ...(redactSensitive(meta) as Record<string, unknown>),
      })
    );
  },
  error(message: string, meta: Record<string, unknown> = {}) {
    if (process.env.NODE_ENV === 'test' && process.env.LOG_IN_TEST !== 'true') return;
    console.error(
      JSON.stringify({
        level: 'error',
        timestamp: new Date().toISOString(),
        message,
        ...(redactSensitive(meta) as Record<string, unknown>),
      })
    );
  },
};
