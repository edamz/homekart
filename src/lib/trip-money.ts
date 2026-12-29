import type { Trip, TripItem, TripMoney, TripReturn } from '@/lib/trip-types';

type MoneyTrip = Pick<Trip, 'budget' | 'put_in'> & {
  items: TripItem[];
  money: TripMoney[];
  returns: TripReturn[];
};

const toCents = (amount: number) => Math.round(amount * 100);
const addUp = (amounts: number[]) =>
  amounts.reduce((total, amount) => total + toCents(amount), 0) / 100;

/** What everyone put in, at the start and since. */
export const totalIn = ({ put_in, money }: Pick<MoneyTrip, 'put_in' | 'money'>) =>
  addUp([...Object.values(put_in), ...money.map(({ amount }) => amount)]);

/** How much there is to spend: what was put in, or the amount set when nothing was. */
export const budgetOf = (trip: Pick<MoneyTrip, 'budget' | 'put_in' | 'money'>) =>
  totalIn(trip) || trip.budget;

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

/** Who put in what, their part of it all, and their share of what is left or short. */
export function shareMoney(trip: MoneyTrip) {
  const total = totalIn(trip);
  const left = (toCents(total) - toCents(addUp(trip.items.map(({ amount }) => amount)))) / 100;
  const puts = new Map<string, number>();
  for (const [id, amount] of [
    ...Object.entries(trip.put_in),
    ...trip.money.map(({ by, amount }): [string, number] => [by, amount]),
  ]) {
    puts.set(id, (puts.get(id) ?? 0) + toCents(amount));
  }
  const shares = puts.size > 0 ? shareOut(Math.abs(toCents(left)), [...puts.values()]) : [];
  const people = [...puts].map(([id, cents], index) => {
    /** Above zero they get it back, below zero they owe it. */
    const due = left < 0 ? -shares[index] : shares[index];
    const done = toCents(trip.returns.find(({ by }) => by === id)?.amount ?? 0);
    return {
      id,
      amount: cents / 100,
      percent: Math.round((cents / toCents(total)) * 1000) / 10,
      due: due / 100,
      /** What was already returned to them, or below zero, received from them. */
      done: done / 100,
      rest: (due - done) / 100,
    };
  });
  return { total, left, people };
}
