import { query } from './db';
import { cleanIban, germanIbanParts } from './iban.mjs';

export async function findBankByBlz(blz) {
  if (!/^\d{8}$/.test(String(blz ?? ''))) return null;
  const { rows } = await query(`SELECT bic, name FROM bank_codes WHERE blz = $1`, [blz]);
  const bank = rows[0];
  if (!bank?.bic || !bank?.name) return null;
  return { bic: bank.bic, name: bank.name };
}

export async function findBankByIban(iban) {
  const parts = germanIbanParts(iban);
  if (!parts || parts.country !== 'DE') return null;
  return findBankByBlz(parts.bankCode);
}

export async function findBicsByIbans(ibans) {
  const blzByIban = new Map();
  for (const value of ibans) {
    const parts = germanIbanParts(value);
    if (!parts || parts.country !== 'DE') continue;
    blzByIban.set(cleanIban(value), parts.bankCode);
  }
  const codes = [...new Set(blzByIban.values())];
  if (codes.length === 0) return new Map();
  const { rows } = await query(`SELECT blz, bic FROM bank_codes WHERE blz = ANY($1::text[])`, [
    codes,
  ]);
  const bicByBlz = new Map();
  for (const row of rows) {
    if (row.bic) bicByBlz.set(row.blz, row.bic);
  }
  const bicByIban = new Map();
  for (const [iban, blz] of blzByIban) {
    const bic = bicByBlz.get(blz);
    if (bic) bicByIban.set(iban, bic);
  }
  return bicByIban;
}
