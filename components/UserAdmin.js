'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Dialog from './Dialog';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  addUser,
  deactivateUserToken,
  removeUser,
  renewUserToken,
  updateUserAccess,
  updateUserEmail,
} from '../app/actions';
import { boardAreas, boardAreasForRole, boardRoles, roleLabelFromIds } from '../lib/access';
import { givenName } from '../lib/names';
import ApplicationFold from './ApplicationFold';
import CopyTokenButton from './CopyTokenButton';
import { useClientMounted } from './useClientMounted';

const hints = {
  benutzer: 'Der Benutzer konnte nicht gespeichert werden. Bitte Name und Rolle prüfen.',
  email: 'Bitte eine gültige E-Mail-Adresse eingeben.',
  stimme: 'Dieser Benutzer hat bereits abgestimmt und kann nicht entfernt werden.',
};

const readOrNone = new Set(['changesAccess', 'statsAccess', 'emailsAccess', 'ledgerAccess']);

function storedArea(name, value) {
  if (readOrNone.has(name)) return value === 'none' ? 'none' : 'read';
  if (value === 'none') return 'none';
  return value === 'write' ? 'write' : 'read';
}

function applicationChoice(account) {
  if (
    account.applicationsAccess === 'none' ||
    account.applicationsAccess === 'read' ||
    account.applicationsAccess === 'write'
  ) {
    return account.applicationsAccess;
  }
  return account.canWrite ? 'write' : 'read';
}

function AreaOptions({ name }) {
  if (readOrNone.has(name)) {
    return (
      <>
        <option value="none">Kein Zugang</option>
        <option value="read">Leserecht</option>
      </>
    );
  }
  return (
    <>
      <option value="none">Kein Zugang</option>
      <option value="read">Leserecht</option>
      <option value="write">Schreibrecht</option>
    </>
  );
}

