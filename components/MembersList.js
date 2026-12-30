'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Dialog from './Dialog';
import { createPortal } from 'react-dom';
import { useFormStatus } from 'react-dom';
import { useRouter } from 'next/navigation';
import MailAddressLink from './MailAddressLink';
import {
  attachMandatePhoto,
  deleteMember,
  resendMandateLink,
  restoreMember,
} from '../app/actions/members';
import FieldHelp from './FieldHelp';
import { FilePreview } from './StoredFiles';
import { formatEuro } from '../lib/money';
import { cropMandatePhotoFile } from '../lib/mandate-photo-crop.mjs';
import { filingName, listedAccountHolder } from '../lib/names';

const unconfirmedHelp =
  'Unbestätigte Mitglieder haben das Beitrittsformular ausgefüllt und abgesendet aber ihre eMail-Adresse und das Lastschriftmandat noch nicht bestätigt. Hierzu wurde eine Mail mit einem 2 Tage gültigen Link an den Interessenten gesendet.';

const columns = [
  { key: 'number', label: 'Nr.', className: 'col-number' },
  { key: 'name', label: 'Name', className: 'col-name' },
  { key: 'joined', label: 'Eintritt', className: 'col-joined' },
  { key: 'email', label: 'E-Mail', className: 'col-email' },
  { key: 'contribution', label: 'Beitrag', className: 'col-contribution' },
];

const storageKey = 'schulverein-member-column-widths';
const minColumn = 72;

function editHref(letter, id) {
  const params = new URLSearchParams();
  if (letter) params.set('buchstabe', letter);
  params.set('bearbeiten', String(id));
  return `/mitglieder?${params}`;
}

function entryDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) return '—';
  const [year, month, day] = value.split('-');
  return `${day}.${month}.${year}`;
}

function person(member) {
  if (member.unreadable) return 'Nicht lesbar';
  const holder = listedAccountHolder(member.accountHolder);
  if (holder) return holder;
  return [member.familyName, member.givenName].filter(Boolean).join(', ');
}

function fold(value) {
  return String(value ?? '')
    .toLocaleLowerCase('de')
    .replaceAll('ä', 'a')
    .replaceAll('ö', 'o')
    .replaceAll('ü', 'u')
    .replaceAll('ß', 'ss');
}

function statusNote(member) {
  if (member.pending) return 'noch nicht bestätigt';
  if (member.draft) return 'eMail-Adresse noch nicht bestätigt';
  return '';
}

function canOpenMember(member, canEdit) {
  return canEdit && !member.unreadable && !member.pending;
}

function searchText(member) {
  const amount = member.contributionCents ? formatEuro(member.contributionCents) : '';
  return [
    person(member),
    member.memberNumber,
    entryDate(member.joinedOn),
    member.joinedOn,
    member.email,
    statusNote(member),
    member.confirmationNote,
    amount,
    amount.replace(/\./g, ''),
  ].join(' ');
}

function joinedValue(member) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(member.joinedOn ?? '')) ? member.joinedOn : '';
}

function compareRows(left, right, sort) {
  if (left.unreadable || right.unreadable)
    return Number(Boolean(left.unreadable)) - Number(Boolean(right.unreadable));
  let result = 0;
  if (sort.key === 'number') {
    const leftNumber = Number(String(left.memberNumber ?? '').trim());
    const rightNumber = Number(String(right.memberNumber ?? '').trim());
    const leftOk = String(left.memberNumber ?? '').trim() !== '' && Number.isInteger(leftNumber);
    const rightOk = String(right.memberNumber ?? '').trim() !== '' && Number.isInteger(rightNumber);
    if (!leftOk || !rightOk) return leftOk ? -1 : rightOk ? 1 : 0;
    result = leftNumber - rightNumber;
  } else if (sort.key === 'joined') {
    const leftDate = joinedValue(left);
    const rightDate = joinedValue(right);
    if (!leftDate || !rightDate) return leftDate ? -1 : rightDate ? 1 : 0;
    result = leftDate.localeCompare(rightDate);
  } else if (sort.key === 'email') {
    result = fold(left.email).localeCompare(fold(right.email), 'de');
  } else if (sort.key === 'contribution') {
    result = (left.contributionCents ?? 0) - (right.contributionCents ?? 0);
  } else {
    result = fold(filingName(left)).localeCompare(fold(filingName(right)), 'de');
    if (!result) result = fold(left.givenName).localeCompare(fold(right.givenName), 'de');
  }
  if (sort.key === 'joined') return sort.dir === 'asc' ? result : -result;
  return sort.dir === 'asc' ? result : -result;
}

