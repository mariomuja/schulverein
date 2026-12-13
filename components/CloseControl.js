'use client';

import { useState } from 'react';
import { setVotingClosed } from '../app/actions';
import { canCloseVoting } from '../lib/access';

const missingReceiptMessage =
  'Die Abstimmung kann erst abgeschlossen werden, wenn ein Beleg hinterlegt ist.';

const closeNote = '(weitere Überweisungen nicht mehr möglich)';

function CloseLabel() {
  return (
    <>
      <span className="d-block w-100 text-center">Abschließen</span>
      <span className="close-btn-note d-block w-100 text-center">{closeNote}</span>
    </>
  );
}

export default function CloseControl({ application, user }) {
  const [missingReceipt, setMissingReceipt] = useState(false);
  const hasReceipt = (application.files ?? []).length > 0;

  if (application.voting_closed) {
    return (
      <p className="mb-0">
        Dieser Antrag ist abgeschlossen. Es erfolgen keine weiteren Überweisungen.
      </p>
    );
  }

  if (!canCloseVoting(user)) {
    return (
      <p className="mb-0">
        Dieser Antrag ist noch <strong>nicht</strong> abgeschlossen. Nach Vorlage von Belegen können
        weitere Überweisungen folgen (bis zum genehmigten Höchstbetrag).
      </p>
    );
  }

  function keepCardClosed(event) {
    event.stopPropagation();
  }

  if (!hasReceipt) {
    return (
      <div className="close-control" onClick={keepCardClosed}>
        <button
          className="btn close-btn btn-primary"
          type="button"
          aria-label="Abschließen"
          onClick={() => setMissingReceipt(true)}
        >
          <CloseLabel />
        </button>
        {missingReceipt ? (
          <div className="alert alert-warning mt-2 mb-0 py-2" role="alert">
            {missingReceiptMessage}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <form className="close-control" action={setVotingClosed} onClick={keepCardClosed}>
      <input type="hidden" name="applicationId" value={application.id} />
      <input type="hidden" name="closed" value="true" />
      <button className="btn close-btn btn-primary" type="submit" aria-label="Abschließen">
        <CloseLabel />
      </button>
    </form>
  );
}
