import type { PersonColor, YearMonth } from '@/lib/people-types';

/** How many months Trends compares, with the open month last. */
export const TREND_MONTHS = 6;

export const round = (value: number) => Math.round(value * 100) / 100;
export const sum = (values: number[]) => round(values.reduce((total, value) => total + value, 0));
export const average = (values: number[]) =>
  values.length === 0 ? 0 : Math.round(sum(values) / values.length);

/** The months up to and including this one, oldest first. */
export function monthsUpTo(month: string, count = TREND_MONTHS): string[] {
  const [year, number] = month.split('-').map(Number);
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, number - count + index, 1)).toISOString().slice(0, 7)
  );
}

/** One list over the last months. */
export interface ListTrends {
  env_key: string;
  month: string;
  /** Today, so the month still running isn't taken as a whole one. */
  today: string;
  /** The home budget has begun by the open month. */
  home_started: boolean;
  /** `budget` is 0 when there is none. */
  months: Array<{ month: string; spent: number; count: number; budget: number }>;
  /** The open month beside the one before. While it is running, both only up to the same day. */
  compared: { spent: number; before: number; day: number | null };
  often: Array<{ name: string; times: number; last: string }>;
}

export interface TrendBill {
  id: string;
  name: string;
  occasional: boolean;
  /** What it is set to cost, or null when it changes each month. */
  amount: number | null;
  /** The middle one of the last payments, or null before the first. */
  usual: number | null;
  /** Paid in the open month, or null when it isn't yet. */
  paid: number | null;
  last: { month: string; amount: number } | null;
}

/** The home budget over the last months. */
export interface HomeTrends {
  month: string;
  today: string;
  /** The first month of the home budget. */
  starts: string;
  /** Up to the open month. Empty before the home budget starts. */
  months: YearMonth[];
  people: Array<{
    id: string;
    name: string;
    color: PersonColor;
    /** In step with `months`. `budget` is what they keep for groceries. */
    months: Array<{ spent: number; budget: number }>;
  }>;
  /** The open month's bills, or null for someone who can't see the bills. */
  bills: TrendBill[] | null;
  /** The whole year so far. `left` is only from months that are over, and below 0 when short. */
  year: { spent: number; left: number; finished: number };
}
