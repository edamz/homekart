const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_DAYS_BOUGHT = 3;
/** Things bought more often than this are always due, so suggesting them is no help. */
const MIN_INTERVAL = 3;
const MAX_SUGGESTIONS = 6;

/** "Rice 5kg" and "2 rice" are both rice. */
export function plainItemName(raw: string): string {
  return raw
    .trim()
    .replace(/^\d+(?:[.,]\d+)?\s*(?:x|pcs?|packs?|kg|g|ml|l)?\s+/i, '')
    .replace(/\s+x?\d+(?:[.,]\d+)?\s*(?:x|pcs?|packs?|kg|g|ml|l)?$/i, '')
    .trim();
}

/** Each thing bought and the days it was, oldest first. */
export function boughtDays(
  entries: { items: string; entry_date: string | null }[]
): { name: string; days: string[] }[] {
  const bought = new Map<string, { name: string; days: Set<string> }>();
  for (const { items, entry_date } of entries) {
    if (!entry_date) continue;
    for (const part of items.split(/[,&+/\n]|\s+and\s+/i)) {
      const name = plainItemName(part);
      if (name.length < 2 || name.length > 30) continue;
      const known = bought.get(name.toLowerCase()) ?? {
        name: name.charAt(0).toUpperCase() + name.slice(1),
        days: new Set<string>(),
      };
      known.days.add(entry_date);
      bought.set(name.toLowerCase(), known);
    }
  }
  return [...bought.values()].map(({ name, days }) => ({ name, days: [...days].sort() }));
}

/**
 * Things bought at regular intervals and now due again, most overdue first.
 * Anything not bought for three times as long is taken as given up.
 */
export function findUsual(
  entries: { items: string; entry_date: string | null }[],
  today: string
): { name: string; days: number }[] {
  const todayDay = Date.parse(today) / DAY_MS;
  const due: { name: string; days: number; overdue: number }[] = [];
  for (const { name, days } of boughtDays(entries)) {
    if (days.length < MIN_DAYS_BOUGHT) continue;
    const sorted = days.map((day) => Date.parse(day) / DAY_MS);
    const gaps = sorted.slice(1).map((day, i) => day - sorted[i]).sort((a, b) => a - b);
    const interval = gaps[Math.floor(gaps.length / 2)];
    const since = todayDay - sorted[sorted.length - 1];
    if (interval < MIN_INTERVAL || since < interval || since > interval * 3) continue;
    due.push({ name, days: interval, overdue: since / interval });
  }
  return due
    .sort((a, b) => b.overdue - a.overdue)
    .slice(0, MAX_SUGGESTIONS)
    .map(({ name, days }) => ({ name, days }));
}
