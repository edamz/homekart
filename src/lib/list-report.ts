import { byCategory, type Category } from '@/lib/categories';
import { figure, round, sum } from '@/lib/money';
import {
  against,
  sideFor,
  type Report,
  type ReportSection,
  type ReportOptions,
} from '@/lib/report';

export interface ReportEntry {
  month_key: string;
  items: string;
  amount: number;
  entry_date?: string | null;
  /** The id of its category. */
  type?: string;
}

/** What was spent on each category, once any item has one. */
export function whereItWent(
  entries: Array<Pick<ReportEntry, 'type' | 'amount'>>,
  categories: Category[]
): ReportSection[] {
  if (!entries.some(({ type }) => type)) return [];
  const totals = byCategory(entries, categories);
  const most = Math.max(1, ...totals.map(({ amount }) => amount));
  const all = sum(totals.map(({ amount }) => amount));
  // Money that came back leaves nothing to take a percent of.
  const hasPercent = totals.every(({ amount }) => amount > 0);
  return [
    {
      title: 'Where It Went',
      rows: totals.map(({ category, amount }) => ({
        label: category?.name ?? 'No Category',
        category,
        note: hasPercent ? `${Math.round((amount / all) * 100)}%` : undefined,
        amount,
        bar: Math.max(0, amount / most),
      })),
    },
  ];
}

/** One list's entries in a month. */
export function listReport({
  title,
  period,
  entries,
  categories,
  budget,
  forGroceries,
  options,
  formatDate,
}: {
  title: string;
  period: string;
  entries: ReportEntry[];
  categories: Category[];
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
      ...whereItWent(entries, categories),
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
  categories,
  currentMonth,
  monthName,
}: {
  title: string;
  year: string;
  /** Any others are left out. */
  entries: ReportEntry[];
  categories: Category[];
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
  const ofYear = entries.filter(({ month_key }) => month_key.startsWith(`${year}-`));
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
            ...whereItWent(ofYear, categories),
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
