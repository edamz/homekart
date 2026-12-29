interface Placed {
  id: string;
  /** When it was added, which is what a day is ordered by. */
  added: string;
}

/** What a day shows, the last one added first. */
export const lastFirst = (a: Placed, b: Placed) => b.added.localeCompare(a.added);

/**
 * Puts a day's rows in the order asked for, by handing out the same times again.
 * Returns the new time of each. Rows that aren't named keep their place.
 */
export function rearrange(rows: Placed[], ids: string[]): Map<string, string> {
  const shown = [...rows].sort(lastFirst);
  const wanted = ids.filter((id) => rows.some((row) => row.id === id));
  const next = [...wanted];
  const order = shown.map(({ id }) => (wanted.includes(id) ? (next.shift() ?? id) : id));
  const times = new Map<string, string>();
  let last = -Infinity;
  // From the oldest up, a moment apart, so two added at once can also change places.
  for (let i = order.length - 1; i >= 0; i -= 1) {
    last = Math.max(Date.parse(shown[i].added) || 0, last + 1);
    times.set(order[i], new Date(last).toISOString());
  }
  return times;
}
