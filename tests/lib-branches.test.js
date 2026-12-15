import { PDFDocument, StandardFonts } from 'pdf-lib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boardUser } from '../lib/auth.js';
import { compareApplications } from '../lib/board.js';
import { findBankByBlz, findBicsByIbans } from '../lib/banks.mjs';
import { createLoginSession, isJoinLoginToken, tokenMatchesSession } from '../lib/login.js';
import { encryptMember } from '../lib/member-secret.js';
import { listMemberRecords } from '../lib/members.js';
import { listMailTemplates } from '../lib/outgoing-mail.js';
import {
  computePosterQrSize,
  drawCentered,
  drawCenteredTitleEmphasis,
  joinPosterPdf,
  resetJoinPosterFonts,
  setPosterFontsDirsForTests,
  shape,
  wrap,
  wrapCanvas,
} from '../lib/join-poster.js';
import { resetAppState } from './helpers.js';

beforeEach(() => {
  resetAppState();
});

describe('verbleibende Zweige', () => {
  it('legt den Datenbankpool in beiden Faellen an', async () => {
    const saved = process.env.DATABASE_URL;
    delete globalThis.schulvereinPool;
    vi.resetModules();
    process.env.DATABASE_URL = 'postgres://unit-test.invalid/schulverein';
    await import('../lib/db.js');
    const pooled = globalThis.schulvereinPool;
    vi.resetModules();
    await import('../lib/db.js');
    expect(globalThis.schulvereinPool).toBe(pooled);

    delete globalThis.schulvereinPool;
    delete process.env.DATABASE_URL;
    vi.resetModules();
    await import('../lib/db.js');
    expect(globalThis.schulvereinPool).toBeTruthy();

    process.env.DATABASE_URL = saved;
    delete globalThis.schulvereinPool;
    vi.resetModules();
    await import('../lib/db.js');
  });

  it('trifft die restlichen Bank- und Login-Faelle', async () => {
    expect(await boardUser()).toBeNull();
    const older = { id: 1, application_date: '2024-01-01' };
    const newer = { id: 2, application_date: '2024-02-01' };
    const same = { id: 3, application_date: '2024-02-01' };
    expect(compareApplications(older, newer, 'asc')).toBeLessThan(0);
    expect(compareApplications(newer, older, 'asc')).toBeGreaterThan(0);
    expect(compareApplications(older, newer, 'desc')).toBeGreaterThan(0);
    expect(compareApplications(newer, older, 'desc')).toBeLessThan(0);
    expect(compareApplications(newer, same, 'asc')).toBeLessThan(0);
    expect(compareApplications(same, newer, 'desc')).toBeLessThan(0);
    expect(await findBankByBlz()).toBeNull();
    globalThis.__pg.query.mockResolvedValue({ rows: [] });
    expect(await findBankByBlz('20050550')).toBeNull();
    globalThis.__pg.query.mockResolvedValue({ rows: [{ bic: 'HASPDEHH' }] });
    expect(await findBankByBlz('20050550')).toBeNull();
    globalThis.__pg.query.mockResolvedValue({ rows: [{ blz: '00000000', bic: 'XXXXDEFF' }] });
    expect((await findBicsByIbans(['DE89370400440532013000'])).size).toBe(0);

    expect(await isJoinLoginToken()).toBe(false);
    expect(await tokenMatchesSession({ id: 1 })).toBe(false);
    expect(await createLoginSession()).toBeNull();
    globalThis.__pg.query.mockResolvedValue({ rows: [{ join_link: false }] });
    expect(await isJoinLoginToken('e'.repeat(20))).toBe(false);
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ id: 2, join_link: false }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    expect((await createLoginSession('e'.repeat(20))).showTokenHint).toBe(false);
  });

  it('sortiert unvollstaendige Mitglieder und bricht lange Posterzeilen um', async () => {
    const rows = [
      { familyName: 'Zed', givenName: 'Ada', accountHolder: 'A' },
      { familyName: 'Zed', givenName: 'Ada' },
      {},
    ].map((member, index) => ({
      id: index + 1,
      payload: encryptMember(member),
      confirmed_at: '2024-01-01',
      confirmation_note: null,
    }));
    globalThis.__pg.query.mockResolvedValue({ rows });
    const listed = await listMemberRecords();
    expect(listed.map((member) => member.accountHolder ?? '')).toEqual(['', '', 'A']);

    globalThis.__pg.query.mockResolvedValue({
      rows: [{ id: 'beitritt', subject: null, body: null }],
    });
    const templates = await listMailTemplates();
    expect(templates.find((template) => template.id === 'beitritt').subject).toBe('');

    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    expect(wrap('', font, 12, 100)).toEqual([]);
    expect(wrap('X'.repeat(80), font, 32, 10).length).toBe(1);
    expect(wrap('Ada Zed', font, 12, 20).length).toBeGreaterThan(1);
    expect(wrap('Hi there friend', font, 12, 500)).toEqual(['Hi there friend']);
    expect(shape('ok', false)).toBe('ok');
    expect(shape('mail a@b.de hier', true)).toContain('\u2068');
    const { createCanvas } = await import('@napi-rs/canvas');
    const ctx = createCanvas(40, 20).getContext('2d');
    ctx.font = '20px sans-serif';
    expect(wrapCanvas(ctx, '', 100)).toEqual(['']);
    expect(wrapCanvas(ctx, 'X'.repeat(40), 8).length).toBeGreaterThan(1);
    expect(wrapCanvas(ctx, 'aa bb', 8).length).toBeGreaterThan(1);
    expect(wrapCanvas(ctx, 'word ' + 'Y'.repeat(40), 8).length).toBeGreaterThan(1);
    expect(wrapCanvas(ctx, 'Z'.repeat(40), 0.5).length).toBeGreaterThan(1);
    expect(computePosterQrSize(100)).toBeGreaterThan(48);
    expect(computePosterQrSize(800)).toBeLessThanOrEqual(48);
    {
      const titleCanvas = createCanvas(400, 120);
      const titleCtx = titleCanvas.getContext('2d');
      titleCtx.fillStyle = '#ffffff';
      titleCtx.fillRect(0, 0, 400, 120);
      const nextY = drawCenteredTitleEmphasis(
        titleCtx,
        'Ohne Marker und mit Schulverein im Text',
        100,
        10,
        180,
        16,
        20,
        'Noto Sans',
        false
      );
      expect(nextY).toBeGreaterThan(10);
      expect(
        drawCentered(titleCtx, 'rtl Zeile', 100, nextY, 180, 12, 16, 'Noto Sans', true, 'bold')
      ).toBeGreaterThan(nextY);
    }
    const arabic = Buffer.from(await joinPosterPdf('ar'));
    expect(arabic.subarray(0, 4).toString()).toBe('%PDF');
    const again = Buffer.from(await joinPosterPdf('de'));
    expect(again.subarray(0, 4).toString()).toBe('%PDF');
    const tinyQr = Buffer.from(await joinPosterPdf('de', { qrSize: 10 }));
    expect(tinyQr.subarray(0, 4).toString()).toBe('%PDF');
    resetJoinPosterFonts();
    const chinese = Buffer.from(await joinPosterPdf('zh'));
    expect(chinese.subarray(0, 4).toString()).toBe('%PDF');
    resetJoinPosterFonts();
    setPosterFontsDirsForTests(['/tmp/schulverein-missing-poster-fonts']);
    await expect(joinPosterPdf('de')).rejects.toThrow(/Poster fonts missing/);
    setPosterFontsDirsForTests(null);
  }, 60000);
});
