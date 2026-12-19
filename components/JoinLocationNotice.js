import { joinLocationNoticeDe, joinLocationNoticeEn } from '../lib/join-sepa-access.mjs';

export default function JoinLocationNotice() {
  return (
    <>
      <p className="mb-2" lang="de">
        {joinLocationNoticeDe}
      </p>
      <p className="mb-0" lang="en">
        {joinLocationNoticeEn}
      </p>
    </>
  );
}
