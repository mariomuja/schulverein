import { describe, expect, it } from "vitest"
import { applicationsLevel, areaLevel, boardAreasForRole, boardRoles, canAdministerUsers, canCloseVoting, canEditMembers, canExportSepa, canInviteAssembly, canManageApplications, canManageBackup, canModerateChat, canReadApplications, canReadBackup, canReadChanges, canReadDocuments, canReadLedger, canReadMails, canReadMembers, canReadSentMails, canReadStats, canSendMemberMail, canWriteChanges, canWriteDocuments, canWriteLedger, canWriteMails, canWriteProtocols, canWriteStats, chosenArea, isJoinAccount, isMembersAdmin, openBoardPath, roleLabelFromIds } from "../lib/access.js"
import { encodeWindows1252, membersToSepaCsv } from "../lib/csv.js"
import { isApproved, isRejected, statusSentence } from "../lib/decision.js"
import { isDisposableEmail } from "../lib/disposable-mail.mjs"
import { cleanIban, germanIbanParts, ibanEntryState, maskIban, sepaIbanParts, validGermanIban, validSepaIban } from "../lib/iban.mjs"
import {
  joinAccountState,
  joinContributionState,
  joinFormReady,
  joinIbanReady,
  joinIbanState,
  joinMailState,
} from "../lib/join-form.mjs"
import { joinCopy, joinFont, joinLanguage, joinLanguages, joinMailText } from "../lib/join-i18n.mjs"
import { assessJoinSeal, issueJoinSeal } from "../lib/join-seal.mjs"
import { boardHref, cleanFilter, closedLimit, compareDocuments, documentColumn, documentDay, documentSort, documentsHref, limitClosed } from "../lib/list-query.js"
import { arrivedNames, chatCreatedAt, chatMentionParts, chatTime, cleanChatText, freshChatMessages, freshChatNotices, mentionRecipients, onlineNotice, onlineRoster, typingLine } from "../lib/chat.js"
import { renderMail, templateDefaults, templatePlaceholderNotes } from "../lib/mail-templates.mjs"
import { mandateReference, mandateText } from "../lib/mandate.mjs"
import {
  decryptIban,
  decryptMember,
  decryptSecretBytes,
  encryptIban,
  encryptMember,
  encryptSecretBytes,
  isVersionedIbanSecret,
  isVersionedMemberSecret,
} from "../lib/member-secret.js"
import { currentYear, membershipStats } from "../lib/membership-stats.js"
import { formatEuro, formatGermanDate, formatGermanDateTime, parseEuroToCents } from "../lib/money.js"
import { accountHolderIsBank, consistentName, familyNameFromHolder, filingName, givenName, hasGivenAndFamilyName, listedAccountHolder, listedName, readAccountHolder, splitListedName } from "../lib/names.js"
import { cleanBic, maskEmail, validBic, validEmail } from "../lib/patterns.mjs"
import { acceptReceipt, fileMatchesSignature, maxReceiptBytes, receiptDisposition, safeReceiptName } from "../lib/receipts.js"
import { appendLog, canonicalInstant, proofMatches, sealApplication, sealProof } from "../lib/seal.js"
import { hashSecret, rateHash, sessionDays } from "../lib/secret.js"
import { isVoteParticipant, voterColumns } from "../lib/voters.js"

function iban(country, bban) {
  const expanded = `${bban}${country}00`.replace(/[A-Z]/g, (char) => String(char.charCodeAt(0) - 55))
  let remainder = 0
  for (const digit of expanded) remainder = (remainder * 10 + Number(digit)) % 97
  return `${country}${String(98 - remainder).padStart(2, "0")}${bban}`
}

describe("money", () => {
  it("parst und formatiert Betraege und Daten", () => {
    expect(parseEuroToCents()).toBeNull()
    expect(parseEuroToCents("")).toBeNull()
    expect(parseEuroToCents("  1.234,5 € ")).toBe(123450)
    expect(parseEuroToCents("12,5")).toBe(1250)
    expect(parseEuroToCents("12.5")).toBe(1250)
    expect(parseEuroToCents("0")).toBeNull()
    expect(parseEuroToCents("-1")).toBeNull()
    expect(parseEuroToCents("abc")).toBeNull()
    expect(parseEuroToCents("1e3")).toBeNull()
    expect(parseEuroToCents("12,5.6")).toBeNull()
    expect(parseEuroToCents("1.234")).toBeNull()
    expect(parseEuroToCents("1.234,56")).toBe(123456)
    expect(parseEuroToCents("1,234.56")).toBe(123456)
    expect(formatEuro(1250)).toBe("12,50")
    expect(formatGermanDate("")).toBe("")
    expect(formatGermanDate("2026-03-09T10:00:00")).toBe("09.03.26")
    expect(formatGermanDate("kein-datum")).toBe("")
    expect(formatGermanDateTime("")).toBe("")
    expect(formatGermanDateTime("2026-03-09T09:00:00Z")).toMatch(/09\.03\.2026/)
  })
})

describe("names", () => {
  it("liest Namen und Kontoinhaber", () => {
    expect(splitListedName("  Mueller,  Anna   Maria ")).toEqual({ familyName: "Mueller", givenName: "Anna Maria" })
    expect(splitListedName("ohne komma")).toBeNull()
    expect(splitListedName(", Anna")).toBeNull()
    expect(splitListedName(`${"A".repeat(81)}, Ben`)).toBeNull()
    expect(splitListedName()).toBeNull()
    expect(consistentName()).toBe("")
    expect(consistentName("")).toBe("")
    expect(readAccountHolder()).toBe("")
    expect(listedName()).toBe("")
    expect(listedName("Zed")).toBe("Zed")
    expect(listedName(undefined, "Ada")).toBe("Ada")
    expect(givenName()).toBe("")
    expect(givenName("Ada")).toBe("Ada")
    expect(hasGivenAndFamilyName()).toBe(false)
    expect(consistentName("anna-maria")).toBe("Anna-Maria")
    expect(consistentName("hans von mueller")).toBe("Hans von Mueller")
    expect(consistentName("von")).toBe("Von")
    expect(consistentName("a+b/c&d")).toBe("A+B/C&D")
    expect(readAccountHolder("")).toBe("")
    expect(readAccountHolder("  Ada  ")).toBe("Ada")
    expect(readAccountHolder("A".repeat(171))).toBe("")
    expect(accountHolderIsBank("")).toBe(false)
    expect(accountHolderIsBank("Haspa", "Haspa")).toBe(true)
    expect(accountHolderIsBank("Haspa Hamburg", "Haspa")).toBe(true)
    expect(accountHolderIsBank("comdirect bank Quickborn", "Commerzbank")).toBe(true)
    expect(accountHolderIsBank("Volksbank", "")).toBe(true)
    expect(accountHolderIsBank("Hamburger Sparkasse", "")).toBe(true)
    expect(accountHolderIsBank("Kreissparkasse", "")).toBe(true)
    expect(accountHolderIsBank("Anna Comdirect", "Commerzbank GF comdirect")).toBe(true)
    expect(accountHolderIsBank("Ada Zed", "")).toBe(false)
    expect(accountHolderIsBank("Ada Zed", "Commerzbank GF comdirect")).toBe(false)
    expect(listedName("Mueller", "Ada")).toBe("Mueller, Ada")
    expect(listedName("Mueller", "")).toBe("Mueller")
    expect(listedName("", "Ada")).toBe("Ada")
    expect(givenName("Ada Lovelace")).toBe("Ada")
    expect(givenName("Ada")).toBe("Ada")
    expect(givenName("")).toBe("")
    expect(listedAccountHolder("Dr. Esther Maria Quante")).toBe("Quante, Dr. Esther Maria")
    expect(listedAccountHolder("Clara Quante")).toBe("Quante, Clara")
    expect(listedAccountHolder("Quante, Esther Maria")).toBe("Quante, Esther Maria")
    expect(listedAccountHolder("Ada")).toBe("Ada")
    expect(listedAccountHolder("")).toBe("")
    expect(listedAccountHolder()).toBe("")
    expect(familyNameFromHolder("Dr. Esther Maria Quante")).toBe("Quante")
    expect(familyNameFromHolder("Quante, Esther Maria")).toBe("Quante")
    expect(familyNameFromHolder("")).toBe("")
    expect(familyNameFromHolder()).toBe("")
    expect(filingName({ familyName: "Berg", accountHolder: "Dr. Esther Maria Quante" })).toBe("Berg")
    expect(filingName({ accountHolder: "Dr. Esther Maria Quante" })).toBe("Quante")
    expect(filingName()).toBe("")
    expect(hasGivenAndFamilyName("Ada Lovelace")).toBe(true)
    expect(hasGivenAndFamilyName("Ada")).toBe(false)
  })
})

