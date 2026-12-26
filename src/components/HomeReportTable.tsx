import React from 'react';
import type { HomeReport } from '@/lib/home-report';

/** The classes of the report's colour theme, shared with the list report. */
export type ReportTheme = Record<
  | 'theadRow'
  | 'thItems'
  | 'thAmount'
  | 'trEven'
  | 'trOdd'
  | 'tdItems'
  | 'tdAmount'
  | 'tfootRow'
  | 'tfootLabel'
  | 'tfootAmount',
  string
>;

/** The home budget for a month, in the same style as a list's report. */
export default function HomeReportTable({
  report,
  theme: t,
}: {
  report: HomeReport;
  theme: ReportTheme;
}) {
  return (
    <table className="w-full border-collapse text-xs">
      {report.sections.map(({ title, total, rows }) => (
        <tbody key={title}>
          <tr className={t.theadRow}>
            <th scope="rowgroup" className={t.thItems}>
              {title}
            </th>
            <th className={`${t.thAmount} tabular-nums`}>{total.toLocaleString()}</th>
          </tr>
          {rows.map(({ label, note, amount }, index) => (
            <tr key={label + index} className={index % 2 === 0 ? t.trEven : t.trOdd}>
              <td className={t.tdItems}>
                {label}
                {note && <span className="ml-1.5 text-[11px] font-normal opacity-70">{note}</span>}
              </td>
              <td className={`${t.tdAmount} whitespace-nowrap`}>
                {amount === null ? '–' : amount.toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      ))}
      <tfoot>
        <tr className={t.tfootRow}>
          <td className={t.tfootLabel}>
            Total spent
            {report.estimate > 0 && (
              <span className="ml-1.5 text-[11px] font-normal normal-case tracking-normal opacity-80">
                of {report.estimate.toLocaleString()}
              </span>
            )}
          </td>
          <td className={`${t.tfootAmount} whitespace-nowrap`}>{report.spent.toLocaleString()}</td>
        </tr>
      </tfoot>
    </table>
  );
}
