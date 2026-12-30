// Pinned Items: what a budget offers first when something is added.

export function cleanStaples(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 30);
}

/** What was typed, with a pinned item put where it belongs. */
export function withStaple(typed: string, staple: string): string {
  const current = typed.trim();
  if (!current) return `${staple} `;
  // A price typed first goes after it.
  if (/^\d+(\.\d+)?$/.test(current)) return `${staple} ${current}`;
  return `${current.replace(/,\s*$/, '')}, ${staple} `;
}
