import { figure, round, sum } from '@/lib/money';
import { against, sideFor, type Report, type ReportOptions } from '@/lib/report';

export interface ReportEntry {
  month_key: string;
  items: string;
  amount: number;
  entry_date?: string | null;
}

/** One list's entries in a month. */
export function listReport({
  title,
  period,
  entries,
  budget,
  forGroceries,
  options,
  formatDate,
}: {
  title: string;
  period: string;
  entries: ReportEntry[];
  /** 0 when there is none. */
  budget: number;
  /** The budget is what they keep of the home budget. */
  forGroceries: boolean;
  options: ReportOptions;
  formatDate: (date?: string | null) => string | null;
}): Report {
  const spent = sum(entries.map((entry) => entry.amount));
  return {
    title,
    period,
    spent,
    spentNote:
      budget > 0 ? `of ${figure(budget)}${forGroceries ? ' for groceries' : ''}` : undefined,
    side: sideFor(budget, spent),
    parts: budget > 0 ? [{ amount: spent, kind: 'bar' }] : undefined,
    of: budget,
    sections: [
      {
        title: entries.length === 1 ? '1 Item' : `${entries.length} Items`,
        hideTitle: true,
        rows: entries.map((entry, index) => ({
          label: options.numbers ? `${index + 1}. ${entry.items}` : entry.items,
          note: (options.dates && formatDate(entry.entry_date)) || undefined,
          amount: entry.amount,
        })),
      },
    ],
  };
}

/** What one list came to in each month of a year. */
export function listYearReport({
  title,
  year,
  entries,
  currentMonth,
  monthName,
}: {
  title: string;
  year: string;
  /** Any others are left out. */
  entries: ReportEntry[];
  currentMonth: string;
  monthName: (monthKey: string) => string;
}): Report {
  const months = new Map<string, { spent: number; count: number }>();
  for (const { month_key, amount } of entries) {
    if (!month_key.startsWith(`${year}-`)) continue;
    const month = months.get(month_key) ?? { spent: 0, count: 0 };
    months.set(month_key, {
      spent: round(month.spent + Number(amount || 0)),
      count: month.count + 1,
    });
  }
  const rows = [...months].sort(([a], [b]) => a.localeCompare(b));
  const max = Math.max(1, ...rows.map(([, { spent }]) => spent));
  const finished = rows.filter(([month]) => month < currentMonth);
  return {
    title,
    period: year,
    spent: sum(rows.map(([, { spent }]) => spent)),
    side:
      finished.length > 1
        ? {
            label: 'Average Finished Month',
            amount: Math.round(sum(finished.map(([, { spent }]) => spent)) / finished.length),
          }
        : undefined,
    sections:
      rows.length === 0
        ? []
        : [
            {
              title: 'By Month',
              rows: rows.map(([month, { spent, count }]) => ({
                ...against(0, spent),
                label: monthName(month),
                note: [
                  `${count} ${count === 1 ? 'item' : 'items'}`,
                  month === currentMonth ? 'so far' : '',
                ]
                  .filter(Boolean)
                  .join(', '),
                bar: Math.max(0, spent / max),
              })),
            },
          ],
  };
}
