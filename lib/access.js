function membersAccess(user) {
  if (!user || user.join_link === true) return "none"
  const access = String(user.members_access ?? "")
  return access === "read" || access === "write" ? access : "none"
}

export function canEditMembers(user) {
  return membersAccess(user) === "write"
}

export function canReadMembers(user) {
  const access = membersAccess(user)
  return access === "read" || access === "write"
}

function chairRole(user) {
  if (!user || user.join_link === true) return ""
  return String(user.role_label ?? "").trim().toLocaleLowerCase("de")
}

export function canAdministerUsers(user) {
  return chairRole(user).includes("vorsitz")
}

export function canInviteAssembly(user) {
  return chairRole(user).includes("vorsitz")
}

export function canWriteProtocols(user) {
  return chairRole(user).includes("vorsitz")
}

export function isMembersAdmin(user) {
  if (!user || user.join_link === true) return false
  const role = String(user.role_label ?? "").trim().toLocaleLowerCase("de")
  return role === "mitgliederverwaltung"
}

export function isJoinAccount(user) {
  return user?.join_link === true
}

export function ensureAccess() {
  return Promise.resolve()
}
