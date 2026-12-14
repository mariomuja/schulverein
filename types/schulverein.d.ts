/** Shared domain types introduced with incremental TypeScript. */

export type BoardFlashKey = string;

export type BoardLanguage = 'de' | 'en';

export type LogListRow = {
  id: number;
  occurred_at: string | Date;
};

export type ErrorLogRow = LogListRow & {
  scope: string;
  code: string;
  message: string;
  stack: string;
};

export type MailLogRow = LogListRow & {
  purpose: string;
  outcome: string;
  stage: string;
  smtp_code: string;
  detail: string;
  recipient_mask: string;
};
