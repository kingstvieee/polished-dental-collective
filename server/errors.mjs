export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function requireThat(condition, status, message) {
  if (!condition) throw new HttpError(status, message);
}

export function field(value, limit = 250) {
  requireThat(typeof value === 'string' && value.trim() && value.length <= limit, 400, 'Invalid or missing field');
  return value.trim();
}

export function uuid(value) {
  requireThat(typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value), 400, 'Invalid identifier');
  return value;
}