describe("patterns", () => {
  it("prueft E-Mail und BIC", () => {
    expect(validEmail()).toBe(false)
    expect(validEmail("a@b.c")).toBe(false)
    expect(validEmail(`${"a".repeat(230)}@example.com`)).toBe(false)
    expect(validEmail("a..b@example.com")).toBe(false)
    expect(validEmail("ada@example.com")).toBe(true)
    expect(validEmail("nicht")).toBe(false)
    expect(maskEmail()).toBe("")
    expect(maskEmail("ada")).toBe("")
    expect(maskEmail("@example.com")).toBe("")
    expect(maskEmail("ada@")).toBe("")
    expect(maskEmail("ada@example.com")).toBe("a***@example.com")
    expect(cleanBic(" de ut de ff ")).toBe("DEUTDEFF")
    expect(validBic("")).toBe(false)
    expect(validBic("DEUTDEFF")).toBe(true)
    expect(validBic("DEUTDEFF500")).toBe(true)
    expect(validBic("DEUT")).toBe(false)
  })
})

describe("decision and access", () => {
  it("bewertet Mehrheiten und Rechte", async () => {
    expect(isApproved(2, 3)).toBe(true)
    expect(isApproved(1, 3)).toBe(false)
    expect(isApproved(1, 0)).toBe(false)
    expect(isRejected(2, 3)).toBe(true)
    expect(isRejected(1, 0)).toBe(false)
    expect(statusSentence({ approved: true })).toMatch(/angenommen/)
    expect(statusSentence({ approved: false, voters: [{ id: 1 }, { id: 2 }], votes: { 1: "no", 2: "no" } })).toMatch(/abgelehnt/)
    expect(statusSentence({ approved: false, voters: [{ id: 1 }], votes: { 1: "yes" } })).toMatch(/läuft noch/)
    expect(statusSentence({ approved: false })).toMatch(/läuft noch/)
    expect(canEditMembers(null)).toBe(false)
    expect(canEditMembers({ join_link: true, members_access: "write" })).toBe(false)
    expect(canEditMembers({ members_access: "write" })).toBe(true)
    expect(canEditMembers({ members_access: "read" })).toBe(false)
    expect(canEditMembers({ members_access: "other" })).toBe(false)
    expect(canReadMembers({ members_access: "read" })).toBe(true)
    expect(canReadMembers({ members_access: "write" })).toBe(true)
    expect(canReadMembers({})).toBe(false)
    expect(canAdministerUsers({})).toBe(false)
    expect(isMembersAdmin(null)).toBe(false)
    expect(isMembersAdmin({})).toBe(false)
    expect(canAdministerUsers(null)).toBe(false)
    expect(canAdministerUsers({ join_link: true, role_label: "Vorsitz" })).toBe(false)
    expect(canAdministerUsers({ role_label: "  Vorsitzende " })).toBe(true)
    expect(canAdministerUsers({ role_label: "Kasse" })).toBe(false)
    expect(canInviteAssembly(null)).toBe(false)
    expect(canInviteAssembly({ join_link: true, role_label: "Vorsitzender" })).toBe(false)
    expect(canInviteAssembly({ role_label: "Vorsitzender und Schatzmeister" })).toBe(true)
    expect(canInviteAssembly({ role_label: "Stellvertretende Vorsitzende" })).toBe(true)
    expect(canInviteAssembly({ role_label: "Stellvertretender Vorsitzender" })).toBe(true)
    expect(canInviteAssembly({ role_label: "Beisitz", members_access: "write" })).toBe(false)
    expect(canWriteProtocols(null)).toBe(false)
    expect(canWriteProtocols({ join_link: true, role_label: "Vorsitzender" })).toBe(false)
    expect(canWriteProtocols({ role_label: "Vorsitzender und Schatzmeister" })).toBe(true)
    expect(canWriteProtocols({ role_label: "Stellvertretende Vorsitzende" })).toBe(true)
    expect(canWriteProtocols({ role_label: "Stellvertretender Vorsitzender" })).toBe(true)
    expect(canWriteProtocols({ role_label: "Beisitzer", can_write: true })).toBe(false)
    expect(canWriteProtocols({ role_label: "Kassenprüfung" })).toBe(false)
    expect(canWriteProtocols({ role_label: "Vorsitzender", documents_access: "read" })).toBe(false)
    expect(canWriteProtocols({ role_label: "Beisitzer", documents_access: "write" })).toBe(true)
    expect(canManageApplications(null)).toBe(false)
    expect(canManageApplications({ join_link: true, role_label: "Vorsitzender", is_treasurer: true, can_write: true })).toBe(false)
    expect(canManageApplications({ role_label: "Vorsitzender und Schatzmeister" })).toBe(false)
    expect(canManageApplications({ role_label: "Stellvertretende Vorsitzende", is_treasurer: false })).toBe(false)
    expect(canManageApplications({ role_label: "Stellvertretender Vorsitzender", can_write: false })).toBe(false)
    expect(canManageApplications({ role_label: "Schatzmeisterin", is_treasurer: false })).toBe(false)
    expect(canManageApplications({ role_label: "Kasse", is_treasurer: true })).toBe(false)
    expect(canManageApplications({ role_label: "Beisitzer", can_write: true, is_treasurer: false })).toBe(true)
    expect(canManageApplications({ role_label: "Kassenprüfung", can_write: true })).toBe(true)
    expect(canManageApplications({ can_write: true, applications_access: "none" })).toBe(false)
    expect(canManageApplications({ can_write: false, applications_access: "read" })).toBe(false)
    expect(canManageApplications({ can_write: false, applications_access: "write" })).toBe(true)
    expect(canManageApplications({ role_label: "Vorsitzender", can_write: true })).toBe(true)
    expect(canCloseVoting(null)).toBe(false)
    expect(canCloseVoting({ join_link: true, role_label: "Schatzmeister", is_treasurer: true })).toBe(false)
    expect(canCloseVoting({ role_label: "Schatzmeisterin", is_treasurer: false })).toBe(true)
    expect(canCloseVoting({ role_label: "Kasse", is_treasurer: true })).toBe(true)
    expect(canCloseVoting({ role_label: "Vorsitzender und Schatzmeister" })).toBe(true)
    expect(canCloseVoting({ role_label: "Stellvertretende Vorsitzende", is_treasurer: false })).toBe(false)
    expect(canCloseVoting({ role_label: "Vorsitzender", is_treasurer: false })).toBe(false)
    expect(canCloseVoting({ role_label: "Beisitzer", can_write: true, is_treasurer: false })).toBe(false)
    expect(chosenArea(null)).toBe("read")
    expect(chosenArea("")).toBe("read")
    expect(chosenArea("write")).toBe("write")
    expect(chosenArea("none")).toBe("none")
    expect(chosenArea("nein")).toBe("")
    expect(boardAreasForRole("Stellvertretender Vorsitz")).toEqual({
      documentsAccess: "write",
      changesAccess: "read",
      mailsAccess: "write",
      emailsAccess: "read",
      statsAccess: "read",
      ledgerAccess: "read",
      backupAccess: "write",
    })
    expect(boardAreasForRole("Kasse").documentsAccess).toBe("read")
    expect(boardAreasForRole("Kasse").backupAccess).toBe("write")
    expect(areaLevel(null, "documents_access")).toBe("none")
    expect(areaLevel({ join_link: true, role_label: "Vorsitz" }, "mails_access")).toBe("none")
    expect(areaLevel({ role_label: "Vorsitz" }, "stats_access")).toBe("read")
    expect(areaLevel({ role_label: "Vorsitz" }, "documents_access")).toBe("write")
    expect(areaLevel({ role_label: "Beisitz" }, "changes_access")).toBe("read")
    expect(areaLevel({ changes_access: "none" }, "changes_access")).toBe("none")
    expect(areaLevel({ changes_access: "write" }, "changes_access")).toBe("read")
    expect(areaLevel({ changes_access: "sonst" }, "changes_access")).toBe("read")
    expect(areaLevel({ stats_access: "none" }, "stats_access")).toBe("none")
    expect(areaLevel({ documents_access: "none" }, "documents_access")).toBe("none")
    expect(areaLevel({ mails_access: "none", role_label: "Vorsitz" }, "mails_access")).toBe("none")
    expect(areaLevel({ role_label: "Beisitz" }, "backup_access")).toBe("write")
    expect(areaLevel({ backup_access: "read" }, "backup_access")).toBe("read")
    expect(areaLevel({ backup_access: "none" }, "backup_access")).toBe("none")
    expect(canReadDocuments({})).toBe(true)
    expect(canReadDocuments({ documents_access: "none" })).toBe(false)
    expect(canReadMails({ mails_access: "none" })).toBe(false)
    expect(applicationsLevel({ can_write: true })).toBe("write")
    expect(applicationsLevel({ can_write: false })).toBe("read")
    expect(applicationsLevel({ can_write: true, applications_access: "none" })).toBe("none")
    expect(canReadApplications(null)).toBe(false)
    expect(canReadApplications({ can_write: false })).toBe(true)
    expect(canReadApplications({ applications_access: "none" })).toBe(false)
    expect(openBoardPath({ can_write: true })).toBe("/")
    expect(openBoardPath({ applications_access: "none", members_access: "read" })).toBe("/mitglieder")
    expect(openBoardPath({ applications_access: "none", members_access: "none", documents_access: "none", changes_access: "none", mails_access: "none", emails_access: "none", stats_access: "none", ledger_access: "none", backup_access: "none" })).toBe("")
    expect(openBoardPath({ applications_access: "none", members_access: "none", documents_access: "none", changes_access: "none", mails_access: "none", emails_access: "none", stats_access: "none", ledger_access: "read" })).toBe("/einnahmen")
    expect(canReadChanges(null)).toBe(false)
    expect(canReadChanges({ changes_access: "none" })).toBe(false)
    expect(canReadChanges({ changes_access: "write" })).toBe(true)
    expect(canReadMails({ mails_access: "read" })).toBe(true)
    expect(canReadSentMails(null)).toBe(false)
    expect(canReadSentMails({ emails_access: "none" })).toBe(false)
    expect(canReadSentMails({ emails_access: "read" })).toBe(true)
    expect(canReadSentMails({ emails_access: "write" })).toBe(true)
    expect(canReadStats({ stats_access: "write" })).toBe(true)
    expect(canReadStats({ stats_access: "none" })).toBe(false)
    expect(canReadLedger(null)).toBe(false)
    expect(canReadLedger({ join_link: true, ledger_access: "read" })).toBe(false)
    expect(canReadLedger({ ledger_access: "none" })).toBe(false)
    expect(canReadLedger({ ledger_access: "read" })).toBe(true)
    expect(canReadLedger({ ledger_access: "write" })).toBe(true)
    expect(canWriteLedger(null)).toBe(false)
    expect(canWriteLedger({ join_link: true, is_treasurer: true, ledger_access: "read" })).toBe(false)
    expect(canWriteLedger({ is_treasurer: true, ledger_access: "none" })).toBe(false)
    expect(canWriteLedger({ role_label: "Kassenprüfung", ledger_access: "read" })).toBe(false)
    expect(canWriteLedger({ role_label: "Schatzmeisterin" })).toBe(true)
    expect(canWriteLedger({ is_treasurer: true, role_label: "Kasse" })).toBe(true)
    expect(canSendMemberMail({ members_access: "read", role_label: "Beisitz" })).toBe(false)
    expect(canSendMemberMail({ members_access: "write", role_label: "Mitgliederverwaltung" })).toBe(true)
    expect(canSendMemberMail({ members_access: "read", is_treasurer: true })).toBe(true)
    expect(canSendMemberMail({ members_access: "none", is_treasurer: true })).toBe(false)
    expect(canExportSepa({ members_access: "read", role_label: "Beisitz" })).toBe(false)
    expect(canExportSepa({ members_access: "write" })).toBe(true)
    expect(canExportSepa({ members_access: "read", role_label: "Schatzmeister" })).toBe(true)
    expect(canModerateChat(null)).toBe(false)
    expect(canModerateChat({ join_link: true, role_label: "Vorsitz" })).toBe(false)
    expect(canModerateChat({ role_label: "Vorsitzende" })).toBe(true)
    expect(canModerateChat({ role_label: "Beisitzer", can_write: true })).toBe(false)
    expect(canManageBackup(null)).toBe(false)
    expect(canManageBackup({ join_link: true, role_label: "Vorsitz" })).toBe(false)
    expect(canManageBackup({ role_label: "Vorsitzende" })).toBe(true)
    expect(canManageBackup({ role_label: "Beisitzer" })).toBe(true)
    expect(canManageBackup({ role_label: "Beisitzer", backup_access: "read" })).toBe(false)
    expect(canManageBackup({ role_label: "Beisitzer", backup_access: "none" })).toBe(false)
    expect(canReadBackup({ role_label: "Beisitzer", backup_access: "read" })).toBe(true)
    expect(canReadBackup({ backup_access: "none" })).toBe(false)
    expect(openBoardPath({ role_label: "Vorsitzende", applications_access: "none", members_access: "none", documents_access: "none", changes_access: "none", mails_access: "none", emails_access: "none", stats_access: "none", ledger_access: "none" })).toBe("/backup")
    expect(openBoardPath({ role_label: "Beisitzer", applications_access: "none", members_access: "none", documents_access: "none", changes_access: "none", mails_access: "none", emails_access: "none", stats_access: "none", ledger_access: "none", backup_access: "write" })).toBe("/backup")
    expect(areaLevel({ ledger_access: "write" }, "ledger_access")).toBe("read")
    expect(canWriteDocuments({ documents_access: "write" })).toBe(true)
    expect(canWriteChanges({ changes_access: "read" })).toBe(false)
    expect(canWriteChanges({ changes_access: "write" })).toBe(false)
    expect(canWriteMails({ role_label: "Stellvertretende Vorsitzende" })).toBe(true)
    expect(canWriteMails({ role_label: "Stellvertretende Vorsitzende", mails_access: "read" })).toBe(false)
    expect(canWriteStats({ stats_access: "write" })).toBe(false)
    expect(isMembersAdmin({ role_label: "Mitgliederverwaltung" })).toBe(true)
    expect(isMembersAdmin({ role_label: "Beisitzer im Vorstand, Mitgliederverwaltung" })).toBe(true)
    expect(isMembersAdmin({ role_label: "Vorsitz" })).toBe(false)
    expect(boardRoles.map(([, label]) => label)).toEqual([
      "Vorsitzende(r)",
      "stellvertretende(r) Vorsitzende(r)",
      "Schatzmeister",
      "Beisitzer im Vorstand",
      "Kassenprüfung",
      "Mitgliederverwaltung",
    ])
    expect(roleLabelFromIds([])).toBe("")
    expect(roleLabelFromIds(["fremd", "schatzmeister", "vorsitz"])).toBe("Vorsitzende(r), Schatzmeister")
    expect(roleLabelFromIds(["mitglieder"])).toBe("Mitgliederverwaltung")
    expect(isMembersAdmin({ join_link: true })).toBe(false)
    expect(isJoinAccount({ join_link: true })).toBe(true)
    expect(isJoinAccount(null)).toBe(false)
  })
})

