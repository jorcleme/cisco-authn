const SECRET_KEYS = ['CISCO_CLIENT_SECRET', 'AUTH_SECRET', 'CLIENT_SECRET'];
const REDACTED = '***REDACTED***';

/**
 * Redacts a single string value if it matches known secret patterns.
 * Returns the redacted string, or the original if not sensitive.
 *
 * A value is considered sensitive if:
 * - It is longer than 20 characters and looks like a token/secret (base64-ish)
 * - It matches a known secret key pattern
 */
export function redact(value: string, key?: string): string {
  if (key && SECRET_KEYS.some((sk) => key.toUpperCase().includes(sk))) {
    return REDACTED;
  }
  // Heuristic: long strings that look like tokens (base64 or hex)
  if (value.length > 20 && /^[A-Za-z0-9+/=_-]+$/.test(value)) {
    return REDACTED;
  }
  return value;
}

/**
 * Deep-redacts an object. Returns a new object with all sensitive values masked.
 * Safe to pass to JSON.stringify for logging.
 */
export function redactObj(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      result[key] = redact(value, key);
    } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      result[key] = redactObj(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }
  return result;
}

export function maskClientId(clientId: string): string {
  if (clientId.length <= 6) return `${clientId.slice(0, 2)}***`;
  return `${clientId.slice(0, 3)}***${clientId.slice(-2)}`;
}


