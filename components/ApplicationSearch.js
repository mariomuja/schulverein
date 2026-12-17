'use client';

import { createContext, useContext, useMemo, useState } from 'react';
import Link from 'next/link';
import { statusSentence } from '../lib/decision';
import { limitClosed } from '../lib/list-query';
import { formatEuro, formatGermanDate } from '../lib/money';
import { givenName } from '../lib/names';
import ApplicationCards from './ApplicationCards';
import ApplicationsTable from './ApplicationsTable';

function fold(value) {
  return String(value ?? '')
    .toLocaleLowerCase('de')
    .replaceAll('ä', 'a')
    .replaceAll('ö', 'o')
    .replaceAll('ü', 'u')
    .replaceAll('ß', 'ss');
}

function applicationSearchText(application) {
  const cents = Number(application.amount_cents);
  const amount = Number.isFinite(cents) ? formatEuro(cents) : '';
  const votes = (application.voters ?? []).flatMap((voter) => {
    const decision = application.votes?.[voter.id];
    return [
      voter.name,
      givenName(voter.name),
      voter.role_label,
      decision === 'yes' ? 'ja' : decision === 'no' ? 'nein' : '',
    ];
  });
  return [
    formatGermanDate(application.application_date),
    application.application_date,
    application.applicant,
    application.purpose,
    amount,
    amount.replace(/\./g, ''),
    Number.isFinite(cents) ? String(cents) : '',
    ...(application.files ?? []).map((file) => file.name),
    ...votes,
    application.payment_holder,
    application.payment_iban,
    statusSentence(application),
    application.sealedByName,
    application.voting_closed ? 'abgeschlossen' : 'offen',
    application.approved ? 'genehmigt' : '',
  ].join(' ');
}

function matchesQuery(application, query) {
  const tokens = fold(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const haystack = fold(applicationSearchText(application));
  return tokens.every((token) => haystack.includes(token));
}

function applicationYear(application) {
  const raw = String(application.application_date ?? '').slice(0, 4);
  const year = Number(raw);
  return Number.isFinite(year) ? year : null;
}

const SearchContext = createContext(null);

export function ApplicationYearFilters() {
  const search = useContext(SearchContext);
  if (!search?.years?.length) return null;
  return (
    <div
      className="board-year-filters d-flex flex-wrap gap-2"
      role="group"
      aria-label="Förderanträge nach Jahr filtern"
    >
      {search.years.map((year) => {
        const active = search.year === year;
        return (
          <button
            key={year}
            type="button"
            className={`btn btn-sm ${active ? 'btn-secondary' : 'btn-outline-secondary'}`}
            aria-pressed={active}
            onClick={() => search.setYear(active ? null : year)}
          >
            {year}
          </button>
        );
      })}
    </div>
  );
}

export function ApplicationSearchField() {
  const search = useContext(SearchContext);
  return (
    <div className="board-search">
      <label className="visually-hidden" htmlFor="application-search">
        Suchen
      </label>
      <input
        id="application-search"
        className="form-control application-search"
        type="search"
        value={search.query}
        onChange={(event) => search.setQuery(event.target.value)}
        placeholder="Suchen"
        autoComplete="off"
      />
    </div>
  );
}

export default function ApplicationSearch({
  applications,
  writers,
  user,
  sort,
  filter,
  editId = null,
  closedCount = 10,
  closedTotal,
  children,
}) {
  const [query, setQuery] = useState('');
  const [year, setYear] = useState(null);
  const years = useMemo(() => {
    const found = new Set();
    for (const application of applications) {
      const value = applicationYear(application);
      if (value != null) found.add(value);
    }
    return [...found].sort((left, right) => right - left);
  }, [applications]);
  const searching = query.trim() !== '' || year != null;
  const visible = useMemo(() => {
    const matched = applications.filter((application) => {
      if (year != null && applicationYear(application) !== year) return false;
      return matchesQuery(application, query);
    });
    if (searching) return { applications: matched, moreHref: '' };
    return limitClosed(matched, closedCount, { sort, filter, closedTotal });
  }, [applications, query, year, searching, closedCount, sort, filter, closedTotal]);

  return (
    <SearchContext.Provider value={{ query, setQuery, year, setYear, years }}>
      {children}
      {visible.applications.length === 0 ? (
        <p className="text-secondary">
          {searching
            ? 'Keine Förderanträge für diese Suche.'
            : 'Keine Förderanträge in dieser Ansicht.'}
        </p>
      ) : (
        <>
          <div className="d-none d-xl-block">
            <ApplicationsTable
              applications={visible.applications}
              writers={writers}
              user={user}
              sort={sort}
              filter={filter}
              editId={editId}
            />
          </div>
          <div className="d-xl-none">
            <ApplicationCards
              applications={visible.applications}
              user={user}
              sort={sort}
              filter={filter}
              editId={editId}
            />
          </div>
          {visible.moreHref ? (
            <p className="mb-0 mt-2">
              <Link href={visible.moreHref}>Weitere Anträge laden</Link>
            </p>
          ) : null}
        </>
      )}
    </SearchContext.Provider>
  );
}