function openEdit(event, router, href) {
  if (event.target.closest('.member-delete, .member-unconfirmed-help, .member-mandate')) return;
  if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
  if (event.key === ' ') event.preventDefault();
  router.push(href, { scroll: false });
}

function needsFreshLink(member) {
  return Boolean(member.pending || member.draft);
}

function ResendLinkTrigger({ compact = false, onAsk, member }) {
  return (
    <div
      className={compact ? 'mt-3' : 'mt-2'}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <button
        className={`btn btn-outline-primary btn-sm${compact ? ' resend-link-compact' : ''}`}
        type="button"
        onClick={() => onAsk(member)}
      >
        Bestätigungslink erneut versenden
      </button>
    </div>
  );
}

function ResendSubmit() {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary" type="submit" disabled={pending} aria-busy={pending}>
      Senden
    </button>
  );
}

function MandateLink({ member }) {
  return (
    <a
      className="member-mandate"
      href={`/mitglieder/mandat/${member.id}`}
      aria-label="Mandat als PDF herunterladen"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      Mandat
    </a>
  );
}

function MandateButton({ member, onAsk, label }) {
  return (
    <button
      type="button"
      className="member-mandate"
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onAsk(member);
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      Mandat
    </button>
  );
}

function MandateControl({ member, canEdit, onAttach, onPreview }) {
  if (member.pending || member.draft || member.unreadable) return null;
  if (member.mandateProof) return <MandateLink member={member} />;
  if (member.mandatePhoto) {
    return <MandateButton member={member} onAsk={onPreview} label="Mandat ansehen" />;
  }
  return (
    <MandateButton
      member={member}
      onAsk={onAttach}
      label={canEdit ? 'Beitrittserklärung anfügen' : 'Mandat fehlt'}
    />
  );
}

function DeleteButton({ member, onAsk }) {
  return (
    <button
      type="button"
      className="member-delete"
      aria-label={`${person(member)} löschen`}
      onClick={(event) => {
        event.stopPropagation();
        onAsk(member);
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <i className="bi bi-x-lg" aria-hidden="true" />
    </button>
  );
}

function readWidths(key, count) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '');
    if (!Array.isArray(saved) || saved.length !== count) return null;
    if (!saved.every((value) => typeof value === 'number' && value > 0)) return null;
    return saved;
  } catch {
    return null;
  }
}

function headerFloor(header) {
  const marked = Number(header.dataset.floor);
  if (marked) return marked;
  const style = getComputedStyle(header);
  const extra =
    parseFloat(style.paddingLeft) +
    parseFloat(style.paddingRight) +
    parseFloat(style.borderLeftWidth) +
    parseFloat(style.borderRightWidth);
  const label = header.querySelector('.member-sort-label');
  const widest = label ? label.getBoundingClientRect().width : 0;
  return Math.max(minColumn, Math.ceil(widest + extra + 18));
}

function deletedLabel(member) {
  if (member.unreadable) return 'Nicht lesbar';
  return person(member) || 'Ohne Namen';
}

