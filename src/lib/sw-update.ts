// Update snackbar guard (spec §4.10: no prompt for minor edits).

/**
 * A same-content worker skips waiting during install, so it briefly passes "installed" with `reg.waiting` set.
 * Only a worker that is still installed and waiting (new lessons) is an update worth offering.
 */
export const isWaitingUpdate = (worker: { state: string }, reg: { waiting: unknown }): boolean =>
  worker.state === "installed" && reg.waiting === worker;

/**
 * Decide from a worker's VERSION reply. The worker knows whether it found same-content caches (`silent`);
 * a bare string is a reply from an older worker. `isWaitingUpdate` stays as a second guard.
 */
export const shouldOfferUpdate = (
  reply: unknown,
  worker: { state: string },
  reg: { waiting: unknown },
): { show: boolean; version: string | null } => {
  const r = typeof reply === "string" ? { version: reply, silent: false } : reply;
  const version = (r as { version?: unknown } | null)?.version;
  if (typeof version !== "string" || !version) return { show: false, version: null };
  if ((r as { silent?: unknown }).silent === true) return { show: false, version };
  return { show: isWaitingUpdate(worker, reg), version };
};
