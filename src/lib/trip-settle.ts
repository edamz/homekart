import { partnerOf } from '@/lib/people-types';
import type { Trip, TripItem, TripPayment, TripPerson } from '@/lib/trip-types';

/** Who pays one share: a person, or a family together. */
export interface Sharer {
  /** The first of them, who stands for them all. */
  id: string;
  ids: string[];
  name: string;
}

export interface Transfer {
  from: Sharer;
  to: Sharer;
  amount: number;
}

type SplitTrip = Pick<Trip, 'members' | 'split'> & { items: TripItem[]; payments: TripPayment[] };

/** Everyone who shares the cost, with a couple as one when it is split by family. */
export function sharersOf(trip: Pick<Trip, 'members' | 'split'>, people: TripPerson[]): Sharer[] {
  const nameOf = (id: string) =>
    people.find((person) => person.id === id)?.name ?? 'Someone Removed';
  const sharers: string[][] = [];
  for (const id of trip.members) {
    const partner = trip.split === 'family' ? partnerOf(id) : null;
    const family = sharers.find((ids) => partner !== null && ids.includes(partner));
    if (family) family.push(id);
    else sharers.push([id]);
  }
  return sharers.map((ids) => ({ id: ids[0], ids, name: ids.map(nameOf).join(' and ') }));
}

/** What each one paid and should have, and who still sends what to whom. */
export function settleTrip(trip: SplitTrip, people: TripPerson[]) {
  const sharing = sharersOf(trip, people);
  const all = [...sharing];
  const sharerOf = (id: string): Sharer => {
    const found = all.find((sharer) => sharer.ids.includes(id));
    if (found) return found;
    // Taken out of the budget after paying for something. They get that back.
    const name = people.find((person) => person.id === id)?.name ?? 'Someone Removed';
    all.push({ id, ids: [id], name });
    return all[all.length - 1];
  };

  // Whole cents, so the shares always add up to what was paid.
  const paid = new Map<string, number>();
  const share = new Map<string, number>();
  const sent = new Map<string, number>();
  const add = (sums: Map<string, number>, { id }: Sharer, cents: number) =>
    sums.set(id, (sums.get(id) ?? 0) + cents);
  let turn = 0;
  const items = [...trip.items].sort(
    (a, b) => a.added.localeCompare(b.added) || a.id.localeCompare(b.id)
  );
  for (const item of items) {
    const cents = Math.round(item.amount * 100);
    add(paid, sharerOf(item.by), cents);
    const chosen = sharing.filter(
      ({ ids }) => !item.for || ids.some((id) => item.for?.includes(id))
    );
    const sharers = chosen.length > 0 ? chosen : sharing;
    const each = Math.floor(cents / sharers.length);
    const over = cents - each * sharers.length;
    // The odd cents go to each in turn.
    sharers.forEach((sharer, index) =>
      add(
        share,
        sharer,
        each + ((index + sharers.length - (turn % sharers.length)) % sharers.length < over ? 1 : 0)
      )
    );
    turn += over;
  }
  for (const payment of trip.payments) {
    const cents = Math.round(payment.amount * 100);
    add(sent, sharerOf(payment.from), cents);
    add(sent, sharerOf(payment.to), -cents);
  }

  const balances = all.map((sharer) => ({
    sharer,
    cents: (paid.get(sharer.id) ?? 0) - (share.get(sharer.id) ?? 0) + (sent.get(sharer.id) ?? 0),
  }));
  const owing = balances
    .filter(({ cents }) => cents < 0)
    .map((one) => ({ ...one, cents: -one.cents }));
  const owed = balances.filter(({ cents }) => cents > 0).map((one) => ({ ...one }));
  const transfers: Transfer[] = [];
  while (owing.length > 0 && owed.length > 0) {
    owing.sort((a, b) => b.cents - a.cents);
    owed.sort((a, b) => b.cents - a.cents);
    const cents = Math.min(owing[0].cents, owed[0].cents);
    transfers.push({ from: owing[0].sharer, to: owed[0].sharer, amount: cents / 100 });
    owing[0].cents -= cents;
    owed[0].cents -= cents;
    if (owing[0].cents === 0) owing.shift();
    if (owed[0]?.cents === 0) owed.shift();
  }
  return {
    sharers: all.map((sharer) => ({
      ...sharer,
      paid: (paid.get(sharer.id) ?? 0) / 100,
      share: (share.get(sharer.id) ?? 0) / 100,
    })),
    transfers,
    nameOf: (id: string) => sharerOf(id).name,
  };
}