describe("join form helpers", () => {
  it("teilt Beitrag, Mail und IBAN fuer beide Formulare", () => {
    expect(joinContributionState("25", "").contributionOk).toBe(true)
    expect(joinContributionState("custom", "10").belowMinimum).toBe(true)
    expect(joinContributionState("custom", "10").contributionOk).toBe(false)
    expect(joinContributionState("custom", "10", { allowBelowMinimum: true }).contributionOk).toBe(true)
    expect(joinAccountState("").holderMissing).toBe(true)
    expect(joinAccountState("Ada Zed").holder).toBe("Ada Zed")
    expect(joinAccountState("Ada Zed").nameInvalid).toBe(false)
    expect(joinAccountState("X").nameInvalid).toBe(true)
    expect(joinAccountState("X").holderMissing).toBe(true)
    expect(joinAccountState("Abcd").nameInvalid).toBe(true)
    expect(joinAccountState("Abcde").nameInvalid).toBe(false)
    expect(joinAccountState("A".repeat(171)).nameInvalid).toBe(true)
    expect(joinAccountState("comdirect bank Quickborn", "Commerzbank").holder).toBe("")
    expect(joinAccountState("comdirect bank Quickborn", "Commerzbank").nameInvalid).toBe(true)
    expect(joinMailState("a@yopmail.com").disposable).toBe(true)
    expect(joinMailState("ada@example.de").emailOk).toBe(true)
    const german = iban("DE", "200505500000000001")
    const swiss = iban("CH", "00762ABCDEF123456")
    expect(joinIbanState(german, "", { name: "Haspa" }, false).bankOk).toBe(true)
    expect(joinIbanState(german, "", null, false).bankOk).toBe(false)
    expect(joinIbanState(swiss, "NOPE", null, false).bicBad).toBe(true)
    expect(joinIbanState(swiss, "DEUTCHZZ", null, false).needsBic).toBe(true)
    expect(joinIbanReady(swiss, null, false).accountOk).toBe(true)
    expect(joinIbanReady(swiss, null, false).ibanInfo.eea).toBe(false)
    expect(joinFormReady({
      holder: "Ada",
      emailOk: true,
      contributionOk: true,
      ibanInfo: { country: "DE" },
      bankOk: true,
      looking: false,
      disposable: false,
      nameInvalid: false,
    })).toBe(true)
    expect(joinFormReady({
      holder: "Ada",
      emailOk: true,
      contributionOk: true,
      ibanInfo: { country: "DE" },
      bankOk: true,
      looking: false,
      disposable: true,
      nameInvalid: false,
    })).toBe(false)
  })
})

