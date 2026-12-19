import { redirect } from 'next/navigation';
import MembershipCharts from '../../../components/MembershipCharts';
import { canReadStats } from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import { listMembershipEvents } from '../../../lib/members';
import { listJoinUsage, summarizeJoinUsage } from '../../../lib/join-usage.mjs';
import { membershipStats } from '../../../lib/membership-stats';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Statistik · Schulverein Gymnasium Heidberg',
};

export default async function StatisticsPage() {
  const user = await boardUser();
  if (!user || !canReadStats(user)) redirect('/');
  const stats = membershipStats(await listMembershipEvents());
  const usage = summarizeJoinUsage(await listJoinUsage());

  return (
    <>
      <p className="mb-1">Aufrufe der Beitrittsseite seit 19.12.2026</p>
      <p className="mb-2">
        Die Beitrittsseite kann nur in Deutschland verwendet werden. Nutzer aus anderen Ländern
        erhalten eine entsprechende Meldung.
      </p>
      <div className="table-responsive mb-3">
        <table className="table table-sm table-striped bg-white mb-0">
          <thead>
            <tr>
              <th>Zeitraum</th>
              <th>Aufrufe</th>
              <th>Plakat</th>
              <th>Flyer</th>
            </tr>
          </thead>
          <tbody>
            {usage.periods.map((period) => (
              <tr key={period.label}>
                <td>{period.label}</td>
                <td>{period.seite}</td>
                <td>{period.plakat}</td>
                <td>{period.flyer}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {usage.languages.length ? (
        <div className="table-responsive mb-3">
          <table className="table table-sm table-striped bg-white mb-0">
            <caption className="caption-top text-body">Aufrufe nach Sprache</caption>
            <thead>
              <tr>
                <th>Sprache</th>
                <th>Aufrufe</th>
              </tr>
            </thead>
            <tbody>
              {usage.languages.map((row) => (
                <tr key={row.id}>
                  <td>{row.label}</td>
                  <td>{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {usage.countries.length ? (
        <div className="table-responsive mb-3">
          <table className="table table-sm table-striped bg-white mb-0">
            <caption className="caption-top text-body">Aufrufe nach Land</caption>
            <thead>
              <tr>
                <th>Land</th>
                <th>Aufrufe</th>
              </tr>
            </thead>
            <tbody>
              {usage.countries.map((row) => (
                <tr key={row.id}>
                  <td>{row.label}</td>
                  <td>{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {usage.downloads.length ? (
        <div className="table-responsive mb-4">
          <table className="table table-sm table-striped bg-white mb-0">
            <caption className="caption-top text-body">Downloads nach Sprache</caption>
            <thead>
              <tr>
                <th>Sprache</th>
                <th>Plakat</th>
                <th>Flyer</th>
              </tr>
            </thead>
            <tbody>
              {usage.downloads.map((row) => (
                <tr key={row.id}>
                  <td>{row.label}</td>
                  <td>{row.plakat}</td>
                  <td>{row.flyer}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className="mb-3">
        Austritte werden erst ab Einführung der Mitgliederverwaltung in dieser App am 30.11.2026
        gezählt.
      </p>
      <MembershipCharts years={stats.years} />
      <div className="table-responsive mb-3">
        <table className="table table-sm table-striped bg-white mb-0">
          <caption className="caption-top text-body">Eintritte und Austritte nach Zeitraum</caption>
          <thead>
            <tr>
              <th>Zeitraum</th>
              <th>Eintritte</th>
              <th>Austritte</th>
            </tr>
          </thead>
          <tbody>
            {stats.periods.map((period) => (
              <tr key={period.label}>
                <td>{period.label}</td>
                <td>{period.added}</td>
                <td>{period.left}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-responsive mb-4">
        <table className="table table-sm table-striped bg-white mb-2">
          <caption className="caption-top text-body">Mitgliederentwicklung nach Jahr</caption>
          <thead>
            <tr>
              <th>Jahr</th>
              <th className="text-center">Neue Mitglieder</th>
              <th>Austritte</th>
              <th>Bestand zum Jahresende</th>
            </tr>
          </thead>
          <tbody>
            {stats.years.map((row) => (
              <tr key={row.year}>
                <td>{row.year}</td>
                <td className="text-center">{row.added}</td>
                <td>{row.left}</td>
                <td>{row.stock}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
