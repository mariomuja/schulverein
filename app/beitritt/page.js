import { Suspense } from 'react';
import Image from 'next/image';
import { cookies, headers } from 'next/headers';
import JoinFeedback from '../../components/JoinFeedback';
import JoinForm, { JoinResendButton } from '../../components/JoinForm';
import JoinLanguage from '../../components/JoinLanguage';
import JoinScope from '../../components/JoinScope';
import { resendJoinMail } from '../actions';
import { listRecentApprovedApplications } from '../../lib/board';
import { joinFormQrSvg } from '../../lib/form-qr';
import { joinCopy, joinLanguage, joinLanguages, joinMailText } from '../../lib/join-i18n.mjs';
import { joinOrganizationLd, joinShareMetadata } from '../../lib/join-share.mjs';
import { issueJoinForm, readJoinResume } from '../../lib/join';
import { createJoinChallenge } from '../../lib/altcha';
import { recordJoinUsage } from '../../lib/join-usage.mjs';
import {
  joinUsagePageKey,
  joinUsageSeenKey,
  joinUsageShouldCountPage,
  joinUsageViewCookie,
} from '../../lib/join-usage-view.mjs';
import JoinLocationNotice from '../../components/JoinLocationNotice';
import { joinAccessAllowed } from '../../lib/join-sepa-access.mjs';

function firstParam(value) {
  return Array.isArray(value) ? value[0] : value;
}

function fullDate(isoDate) {
  const [year, month, day] = String(isoDate ?? '')
    .split('T')[0]
    .split('-');
  if (!year || !month || !day) return '';
  return `${day}.${month}.${year}`;
}

export const dynamic = 'force-dynamic';

export async function generateMetadata({ searchParams }) {
  const params = await searchParams;
  return joinShareMetadata(firstParam(params.sprache));
}

