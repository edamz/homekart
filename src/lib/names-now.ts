import type { BillsMonth, HomePlan } from '@/lib/home-rules';
import { allNames, type Person } from '@/lib/people';

// Months are stored with the names people had then. These give the names they have now.

export function planWithNames(plan: HomePlan, people: Person[]): HomePlan {
  const names = new Map(people.map((person) => [person.id, person.name]));
  const named = <T extends { id: string; name: string }>(of: T): T => ({
    ...of,
    name: names.get(of.id) ?? of.name,
  });
  const { carry } = plan;
  return {
    ...plan,
    shares: plan.shares.map(named),
    ...(carry ? { carry: { ...carry, moves: carry.moves.map(named) } } : {}),
  };
}

/** Bills only say who paid by name. Nobody is given a name that someone else has had. */
export function billsWithNames<T extends BillsMonth>(month: T, people: Person[]): T {
  const nameNow = (name: string) =>
    (
      people.find((person) => person.name === name) ??
      people.find((person) => allNames(person).includes(name))
    )?.name ?? name;
  return {
    ...month,
    bills: month.bills.map((bill) =>
      bill.paid ? { ...bill, paid: { ...bill.paid, by: nameNow(bill.paid.by) } } : bill
    ),
  };
}
