import { cookies, headers } from 'next/headers';
import { resendWelcomeMail } from '../../actions';
import { joinCopy } from '../../../lib/join-i18n.mjs';
import { joinAccessAllowed, sepaOnlyMessage } from '../../../lib/join-sepa-access.mjs';
import { validEmail } from '../../../lib/patterns.mjs';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Mitgliedschaft bestätigt · Schulverein Gymnasium Heidberg',
  robots: { index: false, follow: false },
};

function firstParam(value) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function JoinDonePage(props) {
  const params = props?.searchParams ? await props.searchParams : {};
  const hint = firstParam(params.hinweis);
  if (!joinAccessAllowed(await headers())) {
    return (
      <div className="row justify-content-center">
        <div className="col-12 col-lg-8 col-xl-7">
          <h1 className="h4 mb-3">Mitgliedschaft</h1>
          <div className="alert alert-warning" role="alert">
            {sepaOnlyMessage(joinCopy('de').sepaOnly, 'de')}
          </div>
        </div>
      </div>
    );
  }
  const jar = await cookies();
  const done = jar.get('sv_join_done')?.value === '1';
  const storedMail = String(jar.get('sv_welcome_mail')?.value ?? '').trim();
  const welcomeMail = validEmail(storedMail) ? storedMail : '';
  const mailFailed = hint === 'mail';
  const removed = hint === 'weg';
  const resent = hint === 'erneut';

  return (
    <div className="row justify-content-center">
      <div className="col-12 col-lg-8 col-xl-7">
        <h1 className="h4 mb-3">Mitgliedschaft</h1>
        {done ? (
          <div className="alert alert-success" role="status">
            <p className={resent && welcomeMail ? 'mb-2' : 'mb-0'}>
              Die E-Mail-Adresse ist bestätigt. Die Mitgliedschaft ist eingetragen und das
              Lastschriftmandat ist erteilt. Der Verein kündigt den Einzug vor der Abbuchung an.
              Eine berechtigte Basislastschrift kannst du innerhalb von acht Wochen nach der
              Belastung ohne Begründung zurückgeben.
            </p>
            {resent && welcomeMail ? (
              <p className="mb-0">Die Begrüßungsmail wurde erneut an {welcomeMail} geschickt.</p>
            ) : null}
          </div>
        ) : (
          <div className="alert alert-warning" role="alert">
            Es liegt keine offene Bestätigung vor.
          </div>
        )}
        {done && mailFailed ? (
          <div className="alert alert-warning mt-3" role="alert">
            <p className="mb-2">
              {welcomeMail
                ? `Die Begrüßungsmail an ${welcomeMail} konnte nicht gesendet werden.`
                : 'Die Begrüßungsmail konnte nicht gesendet werden.'}
            </p>
            {welcomeMail ? (
              <form action={resendWelcomeMail}>
                <button className="btn btn-outline-primary btn-sm" type="submit">
                  Begrüßungsmail erneut senden
                </button>
              </form>
            ) : null}
          </div>
        ) : null}
        {done && removed ? (
          <div className="alert alert-warning mt-3" role="alert">
            Die Mitgliedschaft ist nicht mehr eingetragen. Die Begrüßungsmail wird deshalb nicht
            gesendet.
          </div>
        ) : null}
        {done && welcomeMail && !mailFailed && !removed ? (
          <form action={resendWelcomeMail} className="mt-3">
            <button className="btn btn-outline-primary btn-sm" type="submit">
              Begrüßungsmail erneut senden
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
