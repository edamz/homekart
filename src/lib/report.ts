import type { PersonColor } from '@/lib/people-types';

export interface ReportRow {
  label: string;
  /** Shows the label as a name on this colour. Null for someone without one. */
  color?: PersonColor | null;
  /** Small, beside the label. */
  note?: string;
  /** Null for a bill that isn't paid yet. */
  amount?: number | null;
  /** What it is out of. */
  of?: number;
  /** How much of its bar is filled, from 0 to 1. */
  bar?: number;
  /** Small, under the amount. */
  outcome?: { text: string; good: boolean };
  /** Shown in place of an amount. */
  text?: string;
  /** One for each of the section's columns. */
  cells?: Array<{ amount: number; note?: string }>;
}

export interface ReportSection {
  title: string;
  /** Leaves the title out of the card. */
  hideTitle?: boolean;
  total?: number;
  /** After the total, such as "left". */
  totalNote?: string;
  tone?: 'good' | 'bad';
  columns?: string[];
  rows: ReportRow[];
  notes?: string[];
}

/** A report to look at, save as a picture, copy or open in a spreadsheet. */
export interface Report {
  /** Whose it is, such as Home Budget. */
  title: string;
  /** The month or year it is for. */
  period: string;
  spent: number;
  spentNote?: string;
  side?: { label: string; amount: number; tone?: 'good' | 'bad' };
  /** Fills the bar at the top. */
  parts?: Array<{ label?: string; amount: number; kind: 'bar' | 'bills' }>;
  of?: number;
  intro?: string;
  sections: ReportSection[];
}

export interface ReportOptions {
  dates: boolean;
  numbers: boolean;
  /** Each bill by name, instead of only what they came to. */
  bills: boolean;
}

export const round = (value: number) => Math.round(value * 100) / 100;
export const sum = (values: number[]) => round(values.reduce((total, value) => total + value, 0));
export const figure = (amount: number) => amount.toLocaleString('en-US');

/** What is left of an amount, or how far over it is. */
export function leftOf(of: number, spent: number) {
  const left = round(of - spent);
  return { amount: Math.abs(left), good: left >= 0, word: left >= 0 ? 'left' : 'over' };
}

/** A row measured against what was set for it, if anything was. */
export function against(of: number, spent: number): Partial<ReportRow> {
  if (of <= 0) return { amount: spent };
  const { amount, good, word } = leftOf(of, spent);
  return {
    amount: spent,
    of,
    bar: Math.min(1, spent / of),
    outcome: { text: `${figure(amount)} ${word}`, good },
  };
}

export function sideFor(of: number, spent: number): Report['side'] {
  if (of <= 0) return undefined;
  const { amount, good } = leftOf(of, spent);
  return { label: good ? 'Left' : 'Over', amount, tone: good ? 'good' : 'bad' };
}

const rowText = (row: ReportRow, columns?: string[]) => {
  const values = row.cells
    ? row.cells
        .map(
          ({ amount, note }, index) =>
            `${columns?.[index]} ${figure(amount)}${note ? ` (${note})` : ''}`
        )
        .join(', ')
    : (row.text ?? (row.amount == null ? '' : figure(row.amount)));
  const more = [row.of ? `of ${figure(row.of)}` : '', row.outcome?.text ?? '', row.note ?? '']
    .filter(Boolean)
    .join(', ');
  return `- ${row.label}${values ? `: ${values}` : ''}${more ? ` (${more})` : ''}`;
};

export function reportAsText(report: Report): string {
  const { spent, spentNote, side } = report;
  return [
    `HOMEKART, ${report.title}, ${report.period}`,
    `Spent: ${figure(spent)}${spentNote ? ` ${spentNote}` : ''}`,
    ...(side ? [`${side.label}: ${figure(side.amount)}`] : []),
    ...(report.intro ? [report.intro] : []),
    ...report.sections.flatMap(({ title, total, totalNote, columns, rows, notes }) => [
      '',
      total === undefined ? title : `${title}: ${figure(total)}${totalNote ? ` ${totalNote}` : ''}`,
      ...rows.map((row) => rowText(row, columns)),
      ...(notes ?? []),
    ]),
  ].join('\n');
}

/** Quoted, and never read as a formula by a spreadsheet. */
const quote = (value: string) =>
  `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

export function reportAsCsv(report: Report): string {
  const line = (section: string, name: string, detail: string, amount: number | null) =>
    [quote(section), quote(name), quote(detail), amount ?? '', quote(report.period)].join(',');
  return [
    'Section,Name,Detail,Amount,Period',
    line('Total', 'Spent', report.spentNote ?? '', report.spent),
    ...(report.side ? [line('Total', report.side.label, '', report.side.amount)] : []),
    ...report.sections.flatMap(({ title, columns, rows }) =>
      rows.flatMap((row) =>
        row.cells
          ? row.cells.map(({ amount, note }, index) =>
              line(title, row.label, [columns?.[index], note].filter(Boolean).join(', '), amount)
            )
          : [
              line(
                title,
                row.label,
                [row.of ? `of ${figure(row.of)}` : '', row.outcome?.text, row.note, row.text]
                  .filter(Boolean)
                  .join(', '),
                row.amount ?? null
              ),
            ]
      )
    ),
  ].join('\r\n');
}
