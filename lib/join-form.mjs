import { sepaIbanParts } from './iban.mjs';
import { parseEuroToCents } from './money';
import { validBic, validEmail } from './patterns.mjs';
import { accountHolderIsBank, readAccountHolder } from './names';
import { isDisposableEmail } from './disposable-mail.mjs';

export function joinContributionState(choice, amount, { allowBelowMinimum = false } = {}) {
  const customCents = parseEuroToCents(amount);
  const belowMinimum =
    choice === 'custom' && amount.trim() !== '' && (customCents == null || customCents < 2500);
  const contributionOk =
    choice === '25' ||
    (choice === 'custom' &&
      customCents != null &&
      customCents <= 100000 &&
      (allowBelowMinimum ? customCents > 0 : customCents >= 2500));
  return { customCents, belowMinimum, contributionOk };
}

/** Minimum length for Beitritt Kontoinhaber / account holder (client + server). */
export const JOIN_ACCOUNT_HOLDER_MIN = 5;

export function joinAccountState(accountHolder, bankName = '') {
  const raw = String(accountHolder ?? '').trim();
  const tooShort = raw.length > 0 && raw.length < JOIN_ACCOUNT_HOLDER_MIN;
  const parsed = tooShort ? '' : readAccountHolder(accountHolder);
  const bankNamed = accountHolderIsBank(parsed, bankName);
  return {
    holder: bankNamed ? '' : parsed,
    holderMissing: !parsed,
    nameInvalid: bankNamed || tooShort || (raw !== '' && !parsed),
  };
}

export function joinMailState(email) {
  const value = String(email ?? '');
  const disposable = isDisposableEmail(value);
  return {
    disposable,
    emailOk: validEmail(value) && !disposable,
  };
}

export function joinIbanState(iban, bic, bank, looking) {
  const ibanInfo = sepaIbanParts(iban);
  const needsBic = Boolean(ibanInfo && !ibanInfo.eea);
  const ibanBad = String(iban ?? '').trim() !== '' && !ibanInfo;
  const bicBad = needsBic && !validBic(bic);
  const bankOk = !ibanInfo || ibanInfo.country !== 'DE' || Boolean(bank?.name);
  return {
    ibanInfo,
    needsBic,
    ibanBad,
    bicBad,
    bankOk,
    // accountOk includes BIC for board MemberForm; Beitritt ignores BIC separately.
    accountOk: !ibanBad && !bicBad && bankOk && !looking,
  };
}

/** Beitritt readiness for IBAN/bank — BIC is not collected on the public form. */
export function joinIbanReady(iban, bank, looking) {
  const { ibanInfo, ibanBad, bankOk } = joinIbanState(iban, '', bank, looking);
  return {
    ibanInfo,
    ibanBad,
    bankOk,
    accountOk: !ibanBad && bankOk && !looking,
  };
}

export function joinFormReady({
  holder,
  emailOk,
  contributionOk,
  ibanInfo,
  bankOk,
  looking,
  disposable,
  nameInvalid,
  humanReady = true,
}) {
  return (
    Boolean(holder) &&
    emailOk &&
    contributionOk &&
    Boolean(ibanInfo) &&
    bankOk &&
    !looking &&
    !disposable &&
    !nameInvalid &&
    humanReady
  );
}
