// @ts-check
import { boardAreas, chosenArea } from './access.js';

/**
 * @typedef {'none' | 'read' | 'write'} AccessLevel
 * @typedef {Record<string, AccessLevel>} AreaMap
 * @typedef {{ has: (name: string) => boolean, get: (name: string) => unknown }} FormFields
 */

const limitedAreas = new Set(['changesAccess', 'statsAccess', 'emailsAccess', 'ledgerAccess']);

/**
 * @param {string} name
 * @param {string} value
 * @returns {AccessLevel}
 */
export function limitArea(name, value) {
  if (limitedAreas.has(name)) return value === 'none' ? 'none' : 'read';
  if (value === 'none' || value === 'read' || value === 'write') return value;
  return 'read';
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
export function formPositiveInt(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

/**
 * @param {FormFields} formData
 * @param {AreaMap | null} [fallback]
 * @returns {AreaMap | null}
 */
export function postedAreas(formData, fallback = null) {
  /** @type {AreaMap} */
  const values = {};
  for (const [name] of boardAreas) {
    if (!formData.has(name)) {
      const preset = fallback ? fallback[name] : '';
      values[name] = limitArea(name, preset || 'read');
      continue;
    }
    const chosen = chosenArea(formData.get(name));
    if (!chosen) return null;
    values[name] = limitArea(name, chosen);
  }
  return values;
}

/**
 * @param {FormFields} formData
 * @returns {AccessLevel}
 */
export function applicationsChoice(formData) {
  const posted = String(formData.get('applicationsAccess') ?? '');
  if (posted === 'none' || posted === 'read' || posted === 'write') return posted;
  if (formData.get('canWrite') === 'on') return 'write';
  return 'read';
}
