import { figure, round } from '@/lib/money';
import React from 'react';
import { ArrowUp, Check } from 'lucide-react';

/** One card of Trends. */
export function TrendCard({
  title,
  note,
  children,
}: {
  title: string;
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="rounded-xl border border-ui-200 bg-ui-0 p-4 shadow-sm">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-900">{title}</h2>
        {note && <span className="shrink-0 text-xs tabular-nums text-ui-500">{note}</span>}
      </div>
      {children}
    </section>
  );
}

/** The months in one sentence. */
export function Headline({
  tone,
  title,
  note,
}: {
  /** A day of the month stands in for a mark while it is too early to tell. */
  tone: 'good' | 'over' | number;
  title: string;
  note: string;
}) {
  const look =
    tone === 'good'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
      : tone === 'over'
        ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300'
        : 'bg-ui-100 text-ui-700';
  return (
    <section
      aria-label="In Short"
      className="flex items-center gap-3 rounded-xl border border-ui-200 bg-ui-0 p-4 shadow-sm"
    >
      <span
        aria-hidden
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold ${look}`}
      >
        {tone === 'good' ? (
          <Check className="h-5 w-5" />
        ) : tone === 'over' ? (
          <ArrowUp className="h-5 w-5" />
        ) : (
          tone
        )}
      </span>
      <div className="min-w-0 tabular-nums">
        <p className="text-base font-extrabold leading-snug text-ui-900">{title}</p>
        <p className="text-xs text-ui-500">{note}</p>
      </div>
    </section>
  );
}

export function Legend({ items }: { items: Array<{ name: string; color?: string }> }) {
  return (
    <div className="mb-1 mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1 text-xs tabular-nums text-ui-600">
      {items.map(({ name, color }) => (
        <span key={name} className="flex items-center gap-1.5">
          <span className={color ? `h-2.5 w-2.5 rounded-sm ${color}` : 'h-0.5 w-3.5 bg-ui-900'} />
          {name}
        </span>
      ))}
    </div>
  );
}

export function BigFigure({
  label,
  amount,
  faded = false,
}: {
  label: string;
  amount: number;
  faded?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ui-500">{label}</dt>
      <dd className={`text-xl font-extrabold ${faded ? 'text-ui-600' : 'text-ui-900'}`}>
        {figure(amount)}
      </dd>
    </div>
  );
}

const MORE = 'font-bold text-rose-700 dark:text-rose-300';
const LESS = 'font-bold text-emerald-700 dark:text-emerald-300';

/** How much more or less than before. */
export function Change({ by, than = '' }: { by: number; than?: string }) {
  if (round(by) === 0) return <span>Same{than && ` as ${than}`}</span>;
  return (
    <span className={by > 0 ? MORE : LESS}>
      {by > 0 ? '▲' : '▼'} {figure(Math.abs(by))} {by > 0 ? 'more' : 'less'}
      {than && ` than ${than}`}
    </span>
  );
}
