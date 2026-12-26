import type { Carry, EnvKey, HomeShare } from '@/lib/people-types';

const round = (value: number) => Math.round(value * 100) / 100;

export interface HomeMoney {
  /** Everything people contribute this month. */
  contributed: number;
  /** Sent on top to make up what the month before was short. */
  extra: number;
  /** What people keep of it for groceries. */
  groceries: number;
  /** What is to be sent for bills and other things, and how much has been. */
  toSend: number;
  sent: number;
  waiting: Array<{ name: string; amount: number }>;
  /** Spent by people without a grocery budget, so out of the bills and other money. */
  spentFromPot: number;
  /** What there is for bills once everyone has sent their part. */
  forBills: number;
  /** What is there now, after the bills already paid. */
  inPot: number;
}

/**
 * Splits the home budget into what people keep for groceries and what goes to
 * whoever pays the bills. That person sends nothing: their part is with them.
 */
export function homeMoney({
  shares,
  gives,
  carry,
  holder,
  spent,
  billsPaid,
}: {
  shares: HomeShare[];
  gives: Record<EnvKey, number>;
  carry: Carry | null;
  holder: EnvKey | null;
  spent: Record<EnvKey, number>;
  billsPaid: number;
}): HomeMoney {
  const sum = (values: number[]) => round(values.reduce((total, value) => total + value, 0));
  const parts = shares.map((share) => ({
    ...share,
    // Below 0 for someone who keeps more than they contribute, so they get the rest.
    sends: round(share.amount + (share.extra ?? 0) - (gives[share.id] ?? 0)),
  }));
  const others = Object.keys(gives)
    .filter((id) => !shares.some((share) => share.id === id))
    .map((id) => gives[id]);
  const senders = parts.filter((part) => part.sends > 0);
  const isSent = (part: HomeShare) => part.paid || part.id === holder;
  const toSend = sum(senders.map((part) => part.sends));
  const sent = sum(senders.filter(isSent).map((part) => part.sends));
  const taken = sum([...parts.map((part) => Math.max(0, -part.sends)), ...others]);
  const spentFromPot = sum(Object.keys(spent).map((id) => ((gives[id] ?? 0) > 0 ? 0 : spent[id])));
  const other = round((carry?.amount ?? 0) - taken - spentFromPot);
  return {
    contributed: sum(shares.map((share) => share.amount)),
    extra: sum(shares.map((share) => share.extra ?? 0)),
    groceries: sum(Object.values(gives)),
    toSend,
    sent,
    waiting: senders
      .filter((part) => !isSent(part))
      .map(({ name, sends }) => ({ name, amount: sends })),
    spentFromPot,
    forBills: round(toSend + other),
    inPot: round(sent + other - billsPaid),
  };
}

/** Who the money for bills goes to: the manager, or without one, the admin. */
export function findHolder<T extends { role: string; active: boolean }>(people: T[]): T | null {
  const active = people.filter((person) => person.active);
  return (
    active.find((person) => person.role === 'manager') ??
    active.find((person) => person.role === 'admin') ??
    null
  );
}
