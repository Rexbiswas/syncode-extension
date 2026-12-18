const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'tokenhash',
  'authorization',
  'cookie',
  'secret',
  'codehash',
]);

export function redactSensitive(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(redactSensitive);
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSensitive(val);
      }
    }
    return out;
  }
  return value;
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    const payload = meta ? ` ${JSON.stringify(redactSensitive(meta))}` : '';
    console.log(`[${new Date().toISOString()}] [INFO] ${message}${payload}`);
  },
  warn(message: string, meta?: Record<string, unknown>): void {
    const payload = meta ? ` ${JSON.stringify(redactSensitive(meta))}` : '';
    console.warn(`[${new Date().toISOString()}] [WARN] ${message}${payload}`);
  },
  error(message: string, meta?: Record<string, unknown>): void {
    const payload = meta ? ` ${JSON.stringify(redactSensitive(meta))}` : '';
    console.error(`[${new Date().toISOString()}] [ERROR] ${message}${payload}`);
  },
};
