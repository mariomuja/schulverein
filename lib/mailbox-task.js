let task = null

export function mailboxTask(load) {
  if (!task) task = Promise.resolve().then(() => load())
  return task
}

export function resetMailboxTask() {
  task = null
}
