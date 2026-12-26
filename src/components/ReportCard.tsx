import React from 'react';
import { figure, type Report, type ReportRow, type ReportSection } from '@/lib/report';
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

/** A report as it looks on screen and in the picture. */
export default function ReportCard({ report, theme: t }: { report: Report; theme: ReportTheme }) {
  const { side, parts = [], of = 0 } = report;
  const spent = parts.reduce((total, part) => total + part.amount, 0);
  const full = Math.max(of, spent, 1);
  const legend = parts.filter((part) => part.label);
  return (
    <article
      aria-label={`${report.title}, ${report.period}`}
      className={`${t.card} ${t.text} text-xs`}
    >
      <div className={`${t.banner} gap-3`}>
        <div className={t.brand}>HOMEKART</div>
        <div className={`${t.month} min-w-0 break-words`}>
          <span className="uppercase tracking-wide">{report.period}</span> · {report.title}
        </div>
      </div>
      <div className="px-4 pt-3 pb-4">
        <div className="flex justify-between gap-3 tabular-nums">
          <div>
            <p className={t.muted}>Total Spent</p>
            <p className="text-[26px] font-extrabold leading-tight">{figure(report.spent)}</p>
            {report.spentNote && <p className={t.muted}>{report.spentNote}</p>}
          </div>
          {side && (
            <div className="text-right">
              <p className={t.muted}>{side.label}</p>
              <p
                className={`text-[26px] font-extrabold leading-tight ${side.tone ? t[side.tone] : ''}`}
              >
                {figure(side.amount)}
              </p>
            </div>
          )}
        </div>
        {parts.length > 0 && (
          <div className={`mt-2 flex h-2 gap-0.5 rounded-full overflow-hidden ${t.track}`}>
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
          <section key={section.title} className={`mt-3 border-t pt-2.5 ${t.line}`}>
            <h3 className="mb-1 flex items-baseline justify-between gap-3 text-[13px] font-bold">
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
