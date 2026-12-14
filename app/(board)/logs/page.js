import { redirect } from 'next/navigation';
import { isChairRole } from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import { boardCopy } from '../../../lib/board-i18n';
import { getBoardLanguage } from '../../../lib/board-language';
import { listErrorLogs, listMailLogs } from '../../../lib/board-logs';
import { formatGermanDateTime } from '../../../lib/money';

export const dynamic = 'force-dynamic';

function safeWhen(value) {
  try {
    const text = formatGermanDateTime(value);
    return text || String(value ?? '');
  } catch {
    return String(value ?? '');
  }
}

export default async function BoardLogsPage() {
  const user = await boardUser();
  if (!user) redirect('/');
  if (!isChairRole(user)) redirect('/');

  const language = await getBoardLanguage();
  const copy = boardCopy(language);
  const [errors, mails] = await Promise.all([listErrorLogs(100), listMailLogs(100)]);

  return (
    <div className="vstack gap-4">
      <h1 className="h3 mb-0">{copy.logs}</h1>

      <section>
        <h2 className="h5">{copy.errors}</h2>
        {errors.length === 0 ? (
          <p className="text-secondary mb-0">{copy.empty}</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm align-middle">
              <thead>
                <tr>
                  <th scope="col">Zeit</th>
                  <th scope="col">Scope</th>
                  <th scope="col">Code</th>
                  <th scope="col">Meldung</th>
                </tr>
              </thead>
              <tbody>
                {errors.map((row) => (
                  <tr key={row.id}>
                    <td className="text-nowrap">{safeWhen(row.occurred_at)}</td>
                    <td>{row.scope}</td>
                    <td>{row.code}</td>
                    <td>
                      <div>{row.message}</div>
                      {row.stack ? (
                        <pre className="small text-secondary mb-0 text-wrap">{row.stack}</pre>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="h5">{copy.mails}</h2>
        {mails.length === 0 ? (
          <p className="text-secondary mb-0">{copy.empty}</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm align-middle">
              <thead>
                <tr>
                  <th scope="col">Zeit</th>
                  <th scope="col">Zweck</th>
                  <th scope="col">Ergebnis</th>
                  <th scope="col">Stufe</th>
                  <th scope="col">SMTP</th>
                  <th scope="col">Empfänger</th>
                  <th scope="col">Detail</th>
                </tr>
              </thead>
              <tbody>
                {mails.map((row) => (
                  <tr key={row.id}>
                    <td className="text-nowrap">{safeWhen(row.occurred_at)}</td>
                    <td>{row.purpose}</td>
                    <td>{row.outcome}</td>
                    <td>{row.stage}</td>
                    <td>{row.smtp_code}</td>
                    <td>{row.recipient_mask}</td>
                    <td>{row.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
