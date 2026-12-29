import type { Trip, TripItem, TripMoney, TripReturn } from '@/lib/trip-types';

type MoneyTrip = Pick<Trip, 'budget' | 'put_in'> & {
  items: TripItem[];
  money: TripMoney[];
  returns: TripReturn[];
};

const toCents = (amount: number) => Math.round(amount * 100);
const addUp = (amounts: number[]) =>
  amounts.reduce((total, amount) => total + toCents(amount), 0) / 100;

/** What everyone handed over, at the start and since. */
export const totalIn = ({ put_in, money }: Pick<MoneyTrip, 'put_in' | 'money'>) =>
  addUp([...Object.values(put_in), ...money.map(({ amount }) => amount)]);

/** What was spent by card or transfer, which whoever paid put in themselves. */
export const cardPayments = (trip: Pick<MoneyTrip, 'put_in' | 'money' | 'items'>) =>
  totalIn(trip) === 0 ? [] : trip.items.filter(({ cash }) => !cash);

/**
 * What was spent in cash once it had run out. Whoever paid put that in themselves.
 * A day's money comes before its spending, whichever was recorded first.
 */
export function overspends(trip: Pick<MoneyTrip, 'put_in' | 'money' | 'items'>) {
  if (totalIn(trip) === 0) return [];
  let left = toCents(totalIn({ put_in: trip.put_in, money: [] }));
  const money = [...trip.money].sort((a, b) => a.date.localeCompare(b.date));
  const items = trip.items
    .filter(({ cash }) => cash)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.added.localeCompare(b.added) || a.id.localeCompare(b.id)
    );
  const over: Array<{ id: string; by: string; amount: number; date: string; added: string }> = [];
  for (const { id, by, amount, date, added } of items) {
    while (money.length > 0 && money[0].date <= date) {
      left += toCents(money.shift()?.amount ?? 0);
    }
    left -= toCents(amount);
    if (left >= 0) continue;
    over.push({ id, by, amount: -left / 100, date, added });
    left = 0;
  }
  return over;
}

/** All that people paid themselves, on top of the cash they handed over. */
const paidIn = (trip: Pick<MoneyTrip, 'put_in' | 'money' | 'items'>) => [
  ...cardPayments(trip),
  ...overspends(trip),
];

/** How much there is to spend: what was put in, or the amount set when nothing was. */
export const budgetOf = (trip: Pick<MoneyTrip, 'budget' | 'put_in' | 'money' | 'items'>) =>
  addUp([totalIn(trip), ...paidIn(trip).map(({ amount }) => amount)]) || trip.budget;

/** Shares out whole cents by what each put in, so the shares always add up. */
function shareOut(cents: number, puts: number[]): number[] {
  const total = puts.reduce((sum, put) => sum + put, 0);
  const exact = puts.map((put) => (cents * put) / total);
  const shares = exact.map(Math.floor);
  const over = cents - shares.reduce((sum, share) => sum + share, 0);
  // The odd cents go to whoever lost the most by rounding down.
  exact
    .map((share, index) => ({ index, lost: share - shares[index] }))
    .sort((a, b) => b.lost - a.lost || a.index - b.index)
    .slice(0, over)
    .forEach(({ index }) => (shares[index] += 1));
  return shares;
}

/** Who put in what, their part of it all, and their share of what is left. */
export function shareMoney(trip: MoneyTrip) {
  const own = paidIn(trip);
  const total = addUp([totalIn(trip), ...own.map(({ amount }) => amount)]);
  const left = (toCents(total) - toCents(addUp(trip.items.map(({ amount }) => amount)))) / 100;
  const puts = new Map<string, number>();
  for (const [id, amount] of [
    ...Object.entries(trip.put_in),
    ...[...trip.money, ...own].map(({ by, amount }): [string, number] => [by, amount]),
  ]) {
    puts.set(id, (puts.get(id) ?? 0) + toCents(amount));
  }
  // Without any money put in there is nothing to share.
  const shares = puts.size > 0 ? shareOut(toCents(left), [...puts.values()]) : [];
  const people = [...puts].map(([id, cents], index) => {
    const due = shares[index];
    const done = toCents(trip.returns.find(({ by }) => by === id)?.amount ?? 0);
    return {
      id,
      amount: cents / 100,
      percent: Math.round((cents / toCents(total)) * 1000) / 10,
      /** Their share of what is left. */
      due: due / 100,
      /** What was already returned to them. */
      done: done / 100,
      rest: (due - done) / 100,
    };
  });
  const cashSpent = addUp(trip.items.filter(({ cash }) => cash).map(({ amount }) => amount));
  return { total, left, cashSpent, people };
}