describe("list query, mandate, mail text", () => {
  it("baut Adressen und Texte", () => {
    expect(cleanFilter("offen")).toBe("offen")
    expect(cleanFilter("anders")).toBe("")
    expect(boardHref()).toBe("/")
    expect(boardHref({ sort: "asc", filter: "genehmigt", hinweis: "ok", edit: 4 })).toBe("/?sort=asc&filter=genehmigt&hinweis=ok&edit=4")
    expect(boardHref({ filter: "nein" })).toBe("/")
    expect(boardHref({ anzahl: 10 })).toBe("/")
    expect(boardHref({ sort: "asc", filter: "offen", anzahl: 20 })).toBe("/?sort=asc&filter=offen&anzahl=20")
    expect(boardHref({ anzahl: "x" })).toBe("/")
    expect(closedLimit(undefined)).toBe(10)
    expect(closedLimit("nein")).toBe(10)
    expect(closedLimit(3)).toBe(10)
    expect(closedLimit(10.5)).toBe(10)
    expect(closedLimit(25)).toBe(25)
    expect(closedLimit(1001)).toBe(1000)
    const openApplication = { id: 1, application_date: "2024-01-01", voting_closed: false }
    const sameDay = Array.from({ length: 11 }, (_, index) => ({
      id: index + 2,
      application_date: "2024-02-01",
      voting_closed: true,
    }))
    const early = { id: 99, application_date: "2023-12-01", voting_closed: true }
    const listed = [sameDay[0], openApplication, early, ...sameDay.slice(1)]
    const first = limitClosed(listed, 10, { sort: "asc" })
    expect(first.applications.map((item) => item.id)).toEqual([1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(first.moreHref).toBe("/?sort=asc&anzahl=20")
    const all = limitClosed(listed, 20)
    expect(all.applications).toHaveLength(13)
    expect(all.moreHref).toBe("")
    const counted = limitClosed(listed, 10, { sort: "asc", closedTotal: 30 })
    expect(counted.moreHref).toBe("/?sort=asc&anzahl=20")
    expect(limitClosed([openApplication], 10, { closedTotal: 30 }).moreHref).toBe("/?anzahl=20")
    expect(limitClosed([openApplication], 10, { filter: "offen", closedTotal: 30 }).moreHref).toBe("")
    const capped = limitClosed(
      Array.from({ length: 1001 }, (_, index) => ({ id: index + 1, application_date: "2024-03-01", voting_closed: true })),
      1000,
    )
    expect(capped.applications).toHaveLength(1000)
    expect(capped.moreHref).toBe("")
    expect(documentSort("desc")).toBe("desc")
    expect(documentSort(["desc"])).toBe("desc")
    expect(documentSort("auf")).toBe("asc")
    expect(documentColumn("datum")).toBe("datum")
    expect(documentColumn(["name"])).toBe("name")
    expect(documentColumn("Datum")).toBe("name")
    expect(documentDay("")).toBe("")
    expect(documentDay(null)).toBe("")
    expect(documentDay("2026-02-31")).toBeNull()
    expect(documentDay("06.05.2024")).toBeNull()
    expect(documentDay("2026-04-01")).toBe("2026-04-01")
    expect(documentsHref()).toBe("/dokumente")
    expect(documentsHref({ sort: "desc", hinweis: "datei" })).toBe("/dokumente?sort=desc&hinweis=datei")
    expect(documentsHref({ hinweis: "recht" })).toBe("/dokumente?hinweis=recht")
    expect(documentsHref({ column: "datum", sort: "desc", hinweis: "datum" })).toBe("/dokumente?spalte=datum&sort=desc&hinweis=datum")
    expect(documentsHref({ vorschau: 23 })).toBe("/dokumente?vorschau=23")
    expect(documentsHref({ vorschau: "x" })).toBe("/dokumente")
    const older = { id: 1, name: "Sitzung 2.pdf" }
    const newer = { id: 3, name: "Sitzung 2.pdf" }
    const later = { id: 2, name: "Sitzung 10.pdf" }
    expect(compareDocuments(older, later, "asc")).toBeLessThan(0)
    expect(compareDocuments(later, older, "desc")).toBeLessThan(0)
    expect(compareDocuments(older, newer, "asc")).toBeLessThan(0)
    expect(compareDocuments(newer, older, "desc")).toBeLessThan(0)
    expect(compareDocuments({ id: 4 }, { id: 4, name: null }, "asc")).toBe(0)
    const datedEarly = { id: 1, name: "Z.pdf", date: "2024-01-01" }
    const late = { id: 2, name: "A.pdf", date: "2024-06-01" }
    const same = { id: 3, name: "A.pdf", date: "2024-01-01" }
    expect(compareDocuments(datedEarly, late, "asc", "datum")).toBeLessThan(0)
    expect(compareDocuments(late, datedEarly, "desc", "datum")).toBeLessThan(0)
    expect(compareDocuments(datedEarly, same, "asc", "datum")).toBeGreaterThan(0)
    expect(compareDocuments({ id: 5, name: "A", date: "" }, { id: 6, name: "A", date: "2024-01-01" }, "asc", "datum")).toBeLessThan(0)
    expect(compareDocuments(datedEarly, late, "asc", "name")).toBeGreaterThan(0)
    expect(mandateText({ amount: "25 EUR", accountHolder: "Ada", memberNumber: "7" })).toMatch(/Ada/)
    expect(mandateText({ amount: "25 EUR", accountHolder: "Ada", memberNumber: "7" })).toMatch(/DE64ZZZ00000104062/)
    expect(mandateText({ amount: "25 EUR", accountHolder: "Ada", memberNumber: "7" })).toMatch(/Mandatsreferenz lautet 7Schulverein/)
    expect(mandateText({})).toMatch(/Kontoinhaber ist \./)
    expect(mandateText({})).not.toMatch(/Mandatsreferenz/)
    expect(mandateReference("7")).toBe("7Schulverein")
    expect(mandateReference(" 2485 ")).toBe("2485Schulverein")
    expect(mandateReference("")).toBe("")
    expect(mandateReference(null)).toBe("")
    expect(renderMail("Hallo {Vorname}\n{Unbekannt}", { Vorname: "Ada\nLovelace", Unbekannt: "x" })).toBe("Hallo Ada Lovelace\n{Unbekannt}")
    expect(renderMail(null, {})).toBe("")
    expect(renderMail("{Name}", {})).toBe("")
    expect(renderMail("{Datum} {Antragsteller} {Zweck} {Betrag}", {
      Datum: "01.02.26",
      Antragsteller: "Ada\nLovelace",
      Zweck: "Bücher",
      Betrag: "12,50 €",
    })).toBe("01.02.26 Ada Lovelace Bücher 12,50 €")
    expect(renderMail("Bericht:\n{Protokoll}", { Protokoll: "Zeile 1\nZeile 2" })).toBe(
      "Bericht:\nZeile 1\nZeile 2"
    )
    expect(renderMail("{Protokoll}", {})).toBe("")
    expect(templateDefaults.map((item) => item.id)).toContain("beitritt")
    expect(templateDefaults.map((item) => item.id)).toContain("beitritt-fehler")
    const neuesMitglied = templateDefaults.find((item) => item.id === "neues-mitglied")
    expect(neuesMitglied.body).toContain(":-)")
    expect(neuesMitglied.body).not.toMatch(/:-\)\s*:-\)/)
    expect(neuesMitglied.body).toContain("{Anzahl}")
    expect(templatePlaceholderNotes["neues-mitglied"]).toMatch(/\{Anzahl\}/)
    expect(templatePlaceholderNotes["neues-mitglied"]).toMatch(/ohne CC/)
    expect(renderMail("Mitglieder: {Anzahl}", { Anzahl: undefined })).toBe("Mitglieder: ")
    expect(renderMail("Mitglieder: {Anzahl}", { Anzahl: "undefined" })).toBe("Mitglieder: ")
    expect(renderMail("Mitglieder: {Anzahl}", { Anzahl: 4 })).toBe("Mitglieder: 4")
    const failureMail = templateDefaults.find((item) => item.id === "beitritt-fehler")
    expect(failureMail.subject).toContain("{Kontoinhaber}")
    expect(failureMail.body).toContain("{Protokoll}")
    const exitMail = templateDefaults.find((item) => item.id === "austritt")
    expect(exitMail.subject).toBe("Bestätigung deines Austritts: {Kontoinhaber}")
    expect(renderMail(exitMail.subject, { Kontoinhaber: "Ada Zed" })).toBe(
      "Bestätigung deines Austritts: Ada Zed"
    )
    const applicationMail = templateDefaults.find((item) => item.id === "neuer-antrag")
    expect(applicationMail.subject).toContain("{Antragsteller}")
    expect(applicationMail.body).toContain("automatisch erstellt")
    expect(applicationMail.body).toContain("nicht verarbeitet")
    const approvedMail = templateDefaults.find((item) => item.id === "antrag-genehmigt")
    expect(approvedMail.subject).toBe("Ihr Förderantrag wurde genehmigt: {Zweck}")
    expect(renderMail(approvedMail.subject, { Zweck: "Bücher" })).toBe(
      "Ihr Förderantrag wurde genehmigt: Bücher"
    )
    expect(approvedMail.body).toContain("{Zweck}")
    expect(approvedMail.body).toContain("{Betrag}")
    expect(approvedMail.body).toContain("schulverein@gymnasium-heidberg.de")
    expect(approvedMail.body).toContain("automatisch erstellt")
    const debitNotice = templateDefaults.find((item) => item.id === "vorankuendigung")
    expect(debitNotice.subject).toBe("Vorankündigung der Abbuchung")
    expect(debitNotice.body).toContain("schulverein@gymnasium-heidberg.de")
    expect(debitNotice.body).toContain("automatisch erstellt")
    expect(debitNotice.body).toContain("nicht verarbeitet")
    expect(debitNotice.body).not.toContain("in Höhe von")
    expect(debitNotice.body).not.toContain("{Beitrag}")
    expect(cleanChatText()).toBe("")
    expect(cleanChatText(null)).toBe("")
    expect(cleanChatText("  ")).toBe("")
    expect(cleanChatText("a".repeat(501))).toBe("")
    expect(cleanChatText(" Hallo ")).toBe("Hallo")
    expect(freshChatNotices(null, undefined)).toEqual({ known: [], lines: [] })
    expect(freshChatNotices(null, [{ id: 1, userId: 4, name: "Meike" }])).toEqual({ known: [1], lines: [] })
    expect(freshChatNotices([1], [
      null,
      { name: "Ida" },
      { id: null, name: "Ida" },
      { id: 1, userId: 4, name: "Meike" },
      { id: 2, userId: 4, name: "Meike" },
      { id: 3, userId: 8, name: "  " },
      { id: 7 },
      { id: 4, name: "Ida" },
      { id: 5, userId: 9, name: "Ida" },
      { id: 6, userId: 3, name: "Bea" },
    ], 4)).toEqual({
      known: [1, 2, 3, 7, 4, 5, 6],
      lines: ["Eine neue Nachricht im Chat von Ida.", "Eine neue Nachricht im Chat von Bea."],
    })
    expect(freshChatNotices([1], [{ id: 2, userId: 8, name: "Ida" }], "8")).toEqual({ known: [2], lines: [] })
    expect(freshChatNotices([1], [{ id: 2, userId: 4, name: "Ida" }], 4)).toEqual({ known: [2], lines: [] })
    expect(freshChatNotices([1], [
      { id: 2, userId: 4, name: "Ida" },
      { id: 3, userId: 9, name: "Ida" },
    ], 4).lines).toEqual(["Eine neue Nachricht im Chat von Ida."])
    expect(freshChatNotices([1], [{ id: 2, userId: 4, name: "Max" }], null).lines).toEqual(["Eine neue Nachricht im Chat von Max."])
    const people = [{ id: 8, name: "Ida" }, { id: 1, name: "Ada" }, { id: 3, name: "Müller" }, { id: 5, name: "Anna" }, { id: 6, name: "Anna Maria" }]
    expect(mentionRecipients("Hallo @Ida", people, 1).map((person) => person.id)).toEqual([8])
    expect(mentionRecipients("@Ada", people, 1)).toEqual([])
    expect(mentionRecipients("mail@ida.de und siehe@Ida", people, 1)).toEqual([])
    expect(mentionRecipients("@Idaho", people, 1)).toEqual([])
    expect(mentionRecipients("@Ida.de", people, 1)).toEqual([])
    expect(mentionRecipients("@müller", people, 1).map((person) => person.name)).toEqual(["Müller"])
    expect(mentionRecipients("@Anna Maria!", people, 1).map((person) => person.id)).toEqual([6])
    expect(mentionRecipients("@Ida.", people, 1).map((person) => person.id)).toEqual([8])
    expect(chatMentionParts("Hallo @Ida", people)).toEqual([
      { text: "Hallo ", mention: false },
      { text: "@Ida", mention: true },
    ])
    expect(chatMentionParts("@ida", ["Ida"])).toEqual([{ text: "@ida", mention: true }])
    expect(chatMentionParts("mail@ida.de und siehe@Ida", people).some((part) => part.mention)).toBe(false)
    expect(chatMentionParts("@Idaho", people)).toEqual([{ text: "@Idaho", mention: false }])
    expect(chatMentionParts("@Zoe", people)).toEqual([{ text: "@Zoe", mention: false }])
    expect(chatMentionParts("@Ida.de", people)).toEqual([{ text: "@Ida.de", mention: false }])
    expect(chatMentionParts("@müller", people)).toEqual([{ text: "@müller", mention: true }])
    expect(chatMentionParts("@Anna Maria!", people)).toEqual([
      { text: "@Anna Maria", mention: true },
      { text: "!", mention: false },
    ])
    expect(chatMentionParts("@Ida.", people)).toEqual([
      { text: "@Ida", mention: true },
      { text: ".", mention: false },
    ])
    expect(chatMentionParts(null, null)).toEqual([{ text: "", mention: false }])
    expect(arrivedNames(null, undefined)).toEqual({ known: [], names: [] })
    expect(arrivedNames(null, [{ id: 1, name: "Meike" }])).toEqual({ known: [1], names: [] })
    expect(arrivedNames([1], [{ id: 1, name: "Meike" }, { id: 2, name: " Ida " }])).toEqual({ known: [1, 2], names: ["Ida"] })
    expect(arrivedNames([1], [null, { id: 2, name: "  " }, { id: 2, name: "Ida" }, { id: 4, name: null }, { id: 3, name: "Bea" }])).toEqual({
      known: [undefined, 2, 2, 4, 3],
      names: ["Ida", "Bea"],
    })
    expect(onlineRoster()).toBe("")
    expect(onlineRoster(" Max ", null)).toBe("Max (du)")
    expect(onlineRoster("", [{ name: "Ida" }, null, { name: " " }, { name: null }])).toBe("Ida")
    expect(onlineRoster("Max", [{ name: "Ida" }])).toBe("Max (du), Ida")
    expect(onlineNotice([])).toBe("")
    expect(onlineNotice(["Ada", ""])).toBe("Ada ist online.")
    expect(onlineNotice(["Ada", "Bea"])).toBe("Ada und Bea sind online.")
    expect(onlineNotice(["Ada", "Bea", "Cleo"])).toBe("Ada, Bea und Cleo sind online.")
    expect(typingLine([])).toBe("")
    expect(typingLine(["", "  "])).toBe("")
    expect(typingLine(["Anna", "Anna"])).toBe("Anna schreibt...")
    expect(typingLine(["Anna", "Ben"])).toBe("Anna und Ben schreiben...")
    expect(typingLine(["Anna", "Ben", "Cleo"])).toBe("Anna, Ben und weitere schreiben...")
    expect(chatTime("")).toBe("")
    expect(chatTime("kein")).toBe("")
    expect(chatTime("2026-12-05T09:00:00Z")).toBe("10:00")
    expect(chatCreatedAt("kein")).toBe("")
    expect(chatCreatedAt("2026-12-05T09:00:00Z")).toBe("2026-12-05T09:00:00.000Z")
    const now = Date.parse("2026-12-29T12:00:00Z")
    expect(freshChatMessages(null, now)).toEqual([])
    expect(
      freshChatMessages(
        [
          { id: 1, createdAt: "2026-12-29T11:54:00Z" },
          { id: 2, createdAt: "2026-12-29T11:56:00Z" },
          { id: 3 },
        ],
        now
      ).map((message) => message.id)
    ).toEqual([2, 3])
  })
})

