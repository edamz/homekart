import { figure } from '@/lib/money';
import React from 'react';
import { type Report, type ReportRow, type ReportSection } from '@/lib/report';
import { REPORT_PILLS, type ReportTheme } from '@/lib/report-themes';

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

function Bar({ share, isOver, theme: t }: { share: number; isOver: boolean; theme: ReportTheme }) {
  return (
    <span className={`mt-1 block h-1.5 rounded-full overflow-hidden ${t.track}`}>
      <span
        className={`block h-full rounded-full ${isOver ? t.over : t.bar}`}
        style={{ width: `${share * 100}%` }}
      />
    </span>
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
                  <li key={row.label + index} className="py-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <Label row={row} theme={t} />
                      <span className="shrink-0 max-w-[60%] text-right tabular-nums">
                        <strong>
                          {row.text ?? (row.amount == null ? '–' : figure(row.amount))}
                        </strong>
                        {row.of !== undefined && (
                          <span className={`text-[11px] ${t.muted}`}> of {figure(row.of)}</span>
                        )}
                      </span>
                    </span>
                    {row.bar !== undefined && (
                      <Bar share={row.bar} isOver={row.outcome?.good === false} theme={t} />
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
                  </li>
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
