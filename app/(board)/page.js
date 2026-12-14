import { redirect } from 'next/navigation';
import Board from '../../components/Board';
import { canCloseVoting, canReadApplications, openBoardPath } from '../../lib/access';
import { boardUser } from '../../lib/auth';
import { loadBoard } from '../../lib/board';
import { cleanFilter, closedLimit } from '../../lib/list-query';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function HomeScreen({ searchParams }) {
  const params = await searchParams;
  const hinweis = Array.isArray(params.hinweis) ? params.hinweis[0] : params.hinweis;
  const sort = params.sort === 'asc' ? 'asc' : 'desc';
  const filter = cleanFilter(Array.isArray(params.filter) ? params.filter[0] : params.filter);
  const edit = Number(Array.isArray(params.edit) ? params.edit[0] : params.edit);
  const editId = Number.isInteger(edit) && edit > 0 ? edit : null;
  const requested = Array.isArray(params.anzahl) ? params.anzahl[0] : params.anzahl;
  const closedCount = closedLimit(requested);
  const user = await boardUser();

  if (!user) {
    return (
      <div className="alert alert-warning" role="status">
        Da stimmt etwas nicht... nutze für die Anmeldung den persönlichen Link, der dir zugesendet
        wurde.
      </div>
    );
  }

  if (!canReadApplications(user)) {
    const next = openBoardPath(user);
    if (next) redirect(next);
    return <p className="text-secondary">Für dieses Konto ist kein Bereich freigeschaltet.</p>;
  }

  const data = await loadBoard(sort, { closedCount, revealPayment: canCloseVoting(user) });
  return (
    <Board
      user={user}
      data={data}
      hinweis={hinweis}
      sort={sort}
      filter={filter}
      editId={editId}
      closedCount={closedCount}
      closedTotal={data.closedTotal}
    />
  );
}

export default function Page({ searchParams }) {
  return <HomeScreen searchParams={searchParams} />;
}
