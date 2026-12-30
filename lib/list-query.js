const filters = new Set(['offen', 'abgeschlossen', 'genehmigt']);

export function cleanFilter(value) {
  return filters.has(value) ? value : '';
}

export function documentSort(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'desc' ? 'desc' : 'asc';
}

export function documentColumn(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'datum' ? 'datum' : 'name';
}

export function documentDay(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  return text;
}

export function documentsHref({ sort = 'asc', column = 'name', hinweis = '', vorschau = 0 } = {}) {
  const params = new URLSearchParams();
  if (documentColumn(column) === 'datum') params.set('spalte', 'datum');
  if (documentSort(sort) === 'desc') params.set('sort', 'desc');
  if (hinweis) params.set('hinweis', hinweis);
  const previewId = Number(vorschau);
  if (Number.isInteger(previewId) && previewId > 0) params.set('vorschau', String(previewId));
  const query = params.toString();
  return query ? `/dokumente?${query}` : '/dokumente';
}

export function compareDocuments(left, right, sort, column = 'name') {
  const direction = sort === 'desc' ? -1 : 1;
  if (documentColumn(column) === 'datum') {
    const byDate = String(left.date ?? '').localeCompare(String(right.date ?? ''));
    if (byDate !== 0) return byDate * direction;
  }
  const byName = String(left.name ?? '').localeCompare(String(right.name ?? ''), 'de', {
    sensitivity: 'base',
    numeric: true,
  });
  if (byName !== 0) return byName * direction;
  return (Number(left.id) - Number(right.id)) * direction;
}

export function boardHref({
  sort = 'desc',
  filter = '',
  hinweis = '',
  edit = '',
  anzahl = 0,
} = {}) {
  const params = new URLSearchParams();
  if (sort === 'asc') params.set('sort', 'asc');
  if (cleanFilter(filter)) params.set('filter', cleanFilter(filter));
  if (hinweis) params.set('hinweis', hinweis);
  if (edit) params.set('edit', String(edit));
  const count = Number(anzahl);
  if (Number.isInteger(count) && count > 10) params.set('anzahl', String(count));
  const query = params.toString();
  return query ? `/?${query}` : '/';
}

export function closedLimit(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 10) return 10;
  return Math.min(count, 1000);
}

export function limitClosed(applications, limit, { sort = 'desc', filter = '', closedTotal } = {}) {
  const visible = closedLimit(limit);
  const closed = applications.filter((application) => application.voting_closed);
  const closedSize = filter === 'offen' ? closed.length : (closedTotal ?? closed.length);
  const keep = new Set(
    closed
      .slice()
      .sort((left, right) => {
        if (left.application_date !== right.application_date) {
          return left.application_date < right.application_date ? 1 : -1;
        }
        return right.id - left.id;
      })
      .slice(0, visible)
      .map((application) => application.id)
  );
  const next = closedLimit(visible + 10);
  return {
    applications: applications.filter(
      (application) => !application.voting_closed || keep.has(application.id)
    ),
    moreHref:
      closedSize > visible && next > visible ? boardHref({ sort, filter, anzahl: next }) : '',
  };
}
