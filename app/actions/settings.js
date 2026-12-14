'use server';

import { revalidatePath } from 'next/cache';
import { withTransaction } from '../../lib/db';
import { appendLog } from '../../lib/seal';
import { redirectWithFlash } from '../../lib/board-flash';
import { boardActor } from './_shared';

export async function saveAuditDate(formData) {
  const user = await boardActor();
  if (!user?.can_write) await redirectWithFlash('/', 'recht');

  const date = String(formData.get('lastAuditDate') ?? '').trim();
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) await redirectWithFlash('/', 'datum');

  const result = await withTransaction(async (q) => {
    const current = await q(
      `SELECT last_audit_date::text AS last_audit_date FROM settings WHERE id = 1`
    );
    const previous = current.rows[0]?.last_audit_date ?? '';
    if (date === previous) return { ok: true };
    if (previous && (!date || date < previous)) return { error: 'zeitraum' };
    await q(`UPDATE settings SET last_audit_date = $1 WHERE id = 1`, [date || null]);
    await appendLog(q, {
      user,
      action: 'kassenpruefung',
      detail: `Datum der letzten Kassenprüfung von ${previous || 'leer'} auf ${date || 'leer'}.`,
    });
    return { ok: true };
  });
  if (result.error) await redirectWithFlash('/', result.error);
  revalidatePath('/');
}
