'use client';

import { setVotingClosed } from '../app/actions/applications';
import { canCloseVoting } from '../lib/access';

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
