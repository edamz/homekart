import { figure } from '@/lib/money';
import React from 'react';
import { type Report, type ReportRow, type ReportSection } from '@/lib/report';
import { Tag } from 'lucide-react';
import { ICONS } from '@/components/CategoryIcon';
import { CATEGORY_COLORS, type Category } from '@/lib/categories';
import type { PersonColor } from '@/lib/people-types';
import { DOTS } from '@/lib/themes';
import { REPORT_ICONS, REPORT_PILLS, type ReportTheme } from '@/lib/report-themes';

function Label({ row, theme: t }: { row: ReportRow; theme: ReportTheme }) {
  return (
    <span className="min-w-0 break-words">
      {row.color === undefined ? (
        row.label
      ) : (
        <span
          className={`inline-block max-w-full truncate align-bottom rounded-full px-2.5 py-0.5 font-semibold ${
            row.color ? REPORT_PILLS[t.pills][row.color] : `${t.track} ${t.text}`
          }`}
        >
          {row.label}
        </span>
      )}
      {row.note && <span className={`ml-1.5 text-[11px] ${t.muted}`}>{row.note}</span>}
    </span>
  );
}

function Icon({ category, theme: t }: { category: Category | null; theme: ReportTheme }) {
  const Shape = category ? ICONS[category.icon] : Tag;
  return (
    <span
      aria-hidden
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
        category ? REPORT_ICONS[t.pills][category.color] : `${t.track} ${t.muted}`
      }`}
    >
      <Shape className="h-3.5 w-3.5" />
    </span>
  );
}

function Bar({
  share,
  isOver,
  category,
  person,
  theme: t,
}: {
  share: number;
  isOver: boolean;
  /** Gives it its own colour. */
  category?: Category | null;
  /** Whose bar it is, in their colour. */
  person?: PersonColor | null;
  theme: ReportTheme;
}) {
  const own = category ? CATEGORY_COLORS[category.color].bar : person ? DOTS[person] : t.bar;
  return (
    <span className={`mt-1 block h-1.5 rounded-full overflow-hidden ${t.track}`}>
      <span
        className={`block h-full rounded-full ${isOver ? t.over : own}`}
        style={{ width: `${share * 100}%` }}
      />
    </span>
  );
}

/** One line of a report, with its icon and its bar if it has them. */
function Line({ row, theme: t }: { row: ReportRow; theme: ReportTheme }) {
  if (row.kind) {
    const isTotal = row.kind === 'total';
    return (
      <li
        className={`flex items-baseline justify-between gap-3 font-bold tabular-nums ${
          isTotal
            ? `mt-2 border-t-2 pt-2 text-sm ${t.line}`
            : `mb-0.5 mt-2 rounded-md px-2 py-1 ${t.track}`
        }`}
      >
        {row.label}
        {row.amount != null && <span>{figure(row.amount)}</span>}
      </li>
    );
  }
  const line = (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <Label row={row} theme={t} />
        <span className="shrink-0 max-w-[60%] text-right tabular-nums">
          <strong>{row.text ?? (row.amount == null ? '–' : figure(row.amount))}</strong>
          {row.of !== undefined && (
            <span className={`text-[11px] ${t.muted}`}> of {figure(row.of)}</span>
          )}
        </span>
      </span>
      {row.bar !== undefined && (
        <Bar
          share={row.bar}
          isOver={row.outcome?.good === false}
          category={row.category}
          person={row.color}
          theme={t}
        />
      )}
      {row.outcome && (
        <span
          className={`mt-0.5 block text-right text-[11px] font-semibold ${
            row.outcome.good ? t.good : t.bad
          }`}
        >
          {row.outcome.text}
        </span>
      )}
    </>
  );
  if (row.category === undefined) return <li className="py-1">{line}</li>;
  return (
    <li className="flex items-center gap-2 py-1">
      <Icon category={row.category} theme={t} />
      <div className="min-w-0 flex-1">{line}</div>
    </li>
  );
}

/** Figures side by side, one line for each person. */
function Columns({ section, theme: t }: { section: ReportSection; theme: ReportTheme }) {
  return (
    <table className="w-full tabular-nums">
      <thead>
        <tr className={`text-[11px] ${t.muted}`}>
          <th className="sr-only">Name</th>
          {section.columns?.map((column) => (
            <th key={column} scope="col" className="pb-0.5 pl-2 text-right font-normal">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      {section.rows.map((row, index) => (
        <tbody key={row.label + index}>
          <tr className="align-top">
            <th scope="row" className="py-1 text-left font-normal">
              <Label row={{ ...row, note: undefined }} theme={t} />
            </th>
            {row.cells?.map((cell, at) => (
              <td key={at} className="py-1 pl-2 text-right font-bold">
                {figure(cell.amount)}
                {cell.note && (
                  <span
                    className={`block text-[11px] font-normal leading-tight ${
                      cell.note === 'not received yet' ? t.bad : t.muted
                    }`}
                  >
                    {cell.note}
                  </span>
                )}
              </td>
            ))}
          </tr>
          {row.note && (
            <tr>
              <td colSpan={4} className={`pb-1 text-[11px] ${t.muted}`}>
                {row.note}
              </td>
            </tr>
          )}
        </tbody>
      ))}
    </table>
  );
}

/** Small enough for one line beside the app's name, at any card width. */
function headingSize(period: string, title: string) {
  const ems = period.length * 0.72 + (title.length + 3) * 0.6;
  return `clamp(7px, calc((100cqw - 156px) / ${ems.toFixed(2)}), 12px)`;
}

/** A report as it looks on screen and in the picture. */
export default function ReportCard({ report, theme: t }: { report: Report; theme: ReportTheme }) {
  const { side, parts = [], of = 0 } = report;
  const spent = parts.reduce((total, part) => total + part.amount, 0);
  const full = Math.max(of, spent, 1);
  // A long name gets the room of a short month, as in Sep 2027.
  const period =
    report.title.length > 12 ? report.period.replace(/^([a-z]{3})[a-z]*/i, '$1') : report.period;
  const legend = parts.filter((part) => part.label);
  return (
    <article
      aria-label={`${report.title}, ${report.period}`}
      className={`${t.card} ${t.text} text-xs [container-type:inline-size]`}
    >
      <div className={`flex items-center justify-between gap-3 px-4 py-2 ${t.banner}`}>
        <div className={`text-sm font-black tracking-widest ${t.brand}`}>HOMEKART</div>
        <div
          className={`min-w-0 truncate font-semibold ${t.month}`}
          style={{ fontSize: headingSize(period, report.title) }}
        >
          <span className="uppercase">{period}</span> · {report.title}
        </div>
      </div>
      <div className="px-4 pt-2 pb-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 tabular-nums">
          <p className={t.muted}>
            Spent{' '}
            <strong className={`text-xl font-extrabold leading-tight ${t.text}`}>
              {figure(report.spent)}
            </strong>
            {of > 0 && ` of ${figure(of)}`}
          </p>
          {side && (
            <p className={`ml-auto ${t.muted}`}>
              {side.label}{' '}
              <strong
                className={`text-xl font-extrabold leading-tight ${side.tone ? t[side.tone] : t.text}`}
              >
                {figure(side.amount)}
              </strong>
            </p>
          )}
        </div>
        {parts.length > 0 && (
          <div className={`mt-1 flex h-2 gap-0.5 rounded-full overflow-hidden ${t.track}`}>
            {parts.map((part) => (
              <span
                key={part.kind}
                className={
                  part.kind === 'bills'
                    ? t.bills
                    : of > 0 && spent > of && !part.label
                      ? t.over
                      : t.bar
                }
                style={{ width: `${(part.amount / full) * 100}%` }}
              />
            ))}
          </div>
        )}
        {legend.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-x-4 tabular-nums">
            {legend.map((part) => (
              <span key={part.kind} className="flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${part.kind === 'bills' ? t.bills : t.bar}`}
                />
                <span className={t.muted}>{part.label}</span>
                <strong>{figure(part.amount)}</strong>
              </span>
            ))}
          </div>
        )}
        {report.facts && (
          <dl className="mt-2.5 flex gap-1.5">
            {report.facts.map(({ label, amount }) => (
              <div key={label} className={`min-w-0 flex-1 rounded-lg px-2.5 py-1.5 ${t.track}`}>
                <dt className={`text-[11px] ${t.muted}`}>{label}</dt>
                <dd className="text-sm font-bold tabular-nums">{figure(amount)}</dd>
              </div>
            ))}
          </dl>
        )}
        {report.intro && <p className={`mt-2 ${t.muted}`}>{report.intro}</p>}

        {report.sections.map((section) => (
          <section
            key={section.title}
            className={`border-t ${section.hideTitle ? 'mt-2.5 pt-1' : 'mt-3 pt-2.5'} ${t.line}`}
          >
            <h3
              className={
                section.hideTitle
                  ? 'sr-only'
                  : 'mb-1 flex items-baseline justify-between gap-3 text-[13px] font-bold'
              }
            >
              {section.title}
              {section.aside && (
                <span
                  className={`text-[11px] ${section.aside.tone ? t[section.aside.tone] : `font-normal ${t.muted}`}`}
                >
                  {section.aside.text}
                </span>
              )}
              {section.total !== undefined && (
                <span
                  className={`whitespace-nowrap tabular-nums ${section.tone ? t[section.tone] : ''}`}
                >
                  {figure(section.total)}
                  {section.totalNote && ` ${section.totalNote}`}
                </span>
              )}
            </h3>
            {section.columns ? (
              <Columns section={section} theme={t} />
            ) : (
              <ul>
                {section.rows.map((row, index) => (
                  <Line key={row.label + index} row={row} theme={t} />
                ))}
              </ul>
            )}
            {section.notes && section.notes.length > 0 && (
              <div className={`mt-1.5 space-y-0.5 rounded-lg px-2.5 py-2 font-semibold ${t.note}`}>
                {section.notes.map((note) => (
                  <p key={note}>{note}</p>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </article>
  );
}
