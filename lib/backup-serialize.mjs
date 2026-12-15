const BYTEA_MARKER = '__sv_bytea';

export function serializeValue(value) {
  if (value == null) return null;
  if (Buffer.isBuffer(value)) {
    return { [BYTEA_MARKER]: value.toString('base64') };
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  return value;
}

export function serializeRow(row) {
  const out = {};
  for (const [key, value] of Object.entries(row || {})) {
    out[key] = serializeValue(value);
  }
  return out;
}

export function deserializeValue(value) {
  if (value == null) return null;
  if (
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.prototype.hasOwnProperty.call(value, BYTEA_MARKER) &&
    Object.keys(value).length === 1
  ) {
    return Buffer.from(String(value[BYTEA_MARKER] ?? ''), 'base64');
  }
  return value;
}

export function deserializeRow(row) {
  const out = {};
  for (const [key, value] of Object.entries(row || {})) {
    out[key] = deserializeValue(value);
  }
  return out;
}
