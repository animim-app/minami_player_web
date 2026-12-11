/** Family names compare case-insensitively with `-`/`_` treated as spaces. Kept free of server-only imports. */
export function normalizeFamily(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/[\-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