function EmailField({ account }) {
  const router = useRouter();
  const initial = String(account.email ?? '').trim();
  const [email, setEmail] = useState(initial);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const saveGeneration = useRef(0);
  const known = useRef(initial);

  useEffect(() => {
    const next = String(account.email ?? '').trim();
    known.current = next;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync from server account
    setEmail(next);
  }, [account.email, account.id]);

  async function save(nextValue) {
    const next = String(nextValue ?? '').trim();
    if (next === known.current) {
      setError('');
      return;
    }
    const generation = saveGeneration.current + 1;
    saveGeneration.current = generation;
    setPending(true);
    setSaved(false);
    setError('');
    const formData = new FormData();
    formData.set('userId', String(account.id));
    formData.set('email', next);
    try {
      const result = await updateUserEmail(formData);
      if (generation !== saveGeneration.current) return;
      if (result?.ok) {
        known.current = next;
        setSaved(true);
        router.refresh();
      } else {
        setError(hints.email);
      }
    } catch {
      if (generation !== saveGeneration.current) return;
      setError(hints.email);
    } finally {
      if (generation === saveGeneration.current) setPending(false);
    }
  }

  return (
    <div className="user-email-field mb-2">
      <label className="form-label mb-1" htmlFor={`email-${account.id}`}>
        E-Mail-Adresse
      </label>
      <input
        id={`email-${account.id}`}
        className="form-control form-control-sm"
        type="email"
        name="email"
        autoComplete="email"
        maxLength={240}
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
          setSaved(false);
          setError('');
        }}
        onBlur={() => save(email)}
      />
      <div className="d-flex flex-wrap align-items-center gap-2 mt-1">
        {pending ? <span className="small text-secondary">Speichert…</span> : null}
        {saved && !pending && !error ? (
          <span className="small text-success">Gespeichert</span>
        ) : null}
        {error ? (
          <span className="small text-danger" role="status">
            {error}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function AccessForm({ account }) {
  const router = useRouter();
  const initialApplications = applicationChoice(account);
  const initialMembers = account.membersAccess ?? 'none';
  const initialAreas = Object.fromEntries(
    boardAreas.map(([name]) => [name, storedArea(name, account[name])])
  );
  const applicationsValue = useRef(initialApplications);
  const membersValue = useRef(initialMembers);
  const areasValue = useRef(initialAreas);
  const [applications, setApplications] = useState(initialApplications);
  const [members, setMembers] = useState(initialMembers);
  const [areas, setAreas] = useState(initialAreas);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const saveGeneration = useRef(0);

  async function save(nextApplications, nextMembers, nextAreas) {
    applicationsValue.current = nextApplications;
    membersValue.current = nextMembers;
    areasValue.current = nextAreas;
    const generation = saveGeneration.current + 1;
    saveGeneration.current = generation;
    setPending(true);
    setSaved(false);
    const formData = new FormData();
    formData.set('userId', String(account.id));
    formData.set('applicationsAccess', nextApplications);
    formData.set('membersAccess', nextMembers);
    for (const [name] of boardAreas) formData.set(name, nextAreas[name]);
    await updateUserAccess(formData);
    if (generation !== saveGeneration.current) return;
    setPending(false);
    setSaved(true);
    router.refresh();
  }

  return (
    <div className="row g-2 align-items-end mb-2">
      <div className="col-6 col-lg-4">
        <label className="form-label small mb-1" htmlFor={`applications-${account.id}`}>
          Förderanträge
        </label>
        <select
          id={`applications-${account.id}`}
          className="form-select form-select-sm"
          value={applications}
          onChange={(event) => {
            const next = event.target.value;
            setApplications(next);
            save(next, membersValue.current, areasValue.current);
          }}
        >
          <option value="none">Kein Zugang</option>
          <option value="read">Leserecht</option>
          <option value="write">Schreibrecht</option>
        </select>
      </div>
      <div className="col-6 col-lg-4">
        <label className="form-label small mb-1" htmlFor={`members-${account.id}`}>
          Mitglieder
        </label>
        <select
          id={`members-${account.id}`}
          className="form-select form-select-sm"
          value={members}
          onChange={(event) => {
            const next = event.target.value;
            setMembers(next);
            save(applicationsValue.current, next, areasValue.current);
          }}
        >
          <option value="none">Kein Zugang</option>
          <option value="read">Leserecht</option>
          <option value="write">Schreibrecht</option>
        </select>
      </div>
      {boardAreas.map(([name, , label]) => (
        <div className="col-6 col-lg-4" key={name}>
          <label className="form-label small mb-1" htmlFor={`${name}-${account.id}`}>
            {label}
          </label>
          <select
            id={`${name}-${account.id}`}
            className="form-select form-select-sm"
            value={areas[name]}
            onChange={(event) => {
              const next = { ...areasValue.current, [name]: event.target.value };
              setAreas(next);
              save(applicationsValue.current, membersValue.current, next);
            }}
          >
            <AreaOptions name={name} />
          </select>
        </div>
      ))}
      <div className="col-12 d-flex flex-wrap align-items-center gap-2">
        {pending ? <span className="small text-secondary">Speichert…</span> : null}
        {saved && !pending ? <span className="small text-success">Gespeichert</span> : null}
      </div>
    </div>
  );
}

export default function UserAdmin({
  accounts,
  canAdminister = false,
  currentUserId,
  tokenChanges = [],
}) {
  const params = useSearchParams();
  const hint = params.get('hinweis');
  const message = hints[hint] ?? '';
  const titleId = useId();
  const addTitleId = useId();
  const issuedTitleId = useId();
  const confirmTitleId = useId();
  const addFormRef = useRef(null);
  const [open, setOpen] = useState(Boolean(message));
  const [adding, setAdding] = useState(false);
  const mounted = useClientMounted();
  const [issued, setIssued] = useState(null);
  const [pending, setPending] = useState(null);
  const [expandedRights, setExpandedRights] = useState(() => new Set());
  const [newAreas, setNewAreas] = useState(() => boardAreasForRole(''));
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [roleMissing, setRoleMissing] = useState(false);

  function close() {
    setIssued(null);
    setAdding(false);
    setExpandedRights(new Set());
    setOpen(false);
  }

  function resetNewUser() {
    setSelectedRoles([]);
    setRoleMissing(false);
    setNewAreas(boardAreasForRole(''));
  }

  function closeAdd() {
    setAdding(false);
    resetNewUser();
  }

  function openAdd() {
    resetNewUser();
    setAdding(true);
  }

  function changeRole(event) {
    const id = event.target.value;
    const next = event.target.checked
      ? [...selectedRoles.filter((roleId) => roleId !== id), id]
      : selectedRoles.filter((roleId) => roleId !== id);
    setSelectedRoles(next);
    setRoleMissing(false);
    setNewAreas(boardAreasForRole(roleLabelFromIds(next)));
  }

  function toggleRights(id) {
    setExpandedRights((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  useEffect(() => {
    if (!message) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- open from query hint
    setOpen(true);
  }, [message]);

  function askToken(kind, account) {
    setPending({ kind, id: account.id, name: account.name });
  }

  async function confirmToken() {
    const current = pending;
    setPending(null);
    const formData = new FormData();
    formData.set('userId', String(current.id));
    if (current.kind === 'deactivate') {
      await deactivateUserToken(formData);
      setIssued((shown) => (shown?.id === current.id ? null : shown));
      return;
    }
    const renewed = await renewUserToken(formData);
    if (renewed?.loginUrl) setIssued(renewed);
  }

  return (
    <>
      <button
        className="user-admin-btn"
        type="button"
        aria-label="Benutzerverwaltung"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <i className="bi bi-person" aria-hidden="true" />
        <span aria-hidden="true">
          Benutzer
          <br />
          verwaltung
        </span>
      </button>
      {open ? (
        <>
          <Dialog
            onClose={close}
            titleId={titleId}
            className="modal-dialog modal-dialog-scrollable modal-lg"
          >
            <div className="modal-content">
              <div className="modal-header">
                <h2 className="modal-title h5" id={titleId}>
                  Benutzerverwaltung
                </h2>
                <button
                  className="btn-close"
                  type="button"
                  aria-label="Schließen"
                  onClick={close}
                />
              </div>
              <div className="modal-body">
                {canAdminister ? (
                  <div className="mb-3">
                    <button className="btn btn-primary" type="button" onClick={openAdd}>
                      Neuer Benutzer
                    </button>
                  </div>
                ) : null}
                <details className="join-disclosure border rounded bg-white small mb-3 p-3">
                  <summary className="fw-semibold">Hinweise</summary>
                  {canAdminister ? (
                    <ul className="mb-0 mt-2 ps-3" role="note">
                      <li>
                        <span className="fw-semibold">Token deaktivieren:</span> der Nutzer kann
                        sich nicht mehr anmelden. Das Konto wird nicht gelöscht. Alle Abstimmungen
                        des Nutzers bleiben dauerhaft erhalten.
                      </li>
                      <li>
                        <span className="fw-semibold">Neues Token:</span> das alte Token wird
                        ungültig. Der neue Anmeldelink wird nur dieses eine Mal vollständig
                        angezeigt.
                      </li>
                      <li>
                        <span className="fw-semibold">Entfernen:</span> das Konto wird gelöscht.
                        Dies ist nur möglich, solange der Nutzer noch nicht an Abstimmungen
                        teilgenommen hat.
                      </li>
                      <li>
                        <span className="fw-semibold">Rechte:</span>
                        <ul className="mb-0 mt-1 ps-3">
                          <li>kein Zugang - der Tab wird nicht angezeigt</li>
                          <li>Lesen - der Tab ist sichtbar aber Änderungen nicht möglich</li>
                          <li>Schreiben - darf Änderungen vornehmen</li>
                        </ul>
                      </li>
                    </ul>
                  ) : (
                    <p className="small text-secondary mb-0 mt-2">
                      Ein neues Token macht den bisherigen Anmeldelink ungültig. Der neue Link wird
                      nur einmal angezeigt.
                    </p>
                  )}
                </details>
                {message ? (
                  <div className="alert alert-warning" role="status">
                    {message}
                  </div>
                ) : null}
                <div className="d-flex flex-column gap-2">
                  {accounts.map((account) => {
                    const rightsOpen = expandedRights.has(account.id);
                    const label = String(account.name ?? '').trim() || 'Benutzer';
                    return (
                      <ApplicationFold key={account.id} title={label}>
                        <div className="small text-secondary mb-2">
                          {account.joinLink ? (
                            <>
                              Beitrittslink für neue Mitglieder. Name und Rechte bleiben fest.
                              {account.tokenActive ? '' : ' Noch kein Token.'}
                            </>
                          ) : (
                            <>
                              {account.roleLabel ? `${account.roleLabel} · ` : ''}
                              {applicationChoice(account) === 'none'
                                ? 'Kein Zugang'
                                : account.canWrite
                                  ? 'Schreibrecht'
                                  : 'Leserecht'}
                              {!account.tokenActive ? ' · Token deaktiviert' : ''}
                              {account.email ? ` · ${account.email}` : ''}
                            </>
                          )}
                        </div>
                        {canAdminister && !account.joinLink ? (
                          <EmailField
                            key={`email-${account.id}-${account.email ?? ''}`}
                            account={account}
                          />
                        ) : null}
                        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                          {canAdminister && !account.joinLink ? (
                            <button
                              className="btn btn-outline-secondary btn-sm"
                              type="button"
                              data-user-id={account.id}
                              aria-expanded={rightsOpen}
                              onClick={() => toggleRights(account.id)}
                            >
                              Rechte
                              <i
                                className={`bi bi-chevron-${rightsOpen ? 'up' : 'down'} ms-1`}
                                aria-hidden="true"
                              />
                            </button>
                          ) : null}
                          {canAdminister &&
                          !account.joinLink &&
                          account.canWrite &&
                          account.tokenActive ? (
                            <button
                              className="btn btn-outline-primary btn-sm"
                              type="button"
                              data-user-id={account.id}
                              onClick={() => askToken('deactivate', account)}
                            >
                              Token deaktivieren
                            </button>
                          ) : null}
                          {(canAdminister || account.id === currentUserId) && !account.joinLink ? (
                            <button
                              className="btn btn-outline-primary btn-sm"
                              type="button"
                              data-user-id={account.id}
                              onClick={() => askToken('renew', account)}
                            >
                              Neues Token
                            </button>
                          ) : null}
                          {canAdminister && !account.joinLink && account.canWrite ? (
                            account.hasVoted ? (
                              <span className="small text-secondary align-self-center">
                                Hat bereits abgestimmt
                              </span>
                            ) : (
                              <form action={removeUser} className="d-inline">
                                <input type="hidden" name="userId" value={account.id} />
                                <button className="btn btn-outline-danger btn-sm" type="submit">
                                  Entfernen
                                </button>
                              </form>
                            )
                          ) : null}
                        </div>
                        {canAdminister && !account.joinLink && rightsOpen ? (
                          <AccessForm
                            key={`${account.id}-${account.canWrite ? 'write' : 'read'}-${account.membersAccess ?? 'none'}-${boardAreas.map(([name]) => account[name] ?? 'read').join('-')}`}
                            account={account}
                          />
                        ) : null}
                      </ApplicationFold>
                    );
                  })}
                </div>
                <details className="join-disclosure border rounded bg-white small mt-3 p-3">
                  <summary className="fw-semibold">Tokenänderungen</summary>
                  {tokenChanges.length ? (
                    <ul className="list-unstyled mb-0 mt-2">
                      {tokenChanges.map((change) => (
                        <li className="mb-2" key={change.id}>
                          <div className="text-secondary">{change.when}</div>
                          <div>{change.text}</div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mb-0 mt-2">Bisher sind keine Tokenänderungen verzeichnet.</p>
                  )}
                </details>
              </div>
            </div>
          </Dialog>
        </>
      ) : null}
      {mounted && open && adding
        ? createPortal(
            <>
              <Dialog
                onClose={closeAdd}
                titleId={addTitleId}
                className="modal-dialog modal-dialog-centered modal-dialog-scrollable user-add-dialog"
                backdropClassName="user-add-backdrop"
                modalClassName="user-add-modal"
              >
                <div className="modal-content">
                  <div className="modal-header">
                    <h2 className="modal-title h6 mb-0" id={addTitleId}>
                      Neuer Benutzer
                    </h2>
                    <button
                      className="btn-close"
                      type="button"
                      aria-label="Schließen"
                      onClick={closeAdd}
                    />
                  </div>
                  <div className="modal-body">
                    <form
                      ref={addFormRef}
                      action={async (formData) => {
                        if (roleLabelFromIds(formData.getAll('roles')).length === 0) {
                          setRoleMissing(true);
                          return;
                        }
                        const created = await addUser(formData);
                        if (created?.loginUrl) {
                          addFormRef.current?.reset();
                          resetNewUser();
                          setAdding(false);
                          setIssued(created);
                        }
                      }}
                      className="row g-3"
                    >
                      <div className="col-12">
                        <label className="form-label" htmlFor="userName">
                          Name
                        </label>
                        <input
                          id="userName"
                          className="form-control"
                          name="name"
                          maxLength={120}
                          required
                          autoComplete="given-name"
                        />
                      </div>
                      <div className="col-12">
                        <label className="form-label" htmlFor="userEmail">
                          E-Mail
                        </label>
                        <input
                          id="userEmail"
                          className="form-control"
                          type="email"
                          name="email"
                          maxLength={240}
                          autoComplete="email"
                        />
                      </div>
                      <div className="col-12">
                        <details className="join-disclosure border rounded bg-white p-3 w-100">
                          <summary className="fw-semibold">Rollen</summary>
                          <div className="d-flex flex-column gap-2 mt-3">
                            {boardRoles.map(([id, label]) => (
                              <div className="form-check mb-0" key={id}>
                                <input
                                  className="form-check-input"
                                  type="checkbox"
                                  id={`role-${id}`}
                                  name="roles"
                                  value={id}
                                  checked={selectedRoles.includes(id)}
                                  onChange={changeRole}
                                />
                                <label className="form-check-label" htmlFor={`role-${id}`}>
                                  {label}
                                </label>
                              </div>
                            ))}
                          </div>
                          {roleMissing ? (
                            <div className="alert alert-warning mt-3 mb-0 py-2" role="alert">
                              Bitte mindestens eine Rolle auswählen.
                            </div>
                          ) : null}
                        </details>
                      </div>
                      <div className="col-12">
                        <details className="join-disclosure border rounded bg-white p-3 w-100">
                          <summary className="fw-semibold">Rechte</summary>
                          <div className="row g-3 mt-1">
                            <div className="col-6">
                              <label className="form-label" htmlFor="applicationsAccess">
                                Förderanträge
                              </label>
                              <select
                                id="applicationsAccess"
                                className="form-select"
                                name="applicationsAccess"
                                defaultValue="read"
                              >
                                <option value="none">Kein Zugang</option>
                                <option value="read">Leserecht</option>
                                <option value="write">Schreibrecht</option>
                              </select>
                            </div>
                            <div className="col-6">
                              <label className="form-label" htmlFor="membersAccess">
                                Mitglieder
                              </label>
                              <select
                                id="membersAccess"
                                className="form-select"
                                name="membersAccess"
                                defaultValue="none"
                              >
                                <option value="none">Kein Zugang</option>
                                <option value="read">Leserecht</option>
                                <option value="write">Schreibrecht</option>
                              </select>
                            </div>
                            {boardAreas.map(([name, , label]) => (
                              <div className="col-6" key={name}>
                                <label className="form-label" htmlFor={name}>
                                  {label}
                                </label>
                                <select
                                  id={name}
                                  className="form-select"
                                  name={name}
                                  value={newAreas[name]}
                                  onChange={(event) =>
                                    setNewAreas((current) => ({
                                      ...current,
                                      [name]: event.target.value,
                                    }))
                                  }
                                >
                                  <AreaOptions name={name} />
                                </select>
                              </div>
                            ))}
                          </div>
                        </details>
                      </div>
                      <div className="col-12">
                        <button className="btn btn-primary save-btn" type="submit">
                          Benutzer hinzufügen
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </Dialog>
            </>,
            document.body
          )
        : null}
      {mounted && issued?.loginUrl
        ? createPortal(
            <>
              <Dialog
                onClose={() => setIssued(null)}
                titleId={issuedTitleId}
                className="modal-dialog modal-dialog-centered"
                backdropClassName="token-link-backdrop"
                modalClassName="token-link-modal"
              >
                <div className="modal-content">
                  <div className="modal-header">
                    <h2 className="modal-title h5" id={issuedTitleId}>
                      Neuer Anmeldelink
                    </h2>
                    <button
                      className="btn-close"
                      type="button"
                      aria-label="Schließen"
                      onClick={() => setIssued(null)}
                    />
                  </div>
                  <div className="modal-body">
                    <p className="mb-2">
                      {issued.joinLink
                        ? 'Beitrittslink für neue Mitglieder. Er wird nur dieses eine Mal angezeigt.'
                        : `Anmeldelink für ${givenName(issued.name)}. Er wird nur dieses eine Mal angezeigt.`}
                    </p>
                    <p className="font-monospace small text-break mb-0">{issued.loginUrl}</p>
                  </div>
                  <div className="modal-footer">
                    <CopyTokenButton url={issued.loginUrl} />
                  </div>
                </div>
              </Dialog>
            </>,
            document.body
          )
        : null}
      {mounted && pending
        ? createPortal(
            <>
              <Dialog
                onClose={() => setPending(null)}
                titleId={confirmTitleId}
                className="modal-dialog modal-dialog-centered"
                backdropClassName="token-confirm-backdrop"
                modalClassName="token-confirm-modal"
              >
                <div className="modal-content">
                  <div className="modal-header">
                    <h2 className="modal-title h5" id={confirmTitleId}>
                      {pending.kind === 'deactivate' ? 'Token deaktivieren' : 'Neues Token'}
                    </h2>
                    <button
                      className="btn-close"
                      type="button"
                      aria-label="Schließen"
                      onClick={() => setPending(null)}
                    />
                  </div>
                  <div className="modal-body">
                    <p className="mb-0">
                      {pending.kind === 'deactivate'
                        ? `Bist du sicher, dass das Token von Benutzer ${pending.name} deaktiviert werden soll? Der Benutzer kann sich dann nicht mehr anmelden.`
                        : `Bist du sicher, dass du ein neues Anmelde-Token für den Benutzer ${pending.name} erstellen möchtest? Der Benutzer kann sich dann mit dem alten Link nicht mehr anmelden.`}
                    </p>
                  </div>
                  <div className="modal-footer">
                    <button
                      className="btn btn-outline-secondary"
                      type="button"
                      onClick={() => setPending(null)}
                    >
                      Abbrechen
                    </button>
                    <button
                      className={
                        pending.kind === 'deactivate' ? 'btn btn-danger' : 'btn btn-primary'
                      }
                      type="button"
                      onClick={confirmToken}
                    >
                      {pending.kind === 'deactivate' ? 'Token deaktivieren' : 'Neues Token'}
                    </button>
                  </div>
                </div>
              </Dialog>
            </>,
            document.body
          )
        : null}
    </>
  );
}
