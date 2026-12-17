import { describe, expect, it } from 'vitest';
import {
  LEGACY_EXTERNAL_PROOF_PREFIX,
  LEGACY_EXTERNAL_VOTE_NOTE,
  cleanLegacyPurpose,
  insertLegacyExternalApplication,
  isLegacyExternalProof,
  legacyApplicationDate,
  legacyExternalProof,
} from '../lib/legacy-application.mjs';
import { proofMatches } from '../lib/seal.js';

describe('legacy external applications', () => {
  it('strips FA, dates, and separator dashes from purposes', () => {
    expect(cleanLegacyPurpose('FA 14.01.2024 - Transporter Musifa')).toBe('Transporter Musifa');
    expect(cleanLegacyPurpose('Förderantrag 06.09.2023 - Law for School')).toBe(
      'Förderantrag Law for School'
    );
    expect(cleanLegacyPurpose('Schülerklavier+Transport FA vom 09.01.2024')).toBe(
      'Schülerklavier+Transport'
    );
    expect(cleanLegacyPurpose('IVK Besuch Hagenbeck Förderantrag v. 24.09.2023')).toBe(
      'IVK Besuch Hagenbeck Förderantrag'
    );
    expect(
      cleanLegacyPurpose('Förderantrag 27.08.2023-Verbrauchsmaterial Projekttage 07/2023')
    ).toBe('Förderantrag Verbrauchsmaterial Projekttage 07/2023');
    expect(cleanLegacyPurpose('FA20240711-Law4School-Jg5+6')).toBe('Law4School-Jg5+6');
    expect(cleanLegacyPurpose('Endabrechnung Malta 09/24 - FA 24112024')).toBe(
      'Endabrechnung Malta 09/24'
    );
    expect(cleanLegacyPurpose('FK-2185-22')).toBe('FK-2185-22');
    expect(cleanLegacyPurpose('Emo2Type 10-Finger-Schreiben')).toBe('Emo2Type 10-Finger-Schreiben');
    expect(cleanLegacyPurpose('')).toBe('');
    expect(cleanLegacyPurpose(null)).toBe('');
    expect(cleanLegacyPurpose('Zweck – mit Gedankenstrich ')).toBe('Zweck mit Gedankenstrich');
  });

  it('reads application dates from FA codes or purpose dates', () => {
    expect(legacyApplicationDate('FA20250119-Essen', 'x.pdf')).toBe('2025-01-19');
    expect(legacyApplicationDate('Endabrechnung FA 24112024', 'FA20241124-x.pdf')).toBe(
      '2024-11-24'
    );
    expect(legacyApplicationDate('FA18990101-alt', 'FA20200115-ok.pdf')).toBe('2020-01-15');
    expect(legacyApplicationDate('FA21010101-future', null)).toBe(null);
    expect(legacyApplicationDate('Email v. 16.4.2025', 'Spotify.pdf')).toBe('2025-04-16');
    expect(legacyApplicationDate(null, null)).toBe(null);
    expect(legacyApplicationDate('ohne Datum', 'plain.pdf')).toBe(null);
  });

  it('builds and detects legacy proofs', () => {
    const proof = legacyExternalProof({
      applicationDate: '2023-09-06',
      applicant: 'Volker Blum',
      purpose: 'Law for School',
      amountCents: 41650,
    });
    expect(proof.startsWith(LEGACY_EXTERNAL_PROOF_PREFIX)).toBe(true);
    expect(isLegacyExternalProof(proof)).toBe(true);
    expect(isLegacyExternalProof('v1-hash')).toBe(false);
    expect(isLegacyExternalProof(null)).toBe(false);
    expect(LEGACY_EXTERNAL_VOTE_NOTE).toMatch(/Volksbank/);
  });

  it('treats legacy seals as matching without ballots', () => {
    const proof = legacyExternalProof({
      applicationDate: '2023-09-06',
      applicant: 'Volker Blum',
      purpose: 'Law for School',
      amountCents: 41650,
    });
    expect(
      proofMatches(
        {
          application_id: 1,
          application_date: '2023-09-06',
          applicant: 'Volker Blum',
          purpose: 'Law for School',
          amount_cents: 41650,
          eligible_count: 0,
          yes_count: 0,
          no_count: 0,
          approved: true,
          closed_at: '2023-09-15T12:00:00Z',
          closed_by_name: 'Volksbank-Import',
          closed_by_role: null,
          proof,
        },
        []
      )
    ).toBe(true);
    expect(
      proofMatches(
        {
          application_id: 1,
          application_date: '2023-09-06',
          applicant: 'Volker Blum',
          purpose: 'Law for School',
          amount_cents: 41650,
          eligible_count: 1,
          yes_count: 0,
          no_count: 0,
          approved: true,
          closed_at: '2023-09-15T12:00:00Z',
          closed_by_name: 'Volksbank-Import',
          closed_by_role: null,
          proof,
        },
        []
      )
    ).toBe(false);
    expect(
      proofMatches(
        {
          application_id: 1,
          application_date: '2023-09-06',
          applicant: 'Volker Blum',
          purpose: 'Law for School',
          amount_cents: 41650,
          eligible_count: 0,
          yes_count: 0,
          no_count: 0,
          approved: true,
          closed_at: '2023-09-15T12:00:00Z',
          closed_by_name: 'Volksbank-Import',
          closed_by_role: null,
          proof,
        },
        undefined
      )
    ).toBe(true);
  });

  it('inserts a sealed application with file and without ballots', async () => {
    const calls = [];
    const q = async (text, params) => {
      calls.push({ text, params });
      if (text.includes('INSERT INTO applications')) {
        return { rows: [{ id: 42 }] };
      }
      return { rows: [], rowCount: 0 };
    };
    const result = await insertLegacyExternalApplication(q, {
      applicationDate: '2023-09-06',
      applicant: 'Volker Blum',
      purpose: 'Law for School',
      amountCents: 41650,
      paymentIban: 'iban:test',
      closedAt: '2023-09-15T12:00:00.123Z',
      files: [
        { fileName: 'beleg.pdf', content: Buffer.from('pdf'), contentType: 'application/pdf' },
      ],
    });
    expect(result.id).toBe(42);
    expect(result.proof.startsWith(LEGACY_EXTERNAL_PROOF_PREFIX)).toBe(true);
    expect(calls.some((call) => call.text.includes('INSERT INTO application_files'))).toBe(true);
    expect(calls.some((call) => call.text.includes('INSERT INTO vote_records'))).toBe(true);
    expect(calls.some((call) => call.text.includes('vote_record_ballots'))).toBe(false);
    expect(calls.some((call) => call.text.includes('UPDATE applications SET voting_closed'))).toBe(
      true
    );
    const recordInsert = calls.find((call) => call.text.includes('INSERT INTO vote_records'));
    expect(recordInsert.params[2]).toBe('Volksbank-Import');
    expect(recordInsert.params[7]).toBe(result.proof);
  });

  it('uses applicant as payment holder by default', async () => {
    const calls = [];
    const q = async (text, params) => {
      calls.push({ text, params });
      if (text.includes('INSERT INTO applications')) return { rows: [{ id: 7 }] };
      return { rows: [] };
    };
    await insertLegacyExternalApplication(q, {
      applicationDate: '2024-01-02',
      applicant: 'Kanzlei Dr. Kohn',
      purpose: 'FK-2185-22',
      amountCents: 8001,
      paymentHolder: 'Kohn Trust',
      closedByName: 'Import',
      files: [{ fileName: 'x.pdf', content: Buffer.from('x') }],
    });
    const appInsert = calls.find((call) => call.text.includes('INSERT INTO applications'));
    expect(appInsert.params[4]).toBe('Kohn Trust');
    expect(appInsert.params[5]).toBe('');
    const fileInsert = calls.find((call) => call.text.includes('INSERT INTO application_files'));
    expect(fileInsert.params[2]).toBe('application/pdf');
    const audit = calls.find((call) => call.text.includes('INSERT INTO audit_log'));
    expect(audit.params[0]).toBe('Import');

    const bare = [];
    const bareQ = async (text, params) => {
      bare.push({ text, params });
      if (text.includes('INSERT INTO applications')) return { rows: [{ id: 8 }] };
      return { rows: [] };
    };
    await insertLegacyExternalApplication(bareQ, {
      applicationDate: '2023-10-27',
      applicant: 'Ilka Frey',
      purpose: 'Emo2Type 10-Finger-Schreiben',
      amountCents: 24000,
    });
    expect(bare.some((call) => call.text.includes('INSERT INTO application_files'))).toBe(false);
    const bareRecord = bare.find((call) => call.text.includes('INSERT INTO vote_records'));
    expect(bareRecord.params[2]).toBe('Volksbank-Import');
  });
});
