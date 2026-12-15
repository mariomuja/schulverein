import { expect, test } from '@playwright/test';
import {
  cleanupJoinE2e,
  joinE2eHolder,
  joinE2eIban,
  newJoinE2eEmail,
  readJoinConfirmPath,
  seedJoinE2eBank,
  withJoinDb,
} from './join-helpers.mjs';

test.describe.configure({ mode: 'serial' });

test('Beitritt: Formular absenden und Lastschrift im Mail-Link bestätigen', async ({ page }) => {
  test.setTimeout(120_000);
  expect(process.env.SCHULVEREIN_E2E).toBe('1');

  const email = newJoinE2eEmail();
  const started = new Date();
  const state = { email, started, memberIds: [] };

  await withJoinDb(async ({ query }) => {
    await seedJoinE2eBank(query);
  });

  try {
    await page.goto('/beitritt');
    await expect(page.getByRole('heading', { name: /Ich möchte Mitglied/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Angaben senden' })).toBeVisible();

    await page.getByLabel('Kontoinhaber').fill(joinE2eHolder);
    await page.getByLabel('E-Mail-Adresse').fill(email);
    // Exact textbox — getByLabel('IBAN') also matches the help button "Erklärung der IBAN".
    await page.getByRole('textbox', { name: 'IBAN' }).fill(joinE2eIban);
    await expect(page.getByText('E2E Stelle')).toBeVisible({ timeout: 15_000 });

    // Join seal must age at least 2 seconds before submit.
    await page.waitForTimeout(2500);

    const submit = page.getByRole('button', { name: 'Angaben senden' });
    await expect(submit).toBeEnabled();
    await submit.click();

    const dialog = page.getByRole('alertdialog');
    await Promise.race([
      page.waitForURL(/\/beitritt\?.*hinweis=gesendet/, { timeout: 30_000 }),
      dialog.waitFor({ state: 'visible', timeout: 30_000 }).then(async () => {
        throw new Error(`Beitritt abgelehnt: ${await dialog.innerText()}`);
      }),
    ]);
    await expect(page.getByRole('status')).toContainText(/E-Mail/i);

    const confirmPath = await withJoinDb(async ({ query }) =>
      readJoinConfirmPath(query, email, started)
    );
    expect(confirmPath).toBeTruthy();

    await page.goto(confirmPath);
    await expect(
      page.getByRole('heading', { name: /E-Mail-Adresse und Lastschriftmandat bestätigen/i })
    ).toBeVisible();
    await expect(page.getByRole('definition').filter({ hasText: joinE2eHolder })).toHaveCount(1);

    const confirm = page.getByRole('button', { name: 'zahlungspflichtig bestellen' });
    await expect(confirm).toBeEnabled();
    await confirm.click();

    await expect(page).toHaveURL(/\/beitritt\/bestaetigt/, { timeout: 30_000 });
    await expect(
      page.getByRole('status').filter({ hasText: /Die Mitgliedschaft ist eingetragen/i })
    ).toBeVisible();

    await withJoinDb(async ({ query }) => {
      const members = await query(
        `SELECT id FROM members WHERE account_holder = $1 AND confirmed_at IS NOT NULL`,
        [joinE2eHolder]
      );
      expect(members.rowCount).toBe(1);
      state.memberIds.push(members.rows[0].id);
    });
  } finally {
    await withJoinDb(async ({ query }) => {
      await cleanupJoinE2e(query, state);
    });
  }
});