export default function MembersList({
  members,
  deletedMembers = [],
  letter,
  canEdit = false,
  canMandate = false,
}) {
  const router = useRouter();
  const wrapRef = useRef(null);
  const tableRef = useRef(null);
  const lineRefs = useRef([]);
  const resizingRef = useRef(false);
  const confirmTitleId = useId();
  const sendExitId = useId();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [selectedDeleted, setSelectedDeleted] = useState('');
  const [pendingRestore, setPendingRestore] = useState(null);
  const [pendingResend, setPendingResend] = useState(null);
  const [pendingAttach, setPendingAttach] = useState(null);
  const [pendingPreview, setPendingPreview] = useState(null);
  const resendTitleId = useId();
  const attachTitleId = useId();
  const photoFieldId = useId();
  const cameraFieldId = useId();
  const libraryFieldId = useId();
  const [photoName, setPhotoName] = useState('');
  const [photoMissing, setPhotoMissing] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const cropJob = useRef(Promise.resolve(null));
  const cropReady = useRef(true);
  const cropGeneration = useRef(0);

  function closeAttach() {
    cropGeneration.current += 1;
    cropJob.current = Promise.resolve(null);
    cropReady.current = true;
    setPendingAttach(null);
    setPhotoName('');
    setPhotoMissing(false);
    setPhotoBusy(false);
  }

  function assignPhoto(input, file) {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    try {
      input.files = transfer.files;
    } catch {
      Object.defineProperty(input, 'files', { configurable: true, value: transfer.files });
    }
  }

  function applyCroppedPhoto(generation, input, file) {
    if (cropGeneration.current !== generation || !input.isConnected) return file;
    assignPhoto(input, file);
    setPhotoName(file.name);
    setPhotoBusy(false);
    cropReady.current = true;
    return file;
  }

  function pickPhoto(event) {
    const input = event.currentTarget;
    for (const other of input.form.querySelectorAll('input[name="photo"]')) {
      if (other !== input) other.value = '';
    }
    const file = input.files?.[0];
    setPhotoName(file?.name ?? '');
    if (!file) {
      cropGeneration.current += 1;
      cropJob.current = Promise.resolve(null);
      cropReady.current = true;
      setPhotoBusy(false);
      return;
    }
    const generation = cropGeneration.current + 1;
    cropGeneration.current = generation;
    setPhotoMissing(false);
    setPhotoBusy(true);
    cropReady.current = false;
    let pending;
    try {
      pending = Promise.resolve(cropMandatePhotoFile(file));
    } catch {
      pending = Promise.resolve(file);
    }
    const job = pending.then(
      (cropped) => applyCroppedPhoto(generation, input, cropped || file),
      () => applyCroppedPhoto(generation, input, file)
    );
    cropJob.current = job;
  }

  async function submitAttach(event) {
    const form = event.currentTarget;
    const ready = [...form.querySelectorAll('input[name="photo"]')].some(
      (input) => input.files && input.files.length > 0
    );
    if (!ready) {
      event.preventDefault();
      setPhotoMissing(true);
      return;
    }
    if (cropReady.current) return;
    event.preventDefault();
    await cropJob.current;
    cropReady.current = true;
    form.requestSubmit();
  }
  const widthCount = columns.length + (canEdit ? 1 : 0);
  const widthKey = canEdit ? storageKey : `${storageKey}-read`;

  const rows = useMemo(() => {
    const tokens = fold(query).split(/\s+/).filter(Boolean);
    const matched = members.filter((member) => {
      if (tokens.length === 0) return true;
      const haystack = fold(searchText(member));
      return tokens.every((token) => haystack.includes(token));
    });
    if (!sort) return matched;
    return matched.slice().sort((left, right) => compareRows(left, right, sort));
  }, [members, query, sort]);

  useEffect(() => {
    const table = tableRef.current;
    const wrap = wrapRef.current;
    if (!table || !wrap) return;

    function placeLines() {
      const wrapLeft = wrap.getBoundingClientRect().left;
      const height = table.getBoundingClientRect().height;
      const headers = [...table.querySelectorAll('thead th')];
      headers.slice(0, -1).forEach((header, index) => {
        const line = lineRefs.current[index];
        if (!line) return;
        line.style.left = `${header.getBoundingClientRect().right - wrapLeft - 4}px`;
        line.style.height = `${height}px`;
      });
    }

    function applyPercents(percents) {
      const elements = [...table.querySelectorAll('col')];
      percents.forEach((percent, index) => {
        if (elements[index]) elements[index].style.width = `${percent}%`;
      });
      placeLines();
    }

    const saved = readWidths(widthKey, widthCount);
    if (saved) applyPercents(saved);
    placeLines();

    const observer = new ResizeObserver(() => {
      if (resizingRef.current) return;
      placeLines();
    });
    observer.observe(table);
    window.addEventListener('resize', placeLines);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', placeLines);
    };
  }, [rows, canEdit, widthKey, widthCount]);

  const chosenDeleted =
    deletedMembers.find((member) => String(member.id) === selectedDeleted) ?? null;

  function toggleSort(key) {
    setSort((current) => {
      if (!current || current.key !== key) return { key, dir: 'asc' };
      return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
    });
  }

  function startResize(event, index) {
    if (event.button !== 0) return;
    const table = tableRef.current;
    const wrap = wrapRef.current;
    const line = event.currentTarget;
    if (!table || !wrap) return;

    event.preventDefault();
    try {
      line.setPointerCapture(event.pointerId);
    } catch {
      // Manche Browser verweigern die Pointer-Capture für dieses Ereignis.
    }
    line.classList.add('is-active');
    document.body.classList.add('is-resizing-columns');
    resizingRef.current = true;

    const elements = [...table.querySelectorAll('col')];
    const headers = [...table.querySelectorAll('thead th')];
    const start = headers.map((header) => header.getBoundingClientRect().width);
    const startX = event.clientX;
    const floors = headers.map((header) => headerFloor(header));

    function apply(widths) {
      const total = widths.reduce((sum, width) => sum + width, 0);
      const percents = widths.map((width) => (width / total) * 100);
      percents.forEach((percent, column) => {
        elements[column].style.width = `${percent}%`;
      });
      const wrapLeft = wrap.getBoundingClientRect().left;
      const height = table.getBoundingClientRect().height;
      const nextHeaders = [...table.querySelectorAll('thead th')];
      nextHeaders.slice(0, -1).forEach((header, lineIndex) => {
        const handle = lineRefs.current[lineIndex];
        if (!handle) return;
        handle.style.left = `${header.getBoundingClientRect().right - wrapLeft - 4}px`;
        handle.style.height = `${height}px`;
      });
      return percents;
    }

    function onMove(moveEvent) {
      if (moveEvent.pointerId !== event.pointerId) return;
      let left = start[index] + (moveEvent.clientX - startX);
      let right = start[index + 1] - (moveEvent.clientX - startX);
      if (left < floors[index]) {
        right -= floors[index] - left;
        left = floors[index];
      }
      if (right < floors[index + 1]) {
        left -= floors[index + 1] - right;
        right = floors[index + 1];
      }
      const next = start.slice();
      next[index] = left;
      next[index + 1] = right;
      apply(next);
    }

    function onUp(upEvent) {
      if (upEvent.pointerId !== event.pointerId) return;
      line.classList.remove('is-active');
      document.body.classList.remove('is-resizing-columns');
      resizingRef.current = false;
      line.removeEventListener('pointermove', onMove);
      line.removeEventListener('pointerup', onUp);
      line.removeEventListener('pointercancel', onUp);
      const percents = apply(headers.map((header) => header.getBoundingClientRect().width));
      localStorage.setItem(widthKey, JSON.stringify(percents));
    }

    line.addEventListener('pointermove', onMove);
    line.addEventListener('pointerup', onUp);
    line.addEventListener('pointercancel', onUp);
  }

  return (
    <>
      <div className="mb-3">
        <label className="visually-hidden" htmlFor="member-search">
          Suchen
        </label>
        <input
          id="member-search"
          className="form-control member-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Suchen"
          autoComplete="off"
        />
      </div>
      {rows.length === 0 ? (
        <p className="text-secondary mb-0">
          {query.trim()
            ? 'Keine Mitglieder für diese Suche.'
            : 'Keine Mitglieder für diesen Anfangsbuchstaben.'}
        </p>
      ) : (
        <>
          <div className="d-xl-none">
            <div className="row g-3">
              {rows.map((member) => {
                const href = editHref(letter, member.id);
                const note = statusNote(member);
                const open = canOpenMember(member, canEdit);
                const shownAsButton = canEdit && !member.pending;
                return (
                  <div className="col-12 col-md-6" key={member.id}>
                    <article
                      className={`card h-100${shownAsButton ? ' member-row' : ''}`}
                      role={shownAsButton ? 'button' : undefined}
                      tabIndex={open ? 0 : undefined}
                      aria-label={shownAsButton ? `${person(member)} ändern` : undefined}
                      aria-disabled={canEdit && member.unreadable ? true : undefined}
                      onClick={(event) => {
                        if (open) openEdit(event, router, href);
                      }}
                      onKeyDown={(event) => {
                        if (open) openEdit(event, router, href);
                      }}
                    >
                      <div className="card-body member-card-body">
                        {canEdit ? <DeleteButton member={member} onAsk={setPendingDelete} /> : null}
                        {canMandate ? (
                          <MandateControl
                            member={member}
                            canEdit={canEdit}
                            onAttach={setPendingAttach}
                            onPreview={setPendingPreview}
                          />
                        ) : null}
                        <h2
                          className={`h6 ${note ? 'mb-1' : 'mb-3'} d-flex align-items-center gap-2 flex-wrap`}
                        >
                          <span>{person(member)}</span>
                          {needsFreshLink(member) ? (
                            <span
                              className="member-unconfirmed-help"
                              onClick={(event) => event.stopPropagation()}
                              onKeyDown={(event) => event.stopPropagation()}
                            >
                              <FieldHelp
                                label="Hinweis zu unbestätigten Mitgliedern"
                                text={unconfirmedHelp}
                              />
                            </span>
                          ) : null}
                        </h2>
                        {note ? <p className="small text-warning mb-3">{note}</p> : null}
                        <dl className="member-fields mb-0 small">
                          <dt>Nr.</dt>
                          <dd>{member.memberNumber || '—'}</dd>
                          <dt>Eintritt</dt>
                          <dd>{entryDate(member.joinedOn)}</dd>
                          <dt>E-Mail</dt>
                          <dd className="text-break">
                            {member.email ? (
                              <MailAddressLink
                                address={member.email}
                                className="member-mail-link"
                              />
                            ) : (
                              '—'
                            )}
                            {member.confirmationNote ? (
                              <div className="text-warning">{member.confirmationNote}</div>
                            ) : null}
                          </dd>
                          <dt>Beitrag</dt>
                          <dd>
                            {member.contributionCents
                              ? `${formatEuro(member.contributionCents)} €`
                              : '—'}
                          </dd>
                        </dl>
                        {canEdit && needsFreshLink(member) ? (
                          <ResendLinkTrigger member={member} compact onAsk={setPendingResend} />
                        ) : null}
                      </div>
                    </article>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="d-none d-xl-block table-responsive">
            <div className="table-resize-wrap" ref={wrapRef}>
              <table
                className="table table-striped table-hover align-middle bg-white member-table mb-0"
                ref={tableRef}
              >
                <colgroup>
                  {columns.map((column) => (
                    <col className={column.className} key={column.key} />
                  ))}
                  {canEdit ? <col className="col-delete" /> : null}
                </colgroup>
                <thead>
                  <tr>
                    {columns.map((column) => {
                      const active = sort?.key === column.key;
                      const dir = active ? sort.dir : 'asc';
                      return (
                        <th
                          key={column.key}
                          aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                        >
                          <button
                            type="button"
                            className="member-sort"
                            onClick={() => toggleSort(column.key)}
                            aria-label={
                              active && dir === 'asc'
                                ? `${column.label} absteigend sortieren`
                                : `${column.label} aufsteigend sortieren`
                            }
                          >
                            <span className="member-sort-label">{column.label}</span>
                            {active ? (
                              <span aria-hidden="true">{dir === 'asc' ? '↑' : '↓'}</span>
                            ) : null}
                          </button>
                        </th>
                      );
                    })}
                    {canEdit ? (
                      <th className="member-delete-col" data-floor="44" aria-label="Löschen" />
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((member) => {
                    const href = editHref(letter, member.id);
                    const note = statusNote(member);
                    const open = canOpenMember(member, canEdit);
                    const shownAsButton = canEdit && !member.pending;
                    return (
                      <tr
                        key={member.id}
                        className={shownAsButton ? 'member-row' : undefined}
                        role={shownAsButton ? 'button' : undefined}
                        tabIndex={open ? 0 : undefined}
                        aria-label={shownAsButton ? `${person(member)} ändern` : undefined}
                        aria-disabled={canEdit && member.unreadable ? true : undefined}
                        onClick={(event) => {
                          if (open) openEdit(event, router, href);
                        }}
                        onKeyDown={(event) => {
                          if (open) openEdit(event, router, href);
                        }}
                      >
                        <td>{member.memberNumber || '—'}</td>
                        <td className="fw-semibold">
                          <span className="d-inline-flex align-items-center gap-2 flex-wrap">
                            <span>{person(member)}</span>
                            {canMandate ? (
                              <MandateControl
                                member={member}
                                canEdit={canEdit}
                                onAttach={setPendingAttach}
                                onPreview={setPendingPreview}
                              />
                            ) : null}
                            {needsFreshLink(member) ? (
                              <span
                                className="member-unconfirmed-help"
                                onClick={(event) => event.stopPropagation()}
                                onKeyDown={(event) => event.stopPropagation()}
                              >
                                <FieldHelp
                                  label="Hinweis zu unbestätigten Mitgliedern"
                                  text={unconfirmedHelp}
                                />
                              </span>
                            ) : null}
                          </span>
                          {note ? <div className="small fw-normal text-warning">{note}</div> : null}
                          {canEdit && needsFreshLink(member) ? (
                            <ResendLinkTrigger member={member} onAsk={setPendingResend} />
                          ) : null}
                        </td>
                        <td>{entryDate(member.joinedOn)}</td>
                        <td>
                          {member.email ? (
                            <MailAddressLink address={member.email} className="member-mail-link" />
                          ) : (
                            '—'
                          )}
                          {member.confirmationNote ? (
                            <div className="small text-warning">{member.confirmationNote}</div>
                          ) : null}
                        </td>
                        <td>
                          {member.contributionCents
                            ? `${formatEuro(member.contributionCents)} €`
                            : '—'}
                        </td>
                        {canEdit ? (
                          <td className="member-delete-col">
                            <DeleteButton member={member} onAsk={setPendingDelete} />
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {(canEdit ? columns : columns.slice(0, -1)).map((column, index) => (
                <div
                  key={column.key}
                  className="col-line"
                  role="separator"
                  aria-orientation="vertical"
                  aria-label={
                    columns[index + 1]
                      ? `Breite zwischen ${column.label} und ${columns[index + 1].label} ändern`
                      : 'Breite der letzten Spalte ändern'
                  }
                  ref={(node) => {
                    lineRefs.current[index] = node;
                  }}
                  onPointerDown={(event) => startResize(event, index)}
                />
              ))}
            </div>
          </div>
        </>
      )}
      {canEdit ? (
        <div className="deleted-members-bar d-flex flex-column flex-xl-row align-items-xl-center gap-2 mt-3 mb-0">
          <label className="form-label small mb-0 text-nowrap" htmlFor="deleted-members">
            Gelöschte Mitglieder
          </label>
          <select
            id="deleted-members"
            className="form-select form-select-sm deleted-members-select"
            value={
              deletedMembers.some((member) => String(member.id) === selectedDeleted)
                ? selectedDeleted
                : ''
            }
            onChange={(event) => setSelectedDeleted(event.target.value)}
            disabled={deletedMembers.length === 0}
          >
            <option value="">
              {deletedMembers.length === 0 ? 'Keine gelöschten Mitglieder' : 'Bitte wählen'}
            </option>
            {deletedMembers.map((member) => (
              <option key={member.id} value={member.id}>
                {deletedLabel(member)}
              </option>
            ))}
          </select>
          {deletedMembers.length > 0 ? (
            <button
              className="btn btn-outline-primary btn-sm text-nowrap"
              type="button"
              disabled={!chosenDeleted}
              onClick={() => setPendingRestore(chosenDeleted)}
            >
              Löschen rückgängig
            </button>
          ) : null}
        </div>
      ) : null}
      {pendingDelete
        ? createPortal(
            <>
              <Dialog
                onClose={() => setPendingDelete(null)}
                titleId={confirmTitleId}
                className="modal-dialog modal-dialog-centered"
                backdropClassName="member-delete-backdrop"
                modalClassName="member-delete-modal"
              >
                <form action={deleteMember} className="modal-content">
                  <input type="hidden" name="memberId" value={pendingDelete.id} />
                  <input type="hidden" name="letter" value={letter} />
                  <div className="modal-header">
                    <h2 className="modal-title h5" id={confirmTitleId}>
                      Mitglied löschen
                    </h2>
                    <button
                      className="btn-close"
                      type="button"
                      aria-label="Schließen"
                      onClick={() => setPendingDelete(null)}
                    />
                  </div>
                  <div className="modal-body">
                    <p>
                      {person(pendingDelete)} wirklich löschen? Das Mitglied verschwindet aus der
                      Liste und aus den Exporten.
                    </p>
                    {needsFreshLink(pendingDelete) ? (
                      <div className="form-text mb-0">
                        Die E-Mail-Adresse wurde noch nicht bestätigt. Es wird keine
                        Austrittsbestätigung gesendet.
                      </div>
                    ) : (
                      <>
                        <div className="form-check form-switch mb-0">
                          <input
                            className="form-check-input"
                            type="checkbox"
                            role="switch"
                            id={sendExitId}
                            name="sendExitMail"
                            value="1"
                            defaultChecked={Boolean(String(pendingDelete.email ?? '').trim())}
                            disabled={!String(pendingDelete.email ?? '').trim()}
                          />
                          <label className="form-check-label" htmlFor={sendExitId}>
                            Bestätigung an das Mitglied senden.
                          </label>
                        </div>
                        {String(pendingDelete.email ?? '').trim() ? null : (
                          <div className="form-text">
                            Für dieses Mitglied ist keine E-Mail-Adresse gespeichert.
                          </div>
                        )}
                      </>
                    )}
                  </div>
                  <div className="modal-footer">
                    <button
                      className="btn btn-outline-secondary"
                      type="button"
                      onClick={() => setPendingDelete(null)}
                    >
                      Abbrechen
                    </button>
                    <button className="btn btn-danger" type="submit">
                      Löschen
                    </button>
                  </div>
                </form>
              </Dialog>
            </>,
            document.body
          )
        : null}
      {pendingAttach
        ? createPortal(
            <>
              <Dialog
                onClose={closeAttach}
                titleId={attachTitleId}
                className="modal-dialog modal-dialog-centered"
              >
                <form action={attachMandatePhoto} className="modal-content" onSubmit={submitAttach}>
                  <input type="hidden" name="memberId" value={pendingAttach.id} />
                  <input type="hidden" name="letter" value={letter || ''} />
                  <div className="modal-header">
                    <h2 className="modal-title h5" id={attachTitleId}>
                      Beitrittserklärung anfügen
                    </h2>
                    <button
                      className="btn-close"
                      type="button"
                      aria-label="Schließen"
                      onClick={closeAttach}
                    />
                  </div>
                  <div className="modal-body">
                    <p>
                      Wähle das Foto der Beitrittserklärung für dieses Mitglied als Nachweis des
                      zugehörigen Lastschriftmandats. Auf Verlangen kann der Nachweis vorgezeigt
                      werden.
                    </p>
                    {canEdit ? (
                      <>
                        <div className="d-grid gap-2 d-xl-none">
                          <label
                            className="btn btn-primary position-relative overflow-hidden mb-0"
                            htmlFor={cameraFieldId}
                          >
                            Foto aufnehmen
                            <input
                              id={cameraFieldId}
                              className="position-absolute top-0 start-0 w-100 h-100 opacity-0"
                              type="file"
                              name="photo"
                              accept="image/*"
                              capture="environment"
                              onChange={pickPhoto}
                            />
                          </label>
                          <label
                            className="btn btn-outline-primary position-relative overflow-hidden mb-0"
                            htmlFor={libraryFieldId}
                          >
                            Vorhandenes Foto wählen
                            <input
                              id={libraryFieldId}
                              className="position-absolute top-0 start-0 w-100 h-100 opacity-0"
                              type="file"
                              name="photo"
                              accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif"
                              onChange={pickPhoto}
                            />
                          </label>
                        </div>
                        <div className="d-none d-xl-block">
                          <label className="form-label" htmlFor={photoFieldId}>
                            Foto der Beitrittserklärung
                          </label>
                          <input
                            id={photoFieldId}
                            className="form-control"
                            type="file"
                            name="photo"
                            accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif"
                            onChange={pickPhoto}
                          />
                        </div>
                        {photoBusy ? (
                          <p className="small mb-0 mt-2">
                            Das Foto wird auf die A4-Seite zugeschnitten.
                          </p>
                        ) : photoName ? (
                          <p className="small mb-0 mt-2 text-break">Ausgewählt: {photoName}</p>
                        ) : null}
                        {photoMissing ? (
                          <div className="alert alert-warning mt-3 mb-0" role="status">
                            Bitte ein Foto aufnehmen oder auswählen.
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <p className="mb-0">Für dieses Mitglied ist noch kein Mandat hinterlegt.</p>
                    )}
                  </div>
                  <div className="modal-footer">
                    <button
                      className="btn btn-outline-secondary"
                      type="button"
                      onClick={closeAttach}
                    >
                      Abbrechen
                    </button>
                    {canEdit ? (
                      <button className="btn btn-primary" type="submit">
                        Anfügen
                      </button>
                    ) : null}
                  </div>
                </form>
              </Dialog>
            </>,
            document.body
          )
        : null}
      {pendingPreview ? (
        <FilePreview
          file={{ name: pendingPreview.mandatePhotoName || 'Beitrittserklärung' }}
          href={`/mitglieder/mandat/${pendingPreview.id}/foto`}
          loupeHint="Zum Vergrößern über das Foto fahren."
          onClose={() => setPendingPreview(null)}
        />
      ) : null}
      {pendingResend
        ? createPortal(
            <>
              <Dialog
                onClose={() => setPendingResend(null)}
                titleId={resendTitleId}
                className="modal-dialog modal-dialog-centered"
                backdropClassName="member-delete-backdrop"
                modalClassName="member-delete-modal"
              >
                <form action={resendMandateLink} className="modal-content">
                  <input type="hidden" name="memberId" value={pendingResend.id} />
                  <input type="hidden" name="letter" value={letter || ''} />
                  <div className="modal-header">
                    <h2 className="modal-title h5" id={resendTitleId}>
                      Bestätigungslink erneut versenden
                    </h2>
                    <button
                      className="btn-close"
                      type="button"
                      aria-label="Schließen"
                      onClick={() => setPendingResend(null)}
                    />
                  </div>
                  <div className="modal-body">
                    <p className="mb-0">
                      Dem Interessenten wird eine neue Mail zur Bestätigung der Lastschrift gesendet
                      mit einem frischen Link, der zwei Tage gültig ist.
                    </p>
                  </div>
                  <div className="modal-footer">
                    <button
                      className="btn btn-outline-secondary"
                      type="button"
                      onClick={() => setPendingResend(null)}
                    >
                      Abbrechen
                    </button>
                    <ResendSubmit />
                  </div>
                </form>
              </Dialog>
            </>,
            document.body
          )
        : null}
      {pendingRestore
        ? createPortal(
            <>
              <Dialog
                onClose={() => setPendingRestore(null)}
                titleId={confirmTitleId}
                className="modal-dialog modal-dialog-centered"
                backdropClassName="member-delete-backdrop"
                modalClassName="member-delete-modal"
              >
                <form action={restoreMember} className="modal-content">
                  <input type="hidden" name="memberId" value={pendingRestore.id} />
                  <input type="hidden" name="letter" value={letter} />
                  <div className="modal-header">
                    <h2 className="modal-title h5" id={confirmTitleId}>
                      Löschen rückgängig
                    </h2>
                    <button
                      className="btn-close"
                      type="button"
                      aria-label="Schließen"
                      onClick={() => setPendingRestore(null)}
                    />
                  </div>
                  <div className="modal-body">
                    <p className="mb-0">
                      {deletedLabel(pendingRestore)} wieder in die Liste aufnehmen?
                    </p>
                  </div>
                  <div className="modal-footer">
                    <button
                      className="btn btn-outline-secondary"
                      type="button"
                      onClick={() => setPendingRestore(null)}
                    >
                      Abbrechen
                    </button>
                    <button className="btn btn-primary" type="submit">
                      Löschen rückgängig
                    </button>
                  </div>
                </form>
              </Dialog>
            </>,
            document.body
          )
        : null}
    </>
  );
}
