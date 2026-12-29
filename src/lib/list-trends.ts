import { round, sum } from '@/lib/money';
import { monthsUpTo, type ListTrends } from '@/lib/trends';
import { boughtDays } from '@/lib/usual';

const OFTEN_MONTHS = 3;
const MAX_OFTEN = 5;

/** What Trends shows for one list. */
export function listTrends({
  envKey,
  month,
  today,
  homeStarted,
  entries,
  budgets,
}: {
  envKey: string;
  month: string;
  today: string;
  homeStarted: boolean;
  /** Those of the last months. `date` is the day they were bought, or else written down. */
  entries: Array<{ month_key: string; items: string; amount: number; date: string }>;
  /** In step with the months. */
  budgets: number[];
}): ListTrends {
  const months = monthsUpTo(month);
  const [before] = months.slice(-2);
  const running = today.startsWith(month);
  const until = (key: string) =>
    sum(
      entries
        .filter((entry) => entry.month_key === key)
        .filter((entry) => !running || entry.date <= `${key}-${today.slice(8)}`)
        .map((entry) => entry.amount)
    );
  const recent = months.slice(-OFTEN_MONTHS);
  return {
    env_key: envKey,
    month,
    today,
    home_started: homeStarted,
    months: months.map((key, index) => {
      const its = entries.filter((entry) => entry.month_key === key);
      return {
        month: key,
        spent: sum(its.map((entry) => entry.amount)),
        count: its.length,
        budget: round(budgets[index] ?? 0),
      };
    }),
    compared: {
      spent: until(month),
      before: until(before),
      day: running ? Number(today.slice(8)) : null,
    },
    often: boughtDays(
      entries
        .filter((entry) => recent.includes(entry.month_key))
        .map(({ items, date }) => ({ items, entry_date: date }))
    )
      .filter(({ days }) => days.length > 1)
      .map(({ name, days }) => ({ name, times: days.length, last: days[days.length - 1] }))
      .sort((a, b) => b.times - a.times || b.last.localeCompare(a.last))
      .slice(0, MAX_OFTEN),
  };
}
