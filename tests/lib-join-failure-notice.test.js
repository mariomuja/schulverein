import { describe, expect, it } from 'vitest';
import {
  JOIN_FAILURE_MAIL_SUBJECT,
  isJoinFailureNoticeSubject,
  joinFailureMailSubject,
} from '../lib/join-failure-notice.mjs';

describe('join failure notice subject', () => {
  it('builds and matches subjects with optional Kontoinhaber', () => {
    expect(JOIN_FAILURE_MAIL_SUBJECT).toBe('Beitrittsformular: Prüfung fehlgeschlagen');
    expect(joinFailureMailSubject('')).toBe(JOIN_FAILURE_MAIL_SUBJECT);
    expect(joinFailureMailSubject(null)).toBe(JOIN_FAILURE_MAIL_SUBJECT);
    expect(joinFailureMailSubject('  Ada   Zed  ')).toBe(`${JOIN_FAILURE_MAIL_SUBJECT}; Ada Zed`);
    expect(joinFailureMailSubject('x'.repeat(200)).endsWith('; ' + 'x'.repeat(170))).toBe(true);

    expect(isJoinFailureNoticeSubject(JOIN_FAILURE_MAIL_SUBJECT)).toBe(true);
    expect(isJoinFailureNoticeSubject(` ${JOIN_FAILURE_MAIL_SUBJECT} `)).toBe(true);
    expect(isJoinFailureNoticeSubject(`${JOIN_FAILURE_MAIL_SUBJECT}; Ada Zed`)).toBe(true);
    expect(isJoinFailureNoticeSubject(null)).toBe(false);
    expect(isJoinFailureNoticeSubject('Willkommen im Schulverein')).toBe(false);
    expect(isJoinFailureNoticeSubject(`${JOIN_FAILURE_MAIL_SUBJECT} extra`)).toBe(false);
  });
});
