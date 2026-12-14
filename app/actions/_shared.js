// Shared helpers for domain server-action modules (not server actions themselves).

import { cookies } from 'next/headers';
import { getUser } from '../../lib/auth';
import { withTransaction } from '../../lib/db';
import { documentsHref } from '../../lib/list-query';
import { readAccountHolder } from '../../lib/names';
import { appendLog } from '../../lib/seal';
import { acceptReceipt, maxUploadFiles } from '../../lib/receipts';
import { applicationsChoice, formPositiveInt, postedAreas } from '../../lib/action-input';
import { boardAreas, isJoinAccount, openBoardPath } from '../../lib/access';
import { joinLanguage } from '../../lib/join-i18n.mjs';
import { validEmail } from '../../lib/patterns.mjs';
import { memberFromFields } from '../../lib/members';
import { encryptIban } from '../../lib/member-secret';
import { clipInvoiceFiles } from '../../lib/payment-snippet';

export function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  };
}

export async function boardActor() {
  const jar = await cookies();
  if (jar.get('sv_join')?.value) return null;
  const user = await getUser();
  if (isJoinAccount(user)) return null;
  return user;
}

export function applicationId(formData) {
  return formPositiveInt(formData.get('applicationId'));
}

export async function acceptedUploads(formData) {
  const incoming = formData
    .getAll('files')
    .filter((file) => file && typeof file.arrayBuffer === 'function' && file.size > 0);
  if (incoming.length === 0 || incoming.length > maxUploadFiles) return null;
  const prepared = [];
  for (const file of incoming) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const accepted = acceptReceipt(file, bytes);
    if (!accepted) return null;
    prepared.push({ ...accepted, bytes });
  }
  return prepared;
}

export { applicationsChoice, postedAreas };

export function documentPage(formData) {
  return documentsHref({
    sort: String(formData.get('sort') ?? ''),
    column: String(formData.get('spalte') ?? ''),
  });
}

export function statementRedirect(user) {
  return openBoardPath(user) || '/';
}

export async function storeClippedPayment(id, user, files, options = {}) {
  const found = await clipInvoiceFiles(files, undefined, options);
  if (!found?.iban) return null;
  const tail = found.iban.slice(-4);
  const stored = await withTransaction(async (q) => {
    const result = await q(
      `UPDATE applications
       SET payment_target = 'account',
           payment_holder = $2,
           payment_iban = $3,
           payment_snippet = COALESCE($4, payment_snippet)
       WHERE id = $1`,
      [id, found.holder ?? '', encryptIban(found.iban), found.png ?? null]
    );
    if (result.rowCount === 0) return null;
    await appendLog(q, {
      user,
      action: 'zahlung',
      applicationId: id,
      detail: `Bankverbindung aus dem Beleg gelesen, endet auf ${tail}.`,
    });
    return found;
  });
  return stored;
}

export function cleanName(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function applicationLabel(level) {
  if (level === 'none') return 'kein Zugang';
  if (level === 'write') return 'Schreibrecht';
  return 'Leserecht';
}

export function areaSentence(values) {
  return boardAreas
    .map(([name, , label]) => `${label} ${applicationLabel(values[name])}`)
    .join(', ');
}

export function userId(formData) {
  return formPositiveInt(formData.get('userId'));
}

export function memberRedirect(letter, _notice, editId) {
  const params = new URLSearchParams();
  if (letter) params.set('buchstabe', letter);
  if (editId) params.set('bearbeiten', String(editId));
  const query = params.toString();
  return query ? `/mitglieder?${query}` : '/mitglieder';
}

export function memberFields(formData, minimumCents = 2500) {
  const accountHolder = readAccountHolder(formData.get('accountHolder'));
  if (!accountHolder) return null;
  return memberFromFields({
    memberNumber: formData.get('memberNumber'),
    familyName: '',
    givenName: '',
    email: formData.get('email'),
    contribution: formData.get('contribution'),
    joinedOn: formData.get('joinedOn'),
    bic: formData.get('bic'),
    bankName: formData.get('bankName'),
    iban: formData.get('iban'),
    accountHolder,
    minimumCents,
    ibanRequired: false,
  });
}

export function sentReturnPath(formData, notice, email = '') {
  const language = joinLanguage(formData?.get?.('sprache'));
  const languageQuery = language === 'de' ? '' : `&sprache=${language}`;
  const again = notice ? `&erneut=${notice}` : '';
  const address = validEmail(email) ? `&email=${encodeURIComponent(email)}` : '';
  return `/beitritt?hinweis=gesendet${again}${address}${languageQuery}`;
}
