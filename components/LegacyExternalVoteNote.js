import { LEGACY_EXTERNAL_VOTE_NOTE } from '../lib/legacy-application.mjs';

export default function LegacyExternalVoteNote() {
  return (
    <div className="alert alert-warning py-2 mb-0" role="status">
      {LEGACY_EXTERNAL_VOTE_NOTE}
    </div>
  );
}
