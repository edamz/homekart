import { plainItemName } from '@/lib/usual';

export interface LastPrice {
  /** As it was entered, such as "Rice 5kg". */
  items: string;
  amount: number;
  date: string;
}

const MAX_SHOWN = 3;

/** The separate things in "Eggs, rice and milk". */
export const splitItems = (items: string) => items.split(/[,&+/\n]|\s+and\s+/i);

/** The last price of each thing bought on its own, by plain name in lower case. */
export function findLastPrices(
  entries: Array<{
    items: string;
    amount: number | string;
    entry_date: string | null;
    created_at: string;
  }>
): Record<string, LastPrice> {
  const latest = new Map<string, LastPrice & { created: string }>();
  for (const { items, amount, entry_date, created_at } of entries) {
    // The price of one thing can't be told from a total for several.
    if (splitItems(items).length > 1 || !(Number(amount) > 0)) continue;
    const name = plainItemName(items).toLowerCase();
    if (name.length < 2) continue;
    const date = entry_date ?? created_at.slice(0, 10);
    const known = latest.get(name);
    if (known && (known.date > date || (known.date === date && known.created > created_at))) {
      continue;
    }
    latest.set(name, { items: items.trim(), amount: Number(amount), date, created: created_at });
  }
  return Object.fromEntries(
    [...latest].map(([name, { items, amount, date }]) => [name, { items, amount, date }])
  );
}

/** Last prices for what is being typed, with or without its own price yet. */
export function pricesFor(typed: string, prices: Record<string, LastPrice>): LastPrice[] {
  const names = splitItems(typed).map((part) => plainItemName(part).toLowerCase());
  return [...new Set(names)]
    .flatMap((name) => (Object.hasOwn(prices, name) ? [prices[name]] : []))
    .slice(0, MAX_SHOWN);
}
