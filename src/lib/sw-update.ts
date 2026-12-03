// Update snackbar guard (spec §4.10: no prompt for minor edits).

/**
 * A same-content worker skips waiting during install, so it briefly passes "installed" with `reg.waiting` set.
 * Only a worker that is still installed and waiting (new lessons) is an update worth offering.
 */
export const isWaitingUpdate = (worker: { state: string }, reg: { waiting: unknown }): boolean =>
  worker.state === "installed" && reg.waiting === worker;