export async function JoinScreen({ searchParams }) {
  const params = await searchParams;
  const hint = firstParam(params.hinweis);
  const again = firstParam(params.erneut);
  const sent = hint === 'gesendet';
  const lang = joinLanguage(params.sprache);
  const copy = joinCopy(lang);
  const headerList = await headers();
  if (!joinAccessAllowed(headerList)) {
    return (
      <div lang={lang} dir={copy.dir} translate="no">
        <JoinScope />
        <div className="join-title-row mb-3">
          <h1 className="h4 mb-0" dir={copy.dir}>
            {copy.title}
          </h1>
          <Suspense fallback={null}>
            <JoinLanguage label={copy.languageLabel} languages={joinLanguages} />
          </Suspense>
        </div>
        <div className="alert alert-warning" role="alert">
          <JoinLocationNotice />
        </div>
      </div>
    );
  }
  const jar = await cookies();
  const pageSearch = new URLSearchParams();
  for (const [name, value] of Object.entries(params ?? {})) {
    const first = firstParam(value);
    if (first != null && first !== '') pageSearch.set(name, String(first));
  }
  if (
    joinUsageShouldCountPage(
      headerList,
      joinUsageSeenKey(jar.get(joinUsageViewCookie)?.value),
      joinUsagePageKey(pageSearch.toString())
    )
  ) {
    await recordJoinUsage({ kind: 'seite', language: lang, headerList });
  }
  const handle = String(jar.get('sv_join_handle')?.value ?? '').trim();
  const sentEmail = sent ? await readJoinResume(handle) : '';
  const legalBasis = [copy.legal1, copy.legal2, copy.legal3];
  const ticket = sent ? null : await issueJoinForm();

  const showForm = !sent && ticket && !ticket.limited;
  const challenge = showForm ? await createJoinChallenge(ticket.nonce) : null;
  const recent = showForm ? await listRecentApprovedApplications(10) : [];
  const formQr = await joinFormQrSvg();
  const posterHref = lang === 'de' ? '/beitritt/plakat' : `/beitritt/plakat?sprache=${lang}`;
  const flyerHref = lang === 'de' ? '/Flyer_2026.pdf?v=4' : `/join/flyer-${lang}.pdf`;
  const flyerName = lang === 'de' ? 'flyer_2026.pdf' : `flyer-${lang}.pdf`;

  return (
    <div lang={lang} dir={copy.dir} translate="no">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(joinOrganizationLd()) }}
      />
      <JoinScope />
      <div className="join-title-row mb-3">
        <h1 className="h4 mb-0" dir={copy.dir}>
          {copy.title}
        </h1>
        <Suspense fallback={null}>
          <JoinLanguage label={copy.languageLabel} languages={joinLanguages} />
        </Suspense>
      </div>
      <p className="join-intro">{copy.intro1}</p>
      <p className="join-intro join-offline">
        {copy.offlineBefore}
        <a href="/join/beitrittserklaerung.pdf" download="beitrittserklaerung.pdf">
          {copy.offlineLink}
        </a>
        {copy.offlineAfter}
      </p>
      <p className="join-intro">{copy.intro2}</p>
      {sent ? (
        <div className="alert alert-success" role="status">
          <p className="mb-2">{joinMailText(copy.sent, copy.sentAddress, sentEmail)}</p>
          {again === 'ja' ? (
            <p className="mb-2">{joinMailText(copy.resent, copy.sentAddress, sentEmail)}</p>
          ) : null}
          {again === 'nein' ? <p className="mb-2">{copy.resendFail}</p> : null}
          {again === 'rate' ? <p className="mb-2">{copy.resendRate}</p> : null}
          {again === 'keine' ? <p className="mb-2">{copy.resendNone}</p> : null}
          <form action={resendJoinMail} className="mt-2">
            {lang !== 'de' ? <input type="hidden" name="sprache" value={lang} /> : null}
            <JoinResendButton label={copy.resend} busy={copy.resendBusy} />
          </form>
        </div>
      ) : null}
      {!sent && ticket?.limited ? (
        <div className="alert alert-warning" role="alert">
          {copy.limited}
        </div>
      ) : null}
      {showForm ? (
        <div className="row g-4 join-layout" dir="ltr">
          <div className="col-12 col-xl-7 join-form-col" dir={copy.dir}>
            <JoinForm ticket={ticket} challenge={challenge} copy={copy} lang={lang} />
          </div>
          <div className="col-12 col-xl-5 join-side-col" dir={copy.dir}>
            <JoinFeedback copy={copy}>
              <details className="join-disclosure border rounded bg-white p-3 mb-3 w-100">
                <summary className="h6 mb-0">{copy.membershipTitle}</summary>
                <p className="mb-0 mt-3">{copy.membershipBody}</p>
              </details>
              {recent.length > 0 ? (
                <details className="join-disclosure border rounded bg-white p-3 mb-3 w-100">
                  <summary className="h6 mb-0">{copy.fundingTitle}</summary>
                  <table className="table table-sm table-borderless join-funding mb-0 mt-3">
                    <caption className="visually-hidden">{copy.fundingCaption}</caption>
                    <thead className="visually-hidden">
                      <tr>
                        <th scope="col">{copy.date}</th>
                        <th scope="col">{copy.purpose}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((entry) => (
                        <tr key={entry.id}>
                          <td className="text-nowrap align-top ps-0">
                            {fullDate(entry.application_date)}
                          </td>
                          <td className="purpose align-top">{entry.purpose}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              ) : null}
              <details className="join-disclosure legal-basis alert alert-warning mb-0 w-100">
                <summary className="h6 mb-0">{copy.legalTitle}</summary>
                <div className="mt-3">
                  {legalBasis.map((text, index) => (
                    <p className={index === legalBasis.length - 1 ? 'mb-0' : 'mb-2'} key={text}>
                      {text}
                    </p>
                  ))}
                </div>
              </details>
            </JoinFeedback>
          </div>
        </div>
      ) : null}
      <div className="join-downloads mt-4">
        <div className="join-downloads-row" dir="ltr">
          {formQr ? (
            <a
              className="qr-download"
              href={posterHref}
              translate="no"
              download={`werde-mitglied${lang === 'de' ? '' : `-${lang}`}.pdf`}
            >
              <span
                className="join-qr"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: formQr }}
              />
              <span dir={copy.dir}>{copy.pdf}</span>
            </a>
          ) : null}
          <a className="flyer-download" href={flyerHref} translate="no" download={flyerName}>
            {lang === 'de' ? (
              <Image src="/flyer-2026.png" alt="" width={560} height={396} priority />
            ) : (
              <span className="flyer-card" dir={copy.dir}>
                {copy.flyerWelcomeTitle}
              </span>
            )}
            <span dir={copy.dir}>{copy.flyer}</span>
          </a>
        </div>
      </div>
    </div>
  );
}

export default async function JoinPage({ searchParams }) {
  return <JoinScreen searchParams={searchParams} />;
}
