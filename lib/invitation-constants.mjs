/** Mass mail: one SMTP message per chunk, recipients only via BCC/RCPT. */
export const invitationBatchSize = 50;

/** Attachment name for remaining recipients after a partial send. */
export const invitationResumeAttachment = 'werde-mitglied-im-schulverein.pdf';
