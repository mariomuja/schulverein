'use client';

import { canCloseVoting } from '../lib/access';
import { formatEuro, formatGermanDate } from '../lib/money';
import { givenName } from '../lib/names';
import ApplicantAddress from './ApplicantAddress';
import ApplicationFold from './ApplicationFold';
import ApplicationPayment from './ApplicationPayment';
import CloseControl from './CloseControl';
import EditableApplication from './EditableApplication';
import LegacyExternalVoteNote from './LegacyExternalVoteNote';
import RemoveApplication from './RemoveApplication';
import Receipts from './Receipts';
import StatusIcon from './StatusIcon';
import VoteControl from './VoteControl';

export default function ApplicationCards({ applications, user, sort, filter, editId = null }) {
  return applications.map((application) => {
    const editable = user.can_write && !application.sealed && !application.voting_closed;
    const canAddReceipts = Boolean(user.can_write);
    const hasFiles = (application.files ?? []).length > 0;
    const openOnLoad = editId === application.id;
    return (
      <details
        key={application.id}
        className={`card shadow-sm mb-3 application-card${editable ? ' application-card-editable' : ''}`}
        open={openOnLoad || undefined}
      >
        <summary className="application-card-summary">
          <span className="fw-semibold application-card-date">
            {formatGermanDate(application.application_date)}
          </span>
          <ApplicantAddress applicant={application.applicant} />
          <span className="purpose purpose-mobile application-card-purpose">
            {application.purpose}
          </span>
        </summary>
        <EditableApplication
          as="div"
          className="card-body application-card-body"
          enabled={editable}
          editOnLoad={openOnLoad}
          application={application}
          sort={sort}
          filter={filter}
        >
          <div className="d-flex justify-content-between gap-3 align-items-start">
            <StatusIcon application={application} />
            <div className="text-end">
              <div className="small text-secondary">Höchstbetrag</div>
              <div className="fs-5 fw-semibold text-nowrap">
                {formatEuro(application.amount_cents)} €
              </div>
            </div>
          </div>
          {!application.voting_closed || hasFiles || canAddReceipts ? (
            <div className="mb-3 mt-3">
              {!application.voting_closed ? (
                <div className="small text-secondary mb-1">Beleg</div>
              ) : null}
              <Receipts application={application} user={user} />
            </div>
          ) : null}
          {application.voting_closed && !hasFiles && !canAddReceipts ? (
            <div className="alert alert-warning py-2 mb-3 mt-3" role="status">
              Dieser Antrag wurde ohne Belege abgeschlossen. Es ist keine Überweisung erfolgt. Die
              Unterstützung wurde nicht benötigt.
            </div>
          ) : null}
          <ApplicationFold title="Abstimmung">
            {application.legacyExternal ? <LegacyExternalVoteNote /> : null}
            {!application.legacyExternal && user.can_write ? (
              <p className="mb-2">
                Bist du einverstanden, dass der Schulverein die Kosten für den angegebenen Zweck bis
                zum angegebenen Höchstbetrag übernimmt?
              </p>
            ) : null}
            {!application.legacyExternal ? (
              <ul className="list-unstyled mb-0">
                {application.voters.map((writer) => (
                  <li className="d-flex align-items-center flex-nowrap gap-2 py-1" key={writer.id}>
                    <span className="fw-semibold">{givenName(writer.name)}:</span>
                    <VoteControl application={application} voter={writer} user={user} compact />
                  </li>
                ))}
              </ul>
            ) : null}
          </ApplicationFold>
          <ApplicationFold title="Zahlung">
            <ApplicationPayment application={application} canEdit={canCloseVoting(user)} />
          </ApplicationFold>
          <div className={application.voting_closed ? '' : 'border-top pt-2'}>
            <CloseControl application={application} user={user} />
            {user.can_write && !application.hasVotes ? (
              <RemoveApplication applicationId={application.id} />
            ) : null}
          </div>
        </EditableApplication>
      </details>
    );
  });
}
