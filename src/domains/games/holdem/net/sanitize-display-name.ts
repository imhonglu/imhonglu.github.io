/** Collapses whitespace, keeps up to 24 characters and uses the fallback for blank names. */
export function sanitizeDisplayName(raw: string, fallback: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, 24) || fallback;
}
