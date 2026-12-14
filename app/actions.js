// Re-export domain server actions. Keep 'use server' only in app/actions/*.js —
// a barrel marked 'use server' that only re-exports is empty in the client graph
// and breaks Next.js production builds.

export { saveAuditDate } from './actions/settings';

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

export { addProtocols, saveProtocolDate, removeProtocol } from './actions/documents';

export { addStatementFiles, removeStatementFile } from './actions/ledger-files';

export {
  addUser,
  deactivateUserToken,
  renewUserToken,
  removeUser,
  updateUserAccess,
} from './actions/users';

export {
  saveMember,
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

export { logout, establishSession, lockJoinSession, setBoardLanguage } from './actions/session';

export {
  lookupBank,
  submitJoinFeedback,
  reportJoinFailure,
  submitJoin,
  resendJoinMail,
  confirmJoin,
  resendWelcomeMail,
} from './actions/join';
