// Re-export domain server actions. Keep 'use server' only in app/actions/*.js —
// a barrel marked 'use server' that only re-exports is empty in the client graph
// and breaks Next.js production builds.

export { saveAuditDate } from './actions/settings';

export { createBoardSnapshot, restoreBoardSnapshot } from './actions/backup';

export {
  addApplication,
  removeApplication,
  updateApplication,
  addReceipts,
  removeReceipt,
  saveApplicationPayment,
  readInvoicePayment,
  castVote,
  setVotingClosed,
} from './actions/applications';

export {
  addProtocols,
  saveProtocolDate,
  removeProtocol,
  markDocumentNoticesSeen,
} from './actions/documents';

export { addStatementFiles, removeStatementFile } from './actions/ledger-files';

export {
  addUser,
  deactivateUserToken,
  renewUserToken,
  removeUser,
  updateUserAccess,
  updateUserEmail,
} from './actions/users';

export {
  attachMandatePhoto,
  resendMandateLink,
  resendMemberConfirmation,
  updateMember,
  deleteMember,
  restoreMember,
} from './actions/members';

export {
  saveMailTemplate,
  sendDebitNotice,
  sendBoardMail,
  sendAssemblyInvitation,
} from './actions/mail';

export { logout, establishSession, lockJoinSession } from './actions/session';

export {
  lookupBank,
  submitJoinFeedback,
  reportJoinFailure,
  submitJoin,
  resendJoinMail,
  confirmJoin,
  resendWelcomeMail,
} from './actions/join';
