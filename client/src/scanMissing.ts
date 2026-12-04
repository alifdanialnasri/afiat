/**
 * One-shot "scan state was missing" signal. When Review/Result render
 * without in-memory scan state (direct load / refresh), they redirect
 * to /scan and raise this flag so Scan can show a friendly one-time
 * notice. In-memory only - nothing is persisted.
 */

let noticePending = false;

export function raiseScanMissingNotice(): void {
  noticePending = true;
}

export function consumeScanMissingNotice(): boolean {
  const pending = noticePending;
  noticePending = false;
  return pending;
}
