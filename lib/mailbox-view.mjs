export const mailboxHold = 1000;

export function mailWindow(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 5) return 5;
  return Math.min(count, mailboxHold);
}

export function emailsHref(sentCount, inboxCount) {
  const params = new URLSearchParams();
  if (sentCount > 5) params.set('anzahl', String(sentCount));
  if (inboxCount > 5) params.set('eingang', String(inboxCount));
  const query = params.toString();
  return query ? `/emails?${query}` : '/emails';
}

export function mailboxSlice(folder, count) {
  const visible = mailWindow(count);
  const mails = Array.isArray(folder?.mails) ? folder.mails : [];
  const next = mailWindow(visible + 5);
  const more = (mails.length > visible || Boolean(folder?.more)) && next > visible;
  return {
    mails: mails.slice(0, visible),
    more,
    next,
    error: String(folder?.error ?? ''),
  };
}
