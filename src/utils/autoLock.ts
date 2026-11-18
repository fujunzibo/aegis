export const AUTO_LOCK_MINUTES = 10;
export const AUTO_LOCK_MS = AUTO_LOCK_MINUTES * 60 * 1000;

export function isExtensionRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'chrome-extension:' || !!(window.chrome?.runtime?.id);
}