describe("iban", () => {
  const german = iban("DE", "200505500000000001")
  const british = iban("GB", "WEST12345698765432")

  it("unterscheidet leere, unfertige und ungueltige Eingaben", () => {
    expect(cleanIban()).toBe("")
    expect(ibanEntryState()).toBe("empty")
    expect(ibanEntryState("GB001")).toBe("invalid")
    expect(ibanEntryState("FR1420041010050500013M02606")).toBe("valid")
    expect(ibanEntryState("")).toBe("empty")
    expect(ibanEntryState("   ")).toBe("empty")
    expect(ibanEntryState("1")).toBe("invalid")
    expect(ibanEntryState("!!!")).toBe("invalid")
    expect(ibanEntryState("D")).toBe("partial")
    expect(ibanEntryState("D1")).toBe("invalid")
    expect(ibanEntryState("TR")).toBe("invalid")
    expect(ibanEntryState("DE8")).toBe("partial")
    expect(ibanEntryState("DEA")).toBe("invalid")
    expect(ibanEntryState("DE89A")).toBe("invalid")
    expect(ibanEntryState(`${german}1`)).toBe("invalid")
    expect(ibanEntryState(`${german.slice(0, -1)}${german.endsWith("0") ? "1" : "0"}`)).toBe("invalid")
    expect(ibanEntryState(german)).toBe("valid")
    expect(ibanEntryState(`  ${german.toLowerCase()} `)).toBe("valid")
    expect(validSepaIban(german)).toBe(true)
    expect(validGermanIban(german)).toBe(true)
    expect(validGermanIban(british)).toBe(false)
    expect(sepaIbanParts(british)).toMatchObject({ country: "GB", eea: false })
    expect(germanIbanParts(german).bankCode).toBe("20050550")
    expect(germanIbanParts(british)).toBeNull()
    expect(cleanIban("de89 3704")).toBe("DE893704")
    expect(maskIban("DE89")).toBe("")
    expect(maskIban(german)).toBe(`${german.slice(0, 4)} •••• ${german.slice(-4)}`)
  })
})

