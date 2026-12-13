let task = null;

export function mailboxTask(load, key = '') {
  if (!task || task.key !== key) {
    const promise = Promise.resolve().then(() => load());
    task = { key, promise };
  }
  return task.promise;
}

export function resetMailboxTask() {
  task = null;
}

export function settleMailbox(promise, isAlive, apply, failed) {
  return promise.then(
    (result) => {
      if (isAlive()) apply(result);
    },
    () => {
      if (isAlive()) apply(failed);
    }
  );
}
