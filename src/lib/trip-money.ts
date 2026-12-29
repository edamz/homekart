import type { Trip, TripItem, TripMoney, TripReturn } from '@/lib/trip-types';

type PutTrip = Pick<Trip, 'put_in'> & { items: TripItem[]; money: TripMoney[] };
type MoneyTrip = PutTrip & { returns: TripReturn[] };

const toCents = (amount: number) => Math.round(amount * 100);
const centsOf = (amounts: Array<{ amount: number }>) =>
  amounts.reduce((total, { amount }) => total + toCents(amount), 0);

/** Whether it runs on money people give, planned or real, and not on splitting the cost. */
export const hasMoneyIn = ({ put_in, money }: Pick<PutTrip, 'put_in' | 'money'>) =>
  money.length > 0 || Object.keys(put_in).length > 0;

/**
 * What was spent in cash once it had run out. Whoever paid put that in themselves.
 * A day's money comes before its spending, whichever was recorded first.
 */
export function overspends(trip: PutTrip) {
  if (!hasMoneyIn(trip)) return [];
  let left = 0;
  const money = trip.money.filter(({ to }) => !to).sort((a, b) => a.date.localeCompare(b.date));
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

/**
 * What each person was sent online and paid online. Paying uses what they were
 * sent, whether that came before or after, and the rest is their own.
 */
export function onlineMoney(trip: PutTrip) {
  if (!hasMoneyIn(trip)) return [];
  const paid = trip.items.filter(({ cash }) => !cash);
  const transfers = trip.money.filter(({ to }) => to);
  const ids = new Set([
    ...paid.map(({ by }) => by),
    ...transfers.flatMap(({ by, to }) => (to ? [by, to] : [by])),
  ]);
  return [...ids].map((id) => {
    const received = centsOf(transfers.filter(({ to }) => to === id));
    const sent = centsOf(transfers.filter(({ by }) => by === id));
    const spent = centsOf(paid.filter(({ by }) => by === id));
    const own = spent + sent - received;
    return {
      id,
      received: received / 100,
      sent: sent / 100,
      paid: spent / 100,
      own: Math.max(0, own) / 100,
      /** Sent to them and not spent yet. */
      held: Math.max(0, -own) / 100,
    };
  });
}

/** What each person put in altogether, in cents. */
function contributions(trip: PutTrip): Map<string, number> {
  const puts = new Map<string, number>();
  for (const [id, amount] of [
    ...[...trip.money.filter(({ to }) => !to), ...overspends(trip)].map(
      ({ by, amount }): [string, number] => [by, amount]
    ),
    ...onlineMoney(trip).map(({ id, own }): [string, number] => [id, own]),
  ]) {
    if (amount > 0) puts.set(id, (puts.get(id) ?? 0) + toCents(amount));
  }
  return puts;
}

const addCents = (cents: Iterable<number>) => [...cents].reduce((sum, one) => sum + one, 0);

/** The limit: what everyone plans to give, or the amount set. Null when there is none. */
export const budgetOf = (trip: Pick<Trip, 'put_in' | 'budget'>) =>
  addCents(Object.values(trip.put_in).map(toCents)) / 100 || trip.budget;

/** Shares out whole cents by what each put in, so the shares always add up. */
function shareOut(cents: number, puts: number[]): number[] {
  const total = addCents(puts);
  const exact = puts.map((put) => (cents * put) / total);
  const shares = exact.map(Math.floor);
  const over = cents - addCents(shares);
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
  const puts = contributions(trip);
  const total = addCents(puts.values());
  const left = total - centsOf(trip.items);
  const cashIn = centsOf(trip.money.filter(({ to }) => !to)) + centsOf(overspends(trip));
  const cashSpent = centsOf(trip.items.filter(({ cash }) => cash));
  // Without any money put in there is nothing to share.
  const shares = puts.size > 0 ? shareOut(left, [...puts.values()]) : [];
  const people = [...puts].map(([id, cents], index) => {
    const due = shares[index];
    const done = toCents(trip.returns.find(({ by }) => by === id)?.amount ?? 0);
    return {
      id,
      amount: cents / 100,
      percent: Math.round((cents / total) * 1000) / 10,
      /** Their share of what is left. */
      due: due / 100,
      /** What was already returned to them. */
      done: done / 100,
      rest: (due - done) / 100,
    };
  });
  return {
    total: total / 100,
    left: left / 100,
    cash: { in: cashIn / 100, spent: cashSpent / 100, left: (cashIn - cashSpent) / 100 },
    people,
  };
}

/** What each person planned to give against what they really gave. */
export function planOf(trip: MoneyTrip & Pick<Trip, 'budget'>) {
  const puts = contributions(trip);
  const people = [...new Set([...Object.keys(trip.put_in), ...puts.keys()])].map((id) => {
    const planned = toCents(trip.put_in[id] ?? 0);
    const given = puts.get(id) ?? 0;
    return {
      id,
      planned: planned / 100,
      given: given / 100,
      rest: Math.max(0, planned - given) / 100,
    };
  });
  const hasPlan = Object.keys(trip.put_in).length > 0;
  return {
    hasPlan,
    people,
    /** Still to come from everyone, or up to the amount set when nobody is named. */
    rest: hasPlan
      ? centsOf(people.map(({ rest }) => ({ amount: rest }))) / 100
      : Math.max(0, toCents(trip.budget ?? 0) - addCents(puts.values())) / 100,
  };
}
