import { hideIbans } from './iban.mjs';

const seen = new WeakSet();
let persistFailure = async () => {};

export function setFailurePersist(persist) {
  persistFailure = persist;
}

export function isNavigationError(error) {
  if (!error || typeof error !== 'object' || typeof error.digest !== 'string') return false;
  const code = error.digest.split(';')[0];
  return (
    code === 'NEXT_REDIRECT' || code === 'NEXT_HTTP_ERROR_FALLBACK' || code === 'NEXT_NOT_FOUND'
  );
}

export function sqlScope(text) {
  const compact = String(text ?? '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (compact === 'begin' || compact === 'commit' || compact === 'rollback')
    return `datenbank ${compact}`;
  const head = compact.match(/^(insert into|update|delete from|select)\b/);
  if (!head) return 'datenbank';
  if (head[1] === 'insert into') {
    const table = compact.slice('insert into '.length).match(/^([a-z_][a-z0-9_]*)/);
    return table ? `insert ${table[1]}` : 'insert';
  }
  if (head[1] === 'update') {
    const table = compact.slice('update '.length).match(/^([a-z_][a-z0-9_]*)/);
    return table ? `update ${table[1]}` : 'update';
  }
  if (head[1] === 'delete from') {
    const table = compact.slice('delete from '.length).match(/^([a-z_][a-z0-9_]*)/);
    return table ? `delete ${table[1]}` : 'delete';
  }
  const from = compact.match(/\bfrom ([a-z_][a-z0-9_]*)/);
  return from ? `select ${from[1]}` : 'select';
}

function safeCode(error) {
  if (!error || typeof error !== 'object' || typeof error.code !== 'string') return '-';
  return /^[A-Za-z0-9_-]{1,15}$/.test(error.code) ? error.code : '-';
}

function safeMessage(error) {
  if (!error || typeof error !== 'object' || typeof error.message !== 'string') return '';
  return hideIbans(
    error.message
      .split(/\r?\n/)[0]
      .replace(/postgres(?:ql)?:\/\/\S+/gi, '[datenbank]')
      .replace(/\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/g, '[iban]')
      .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[mail]')
  ).slice(0, 180);
}

function safeStack(error) {
  if (!error || typeof error !== 'object' || typeof error.stack !== 'string') return '';
  const frames = [];
  for (const line of error.stack.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('at ')) continue;
    if (trimmed.includes('node_modules') || trimmed.includes('node:')) continue;
    frames.push(
      trimmed
        .replace(/[A-Z]:\\Users\\[^\\]+\\/gi, '')
        .replace(/\/Users\/[^/]+\//g, '')
        .replace(/\/var\/task\//g, '')
        .slice(0, 200)
    );
    if (frames.length === 8) break;
  }
  return frames.join('\n');
}

export function reportFailure(scope, error) {
  if (isNavigationError(error)) throw error;
  if (error && typeof error === 'object' && seen.has(error)) return Promise.resolve();
  if (error && typeof error === 'object') seen.add(error);
  const raw = scope == null ? '' : String(scope);
  const entry = {
    scope:
      hideIbans(raw.replace(/[\r\n]/g, ' '))
        .trim()
        .slice(0, 80) || 'unbekannt',
    code: safeCode(error),
    message: safeMessage(error),
    stack: safeStack(error),
  };
  const detail = entry.stack ? `\n${entry.stack}` : '';
  console.error(`fehler scope=${entry.scope} code=${entry.code} msg=${entry.message}${detail}`);
  return persistFailure(entry).catch((persistError) => {
    console.error(`fehler persistenz scope=${entry.scope} msg=${safeMessage(persistError)}`);
  });
}