describe("receipts and voters", () => {
  it("nimmt nur erlaubte Belege an", () => {
    expect(safeReceiptName("C:\\ordner\\mein beleg.pdf")).toBe("mein beleg.pdf")
    expect(safeReceiptName("a/b\n\"x.png")).toBe("bx.png")
    expect(safeReceiptName("***")).toBe("___")
    expect(safeReceiptName("")).toBe("beleg")
    const signatures = {
      jpg: [0xff, 0xd8, 0xff],
      jpeg: [0xff, 0xd8, 0xff],
      png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      gif: [...Buffer.from("GIF89a")],
      webp: [...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")],
      heic: [0, 0, 0, 24, ...Buffer.from("ftypheic")],
      heif: [0, 0, 0, 24, ...Buffer.from("ftypmif1")],
      pdf: [...Buffer.from("%PDF-")],
    }
    for (const [extension, bytes] of Object.entries(signatures)) {
      const buffer = Buffer.from(bytes)
      expect(acceptReceipt({ name: `bild.${extension}`, size: buffer.length }, buffer)?.type).toBeTruthy()
    }
    const gif87 = Buffer.from("GIF87a")
    expect(acceptReceipt({ name: "alt.gif", size: gif87.length }, gif87)?.type).toBe("image/gif")
    const png = Buffer.from(signatures.png)
    expect(acceptReceipt({ name: "bild.png", size: png.length }, Uint8Array.from(png))?.type).toBe("image/png")
    expect(acceptReceipt({ name: "bild.png", size: png.length }, Buffer.from("%PDF-"))).toBeNull()
    expect(acceptReceipt({ name: "bild.png", size: png.length }, Buffer.alloc(png.length))).toBeNull()
    expect(acceptReceipt({ name: "bild.png", size: 4 }, png)).toBeNull()
    expect(acceptReceipt({ name: "bild.png", size: png.length }, "png")).toBeNull()
    expect(fileMatchesSignature("image/gif", Buffer.from("GIF86a"))).toBe(false)
    expect(fileMatchesSignature("image/jpeg", Buffer.from([0xff, 0xd8, 0x00]))).toBe(false)
    expect(fileMatchesSignature("image/jpeg", Buffer.from([0xff]))).toBe(false)
    expect(fileMatchesSignature("image/png", Buffer.from([0x89, 0x50]))).toBe(false)
    expect(fileMatchesSignature("image/webp", Buffer.from("RIFFxxxxXXXX"))).toBe(false)
    expect(fileMatchesSignature("image/webp", Buffer.from("XXXX"))).toBe(false)
    expect(fileMatchesSignature("image/heic", Buffer.from("short"))).toBe(false)
    expect(fileMatchesSignature("image/heic", Buffer.alloc(12, 1))).toBe(false)
    expect(fileMatchesSignature("image/heif", Buffer.concat([Buffer.alloc(4), Buffer.from("ftypmp41")]))).toBe(false)
    expect(fileMatchesSignature("application/pdf", Buffer.from("%PDF"))).toBe(false)
    expect(fileMatchesSignature("text/plain", Buffer.from("%PDF-"))).toBe(false)
    expect(fileMatchesSignature("application/pdf", null)).toBe(false)
    expect(acceptReceipt({ name: "note.txt", size: 10 }, Buffer.from("hello"))).toBeNull()
    expect(acceptReceipt({ name: "bild.png", size: 0 }, png)).toBeNull()
    expect(acceptReceipt({ name: "bild.png", size: maxReceiptBytes + 1 }, png)).toBeNull()
    expect(acceptReceipt(null)).toBeNull()
    expect(acceptReceipt({ name: "bild.png", size: png.length })).toBeNull()
    expect(receiptDisposition("Ärger.pdf")).toContain("filename=\"_rger.pdf\"")
    expect(receiptDisposition("a\\b\".pdf")).toContain("filename=\"b.pdf\"")
  })

  it("ordnet Abstimmende", () => {
    const applications = [{ voters: [{ id: 2, name: "Bea" }, { id: 3, name: "Cleo" }] }]
    expect(voterColumns(applications, [{ id: 1, name: "Ada" }, { id: 2, name: "Bea" }])).toEqual([
      { id: 2, name: "Bea" },
      { id: 3, name: "Cleo" },
    ])
    expect(voterColumns([{ voters: null }], [])).toEqual([])
    expect(isVoteParticipant({ voters: [{ id: 2 }] }, 2)).toBe(true)
    expect(isVoteParticipant({}, 2)).toBe(false)
  })
})

describe("membership stats and disposable mail", () => {
  it("zaehlt Ein- und Austritte", () => {
    const stats = membershipStats([
      { joinedOn: "2018-01-01", leftOn: "2020-01-01" },
      { joinedOn: "2024-05-01", leftOn: "" },
      { joinedOn: "kein", leftOn: "2019-01-01" },
      { joinedOn: "1980-01-01", leftOn: "2019-01-01" },
      { joinedOn: null, leftOn: "2022-01-01" },
      { joinedOn: "2021-01-01", leftOn: "2020-01-01" },
    ], 2026)
    expect(stats.undated).toBe(2)
    expect(stats.years[0].year).toBe(1980)
    const counted = membershipStats([{ joinedOn: "", leftOn: "" }, { joinedOn: "1980-01-01", leftOn: "" }], 2026)
    expect(counted.years.find((row) => row.year === 2026).stock).toBe(2)
    expect(stats.periods[0].label).toBe("2026")
    expect(stats.periods[3].label).toBe("Seit Beginn")
    const empty = membershipStats([], 2026)
    expect(empty.years.map((row) => row.year)).toEqual([2026])
    expect(currentYear(new Date("2026-01-15T12:00:00Z"))).toBe(2026)
  })

  it("erkennt Wegwerfadressen", () => {
    expect(isDisposableEmail("ada@yopmail.com")).toBe(true)
    expect(isDisposableEmail("ada@mail.yopmail.com")).toBe(true)
    expect(isDisposableEmail("ada@example.com")).toBe(false)
    expect(isDisposableEmail("ada")).toBe(false)
    expect(isDisposableEmail("ada@")).toBe(false)
    expect(isDisposableEmail("@yopmail.com")).toBe(false)
    expect(isDisposableEmail("ada@localhost")).toBe(false)
    expect(isDisposableEmail("ada@yopmail.com.")).toBe(true)
    expect(isDisposableEmail()).toBe(false)
  })
})

describe("secrets and join seal", () => {
  it("hasht, ver- und entschluesselt", () => {
    expect(sessionDays).toBe(30)
    expect(hashSecret("abc")).toHaveLength(64)
    expect(rateHash("join-ip:1")).toHaveLength(64)
    expect(rateHash("join-ip:1")).not.toBe(hashSecret("join-ip:1"))
    const hidden = encryptMember({ name: "Ada" })
    expect(hidden.startsWith("m1.")).toBe(true)
    expect(isVersionedMemberSecret(hidden)).toBe(true)
    expect(isVersionedMemberSecret(null)).toBe(false)
    expect(isVersionedMemberSecret(hidden.slice(3))).toBe(false)
    expect(isVersionedIbanSecret(undefined)).toBe(false)
    expect(decryptMember(hidden)).toEqual({ name: "Ada" })
    expect(decryptMember(hidden.slice(3))).toEqual({ name: "Ada" })
    expect(() => decryptMember("kurz")).toThrow()
    const saved = process.env.MEMBER_DATA_KEY
    delete process.env.MEMBER_DATA_KEY
    expect(() => rateHash("join-ip:1")).toThrow(/MEMBER_DATA_KEY/)
    expect(() => encryptMember({ name: "Ada" })).toThrow(/MEMBER_DATA_KEY/)
    expect(() => decryptMember()).toThrow()
    process.env.MEMBER_DATA_KEY = "zu-kurz"
    expect(() => rateHash("join-ip:1")).toThrow(/MEMBER_DATA_KEY/)
    expect(() => encryptMember({ name: "Ada" })).toThrow(/MEMBER_DATA_KEY/)
    process.env.MEMBER_DATA_KEY = saved
    const hiddenIban = encryptIban("DE41500105170123456789")
    expect(hiddenIban.startsWith("iban:m1.")).toBe(true)
    expect(isVersionedIbanSecret(hiddenIban)).toBe(true)
    expect(hiddenIban).not.toContain("DE41500105170123456789")
    expect(decryptIban(hiddenIban)).toBe("DE41500105170123456789")
    expect(decryptIban(`iban:${hiddenIban.slice("iban:m1.".length)}`)).toBe(
      "DE41500105170123456789"
    )
    expect(encryptIban("")).toBe("")
    expect(decryptIban(null)).toBe("")
    expect(decryptIban("DE00")).toBe("DE00")
    expect(() => decryptIban("iban:kurz")).toThrow(/iban/)
    delete process.env.MEMBER_DATA_KEY
    expect(() => encryptIban("DE41500105170123456789")).toThrow(/MEMBER_DATA_KEY/)
    process.env.MEMBER_DATA_KEY = saved
    const rotated = encryptMember({ name: "Rot" })
    const previous = process.env.MEMBER_DATA_KEY
    process.env.MEMBER_DATA_KEY_PREVIOUS = previous
    process.env.MEMBER_DATA_KEY = Buffer.alloc(32, 9).toString("base64")
    expect(decryptMember(rotated)).toEqual({ name: "Rot" })
    const rotatedIban = encryptIban("DE41500105170123456789")
    process.env.MEMBER_DATA_KEY_PREVIOUS = process.env.MEMBER_DATA_KEY
    process.env.MEMBER_DATA_KEY = previous
    expect(decryptIban(rotatedIban)).toBe("DE41500105170123456789")
    process.env.MEMBER_DATA_KEY_PREVIOUS = "zu-kurz"
    expect(() => decryptMember(rotated)).toThrow(/PREVIOUS/)
    delete process.env.MEMBER_DATA_KEY_PREVIOUS
    process.env.MEMBER_DATA_KEY = saved
    const hiddenBytes = encryptSecretBytes(Buffer.from([1, 2, 3]))
    expect(hiddenBytes.startsWith("m1.")).toBe(true)
    expect(Buffer.from(decryptSecretBytes(hiddenBytes))).toEqual(Buffer.from([1, 2, 3]))
    expect(Buffer.from(decryptSecretBytes(hiddenBytes.slice(3)))).toEqual(Buffer.from([1, 2, 3]))
    expect(Buffer.from(decryptSecretBytes(encryptSecretBytes([4, 5])))).toEqual(Buffer.from([4, 5]))
    expect(encryptSecretBytes().startsWith("m1.")).toBe(true)
    expect(encryptSecretBytes(null).startsWith("m1.")).toBe(true)
    expect(() => decryptSecretBytes("kurz")).toThrow(/bytes/)
    expect(() => decryptSecretBytes()).toThrow(/bytes/)
    const rotatedBytes = encryptSecretBytes(Buffer.from([9]))
    process.env.MEMBER_DATA_KEY_PREVIOUS = process.env.MEMBER_DATA_KEY
    process.env.MEMBER_DATA_KEY = Buffer.alloc(32, 9).toString("base64")
    expect(Buffer.from(decryptSecretBytes(rotatedBytes))).toEqual(Buffer.from([9]))
    process.env.MEMBER_DATA_KEY = Buffer.alloc(32, 8).toString("base64")
    process.env.MEMBER_DATA_KEY_PREVIOUS = Buffer.alloc(32, 7).toString("base64")
    expect(() => decryptSecretBytes(rotatedBytes)).toThrow()
    delete process.env.MEMBER_DATA_KEY_PREVIOUS
    process.env.MEMBER_DATA_KEY = saved
  })

  it("gibt ein Siegel aus und bewertet das Alter", () => {
    const now = 1_700_000_000_000
    const ticket = issueJoinSeal(now - 5000)
    expect(assessJoinSeal(ticket, now)).toBe("")
    expect(assessJoinSeal({ ...ticket, seal: "anders" }, now)).toBe("angaben")
    expect(assessJoinSeal({ issued: "123", nonce: ticket.nonce, seal: ticket.seal }, now)).toBe("angaben")
    expect(assessJoinSeal({ issued: ticket.issued, nonce: "kurz", seal: ticket.seal }, now)).toBe("angaben")
    expect(assessJoinSeal({}, now)).toBe("angaben")
    expect(assessJoinSeal(issueJoinSeal(now), now)).toBe("warte")
    expect(assessJoinSeal(issueJoinSeal(now - (2 * 60 * 60 * 1000) - 1), now)).toBe("alt")
    const saved = process.env.MEMBER_DATA_KEY
    delete process.env.MEMBER_DATA_KEY
    expect(() => issueJoinSeal()).toThrow(/MEMBER_DATA_KEY/)
    process.env.MEMBER_DATA_KEY = saved
  })
})

describe("csv and seal", () => {
  const german = iban("DE", "200505500000000001")
  const british = iban("GB", "WEST12345698765432")

  it("schreibt SEPA", () => {
    const sepa = membersToSepaCsv([
      { iban: german, memberNumber: 8, accountHolder: "Pending Person", pending: true, contributionCents: 2500, joinedOn: "2026-01-01" },
      { iban: german, memberNumber: 9, accountHolder: "Draft Person", draft: true, contributionCents: 2500, joinedOn: "2026-01-01" },
      { iban: german, memberNumber: 10, accountHolder: "Deleted Person", deleted: true, contributionCents: 2500, joinedOn: "2026-01-01" },
      { iban: german, memberNumber: 3, accountHolder: "Cleo", givenName: "Cleo", familyName: "Ahl", contributionCents: 100, joinedOn: "2026-01-01", bic: "" },
      { iban: german, memberNumber: "a", accountHolder: "", givenName: "Ada", familyName: "Zed", contributionCents: 2500, joinedOn: "2026-01-02", bic: "" },
      { iban: german, memberNumber: "b", familyName: "Zed", contributionCents: 2500, joinedOn: "2026-01-02", bic: "HASPDEHHXXX" },
      { iban: british, memberNumber: 1, accountHolder: "Bea", familyName: "Ahl", givenName: "Bea", contributionCents: 0, joinedOn: "kein", bic: "DEUTDEFF" },
      { iban: british, memberNumber: 2, accountHolder: "Cleo", familyName: "Ahl", givenName: "Cleo", contributionCents: 100, joinedOn: "2026-01-01", bic: "" },
      { iban: "DE89370400440532013000" },
      { iban: german, memberNumber: "c" },
      { iban: german, memberNumber: "d", givenName: "Ann" },
      { iban: german, memberNumber: "" },
      { iban: "ungueltig", memberNumber: 1, accountHolder: "Nein", familyName: "Ahl", givenName: "Nein" },
    ], 2026, new Map([[german, "HASPDEHH"]]))
    expect(sepa).toContain("HASPDEHH")
    expect(sepa).toContain("1Schulverein")
    expect(sepa).toContain("3Schulverein")
    expect(sepa).toContain("aSchulverein")
    expect(sepa).not.toContain("ungueltig")
    expect(sepa).not.toContain("Pending Person")
    expect(sepa).not.toContain("Draft Person")
    expect(sepa).not.toContain("Deleted Person")
    expect(encodeWindows1252("A€").equals(Buffer.from([65, 63]))).toBe(true)
  })

  it("maskiert Spreadsheet-Formeln in CSV-Zellen", () => {
    const member = (memberNumber, accountHolder) => ({
      iban: german,
      memberNumber,
      accountHolder,
      givenName: "Ada",
      familyName: "Ahl",
      contributionCents: 100,
      joinedOn: "2026-01-01",
      bic: "",
    })
    const csv = membersToSepaCsv(
      [member(11, "=1+1"), member(12, "@cmd"), member(13, "-x"), member(14, 'Ada; "Verein"')],
      2026,
      new Map([[german, "HASPDEHH"]])
    )
    expect(csv).toContain("\"'=1+1\"")
    expect(csv).toContain("\"'@cmd\"")
    expect(csv).toContain("\"'-x\"")
    expect(csv).toContain("\"Ada; \"\"Verein\"\"\"")
  })

  it("versiegelt eine Abstimmung", async () => {
    const record = {
      applicationId: 7,
      applicationDate: "2026-01-01",
      applicant: "Ada",
      purpose: "Werkstatt",
      amountCents: 100,
      eligibleCount: 1,
      yesCount: 1,
      noCount: 0,
      approved: true,
      closedAt: "2026-02-01T10:00:00Z",
      closedByName: "Ada",
      closedByRole: "Vorsitz",
      ballots: [{ userId: 2, name: "Bea", role: null, decision: "no" }, { userId: 1, name: "Ada", role: "Vorsitz", decision: "yes" }],
    }
    expect(canonicalInstant("2026-02-01T10:00:00.123Z")).toBe("2026-02-01T10:00:00Z")
    expect(sealProof({ ...record, closedByRole: undefined, approved: false })).toHaveLength(64)
    expect(sealProof(record)).toHaveLength(64)
    const stored = {
      application_id: 7,
      application_date: "2026-01-01",
      applicant: "Ada",
      purpose: "Werkstatt",
      amount_cents: 100,
      eligible_count: 1,
      yes_count: 1,
      no_count: 0,
      approved: true,
      closed_at: "2026-02-01T10:00:00.000Z",
      closed_by_name: "Ada",
      closed_by_role: "Vorsitz",
      proof: sealProof(record),
    }
    const ballots = [
      { user_id: 2, voter_name: "Bea", voter_role: null, decision: "no" },
      { user_id: 1, voter_name: "Ada", voter_role: "Vorsitz", decision: "yes" },
    ]
    expect(proofMatches(stored, ballots)).toBe(true)
    expect(proofMatches({ ...stored, proof: "anders" }, ballots)).toBe(false)
    const log = []
    await appendLog((text, params) => log.push({ text, params }), { action: "x", detail: "d" })
    expect(log[0].params[1]).toBe("System")
    await appendLog((text, params) => log.push({ text, params }), { user: { id: 1, name: "Ada" }, action: "x", applicationId: 4, detail: "d" })
    expect(log[1].params[0]).toBe(1)
    await appendLog((text, params) => log.push({ text, params }), {
      action: "zahlung",
      detail: "Konto DE89 3704 0044 0532 0130 00 notiert.",
    })
    expect(log[2].params[4]).toBe("Konto notiert.")
    expect(log[2].params[4]).not.toContain("DE89")

    async function sealWith(responder) {
      return sealApplication(responder, 7, { id: 1, name: "Ada", role_label: "Vorsitz" })
    }
    expect(await sealWith(async () => ({ rows: [] }))).toEqual({ error: "antrag" })
    expect(await sealWith(async (text) => {
      if (text.includes("FROM applications")) return { rows: [{ voting_closed: false }] }
      return { rows: [{ id: 1 }], rowCount: 1 }
    })).toEqual({ error: "versiegelt" })
    expect(await sealWith(async (text) => {
      if (text.includes("FROM applications")) return { rows: [{ voting_closed: true }] }
      return { rows: [], rowCount: 0 }
    })).toEqual({ error: "versiegelt" })
    expect(await sealWith(async (text) => {
      if (text.includes("FROM applications")) return { rows: [{ voting_closed: false, application_date: "2026-01-01", applicant: "A", purpose: "P", amount_cents: 1 }] }
      if (text.includes("FROM vote_records")) return { rows: [], rowCount: 0 }
      if (text.includes("FROM users")) return { rows: [{ id: 1, name: "Ada", role_label: "Vorsitz" }] }
      if (text.includes("FROM votes")) return { rows: [] }
      if (text.includes("INSERT INTO vote_records")) return { rows: [{ id: 9 }] }
      return { rows: [], rowCount: 0 }
    })).toEqual({ ok: true })
    const inserted = []
    const ok = await sealWith(async (text) => {
      inserted.push(text)
      if (text.includes("FROM applications")) return { rows: [{ voting_closed: false, application_date: "2026-01-01", applicant: "A", purpose: "P", amount_cents: 1 }] }
      if (text.includes("FROM vote_records")) return { rows: [], rowCount: 0 }
      if (text.includes("application_files")) return { rows: [{}], rowCount: 1 }
      if (text.includes("FROM users")) return { rows: [{ id: 1, name: "Ada", role_label: "Vorsitz" }, { id: 2, name: "Bea", role_label: null }] }
      if (text.includes("FROM votes")) return { rows: [{ user_id: 1, decision: "yes" }, { user_id: 2, decision: "yes" }] }
      if (text.includes("INSERT INTO vote_records")) return { rows: [{ id: 9 }] }
      return { rows: [], rowCount: 0 }
    })
    expect(ok).toEqual({ ok: true })
    expect(inserted.some((text) => text.includes("Genehmigt") || text.includes("audit_log"))).toBe(true)
    const denied = await sealWith(async (text) => {
      if (text.includes("FROM applications")) return { rows: [{ voting_closed: false, application_date: "2026-01-01", applicant: "A", purpose: "P", amount_cents: 1 }] }
      if (text.includes("FROM vote_records")) return { rows: [], rowCount: 0 }
      if (text.includes("application_files")) return { rows: [{}], rowCount: 1 }
      if (text.includes("FROM users")) return { rows: [{ id: 1, name: "Ada", role_label: null }] }
      if (text.includes("FROM votes")) return { rows: [] }
      if (text.includes("INSERT INTO vote_records")) return { rows: [{ id: 9 }] }
      return { rows: [], rowCount: 0 }
    })
    expect(denied).toEqual({ ok: true })
  })
})

const feedbackTitles = {
  de: "Hat hier etwas nicht funktioniert? Bitte schicke uns etwas Feedback - ganz lieben Dank!",
  en: "Did something not work? Please send us a note. Thank you very much!",
  es: "¿Algo no ha funcionado? Envíanos un comentario. ¡Muchas gracias!",
  fr: "Quelque chose n’a pas fonctionné ? Envoie-nous un message. Merci beaucoup !",
  hi: "कुछ काम नहीं किया? कृपया हमें लिखें। बहुत धन्यवाद!",
  bn: "কিছু কাজ করেনি? আমাদের লিখুন। অনেক ধন্যবাদ!",
  ar: "هل حدث خلل؟ أرسل لنا ملاحظة. شكرًا جزيلًا!",
  tr: "Bir şey çalışmadı mı? Bize bir not gönder. Çok teşekkürler!",
  zh: "有什么地方不行吗？请给我们写一句反馈。非常感谢！",
  vi: "Có chỗ nào không hoạt động? Hãy gửi cho chúng tôi một lời nhắn. Xin cảm ơn!",
  th: "มีอะไรใช้ไม่ได้หรือไม่ โปรดส่งข้อความถึงเรา ขอบคุณมาก",
}

describe("languages", () => {
  it("liefert jede Sprache und die passende Schrift", () => {
    expect(joinLanguages).toHaveLength(11)
    expect(joinLanguage(["en"])).toBe("en")
    expect(joinLanguage(null)).toBe("de")
    expect(joinLanguage("xx")).toBe("de")
    for (const language of joinLanguages) {
      const copy = joinCopy(language.id)
      expect(copy.title).toBeTruthy()
      expect(copy.offlineBefore).toBeTruthy()
      expect(copy.offlineLink).toBeTruthy()
      expect(copy.offlineAfter).toBeTruthy()
      expect(copy.privacy1).toMatch(/schulverein@gymnasium-heidberg.de/)
      expect(copy.sent).toContain("{email}")
      expect(copy.resent).toContain("{email}")
      expect(copy.sentAddress).toBeTruthy()
      expect(copy.resend).toBeTruthy()
      expect(copy.resendBusy).toBeTruthy()
      expect(copy.resendFail).toBeTruthy()
      expect(copy.resendRate).toBeTruthy()
      expect(copy.resendNone).toBeTruthy()
      expect(copy.feedbackTitle).toBe(feedbackTitles[language.id])
      expect(copy.accountHolderHint).toBeTruthy()
      expect(copy.accountHolderHint).not.toContain("Nicht der Name der Bank")
      expect(copy.accountHolderHint).not.toContain("Not the name of the bank")
      expect(copy.accountHolderHint).not.toContain("nombre del banco")
      expect(copy.accountHolderHint).not.toContain("nom de la banque")
      expect(copy.rejected).toContain("schulverein@gymnasium-heidberg.de")
      expect(copy.rejected).not.toContain("Die eingegebenen Daten konnten nicht gespeichert werden")
      expect(copy.rejected).not.toContain("could not be saved")
      expect(copy.rejected).not.toContain("No se han podido guardar")
      expect(copy.rejected).not.toContain("n’ont pas pu être enregistrées")
      expect(copy.rejected).not.toContain("सहेजे नहीं जा सके")
      expect(copy.rejected).not.toContain("সংরক্ষণ করা যায়নি")
      expect(copy.rejected).not.toContain("تعذر حفظ البيانات")
      expect(copy.rejected).not.toContain("kaydedilemedi")
      expect(copy.rejected).not.toContain("未能保存")
      expect(copy.rejected).not.toContain("Không lưu được")
      expect(copy.rejected).not.toContain("บันทึกข้อมูลไม่ได้")
    }
    expect(joinCopy("de").rejected).toBe("Die Mail-Adresse / IBAN / Kontoinhaber ist bereits als Mitglied eingetragen. Wenn Sie den Mitgliedsbeitrag erhöhen oder verringern möchten, schreiben Sie uns bitte eine kurze Mail an schulverein@gymnasium-heidberg.de. Dann ändern wir die Lastschrift in Ihrer Mitgliedschaft entsprechend. Vielen Dank für Ihr Verständnis! Hinterlassen Sie uns gerne unten ein Feedback. Dann melden wir uns nochmal bei Ihnen.")
    const germanOffline = joinCopy("de")
    expect(
      `${germanOffline.offlineBefore}${germanOffline.offlineLink}${germanOffline.offlineAfter}`,
    ).toBe(
      "Wenn Sie dieses online-Verfahren nicht nutzen möchten, können Sie uns weiterhin unser Beitrittsformular ausfüllen und im Schulsekretariat hinterlegen. Das online-Verfahren spart uns etwas Arbeit. Danke für Ihre Unterstützung!",
    )
    expect(joinCopy("en").rejected).not.toContain("with us")
    expect(joinCopy("fr").rejected).not.toContain("chez nous")
    expect(joinCopy("de").rejected).not.toContain("bei uns")
    expect(joinMailText("Hallo {email}", "Fallback", "")).toBe("Hallo Fallback")
    expect(joinMailText("Hallo {email}", "Fallback", "a@b.de")).toBe("Hallo a@b.de")
    expect(joinMailText("fertig", "Fallback", "a@b.de")).toBe("fertig")
    expect(joinFont("hi").text).toBe("Noto Sans Devanagari")
    expect(joinFont("bn").bold).toBe("Noto Sans Bengali Bold")
    expect(joinFont("zh").text).toBe("WenQuanYi Micro Hei")
    expect(joinFont("th").text).toBe("Noto Sans Thai")
    expect(joinFont("ar").text).toBe("Noto Sans Arabic")
    expect(joinFont("de").title).toBe("Patrick Hand")
  })
})
