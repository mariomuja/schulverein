import Link from 'next/link';
import { documentsHref } from '../lib/list-query';

export default function DocumentSort({ sort = 'asc', column = 'name', active = column }) {
  const key = column === 'datum' ? 'datum' : 'name';
  const selected = active === key;
  const descending = selected && sort === 'desc';
  const title = key === 'datum' ? 'Datum' : 'Name';
  const label = !selected
    ? key === 'datum'
      ? 'Nach Datum sortieren, älteste zuerst.'
      : 'Nach Name sortieren, A zuerst.'
    : key === 'datum'
      ? descending
        ? 'Datum absteigend, jüngste zuerst. Auf aufsteigend umschalten.'
        : 'Datum aufsteigend, älteste zuerst. Auf absteigend umschalten.'
      : descending
        ? 'Name absteigend, Z zuerst. Auf aufsteigend umschalten.'
        : 'Name aufsteigend, A zuerst. Auf absteigend umschalten.';

  return (
    <Link
      href={documentsHref({ sort: selected && !descending ? 'desc' : 'asc', column: key })}
      className="date-sort"
      aria-label={label}
    >
      {title}
      {selected ? <span aria-hidden="true">{descending ? '↓' : '↑'}</span> : null}
    </Link>
  );
}
