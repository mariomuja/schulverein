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

export function joinAccountState(accountHolder, bankName = '') {
  const holder = readAccountHolder(accountHolder);
  const bankNamed = accountHolderIsBank(holder, bankName);
  return {
    holder: bankNamed ? '' : holder,
    holderMissing: !holder,
    nameInvalid: bankNamed || (String(accountHolder ?? '').trim() !== '' && !holder),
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
    accountOk: !ibanBad && !bicBad && bankOk && !looking,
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
