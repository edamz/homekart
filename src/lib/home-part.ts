import type { HomePlan } from '@/lib/home-rules';
import type { EnvKey } from '@/lib/people-types';

const round = (value: number) => Math.round(value * 100) / 100;

/** One person's own part of a month in the home budget. */
export interface PartAmounts {
  amount: number;
  /** What they keep of it for groceries. */
  keep: number;
  /** On top, to make up the month before. Below 0 when money from it was forwarded. */
  extra: number;
  /** To settle the month before: above 0 when they send it, below 0 when they get it. */
  move: number;
  /** The month `move` is from. */
  from: string | null;
}

export interface PartAnswer {
  /** 'sent' when they say they sent the money, 'seen' when there was nothing to send. */
  kind: 'sent' | 'seen';
  total: number;
  /** The day, in the Maldives. */
  on: string;
  /** The moment. Missing for answers from before this was kept. */
  at?: string;
}

export interface SentPart {
  part: PartAmounts;
  /** When the manager sent it, which tells one sending from the next. */
  at: string;
  answer?: PartAnswer;
}

/** What the app shows someone about their own part. */
export interface MyPart extends SentPart {
  month: string;
  /** Who the money goes to. */
  holder: string;
  /** What is still to be sent, or below 0, to be received. */
  owed: number;
  /** Some of it was marked received or done already. */
  started: boolean;
}

/** How each person's part stands, for whoever runs the home budget. */
export type PartStates = Record<
  EnvKey,
  { state: 'new' | 'changed' | 'sent'; answer: PartAnswer | null }
>;

/** They say they sent it, and nothing in their part changed since. */
export const saidSent = (parts: PartStates | null | undefined, id: EnvKey) =>
  parts?.[id]?.state === 'sent' && parts[id].answer?.kind === 'sent';

/** Someone's part, or null for whoever holds the money and those with nothing this month. */
export function partFor(
  plan: Pick<HomePlan, 'shares' | 'gives' | 'carry'>,
  id: EnvKey,
  holder: EnvKey | null
): PartAmounts | null {
  if (id === holder) return null;
  const share = plan.shares.find((other) => other.id === id);
  const move = plan.carry?.moves.find((other) => other.id === id)?.amount ?? 0;
  const part = {
    amount: share?.amount ?? 0,
    keep: plan.gives[id] ?? 0,
    extra: share?.extra ?? 0,
    move,
    from: move === 0 ? null : (plan.carry?.from ?? null),
  };
  return part.amount || part.keep || part.extra || part.move ? part : null;
}

/** What goes to whoever pays the bills, without settling the month before. */
export const partSends = ({ amount, extra, keep }: PartAmounts) => round(amount + extra - keep);

/** What is left to send, less what was marked received or done. */
export function partOwed(part: PartAmounts, received: boolean, moved: boolean): number {
  return round((received ? 0 : partSends(part)) + (moved ? 0 : part.move));
}

export const samePart = (a: PartAmounts, b: PartAmounts) => JSON.stringify(a) === JSON.stringify(b);

/** Whether to open the card without being asked. */
export const isWaiting = (part: MyPart) => !part.answer && !(part.owed === 0 && part.started);
