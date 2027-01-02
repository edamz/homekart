'use client';

import { figure, round } from '@/lib/money';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, Users } from 'lucide-react';
import GroceriesByPerson from '@/components/GroceriesByPerson';
import HomeSetup from '@/components/HomeSetup';
import HomeCollection, { PC_COLUMNS, type ChangePlan } from '@/components/HomeCollection';
import { HOME_NAME } from '@/lib/budget-name';
import { homeMoney } from '@/lib/home-money';
import { jumpTo } from '@/lib/reveal';
import { useWide } from '@/lib/use-wide';
import type { EnvKey, HomeData, OpenList } from '@/lib/people-types';

const REFRESH_MS = 30000;

/** One key figure, with how far it is towards what was planned. */
function Kpi({
  label,
  value,
  of,
  alert,
  onOpen,
}: {
  label: string;
  value: number;
  of: number;
  alert?: string;
  /** Tapping it goes to that part of Home. */
  onOpen?: () => void;
}) {
  const className =
    'min-w-0 flex flex-col bg-ui-0 rounded-xl border border-ui-200 px-3 py-2.5 shadow-sm text-left tabular-nums';
  const content = (
    <>
      <span className="flex w-full items-center justify-between text-[11px] font-semibold text-ui-500">
        {label}
        {onOpen && (
          <ArrowDown aria-hidden className="-mr-1 h-3.5 w-3.5 shrink-0 text-accent-text" />
        )}
      </span>
      <span className="text-base font-extrabold text-ui-900 break-words">{figure(value)}</span>
      <span className="text-[11px] text-ui-500 break-words">
        {of > 0 ? `of ${figure(of)}` : 'Not Set Up'}
      </span>
      <span className="mt-1.5 block w-full h-1 bg-ui-200 rounded-full overflow-hidden">
        <span
          className={`block h-full ${label === 'Groceries' && value > of ? 'bg-rose-500' : 'bg-emerald-500'}`}
          style={{ width: `${of > 0 ? Math.min(100, (value / of) * 100) : 0}%` }}
        />
      </span>
      {alert && (
        <span className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
          {alert}
        </span>
      )}
    </>
  );
  return onOpen ? (
    <button type="button" onClick={onOpen} className={className}>
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}

interface HomeDashboardProps {
  monthKey: string;
  monthLabel: string;
  /** Lists this person can open. Tapping one of those people opens theirs. */
  lists: OpenList[];
  /** What the home budget is called. */
  homeName?: string | null;
  /** Goes up when the refresh button is tapped. */
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onOpen: (id: EnvKey) => void;
  canEdit: boolean;
  formatMonth: (monthKey: string) => string;
  onOpenMonth: (monthKey: string) => void;
  /** After a change, so the budget bar on the open list is right too. */
  onChanged: () => void;
  /** Opens who is in the home budget, for admins. */
  onChoosePeople?: () => void;
  /** The bills, for those allowed to see them. Gets the money left for them, if known. */
  renderBills?: (leftForBills: number | null) => React.ReactNode;
}

/** Everyone in the home budget, for admins and managers. */
export default function HomeDashboard({
  monthKey,
  monthLabel,
  lists,
  homeName,
  refreshCount,
  apiFetch,
  onOpen,
  canEdit,
  formatMonth,
  onOpenMonth,
  onChanged,
  onChoosePeople,
  renderBills,
}: HomeDashboardProps) {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const wide = useWide();
  /** Goes up with each change, so an older answer can't bring back old figures. */
  const changesRef = useRef(0);

  const load = useCallback(
    async (signal: AbortSignal) => {
      const changes = changesRef.current;
      try {
        const res = await apiFetch(`/api/home?month=${encodeURIComponent(monthKey)}`, {
          cache: 'no-store',
          signal,
        });
        const json = await res.json();
        if (signal.aborted || changes !== changesRef.current) return;
        if (!res.ok) throw new Error(json.error);
        setData(json);
        setError(null);
      } catch {
        if (!signal.aborted) setError('Could not load Home. Check your connection.');
      }
    },
    [apiFetch, monthKey]
  );

  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => {
      if (document.visibilityState === 'visible') load(controller.signal);
    };
    refresh();
    const interval = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load, refreshCount]);

  const change: ChangePlan = async (body) => {
    if (busy) return false;
    setBusy(true);
    setSaveError(null);
    changesRef.current += 1;
    let saved = false;
    try {
      const res = await apiFetch('/api/home', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, month: monthKey }),
      });
      const json = await res.json().catch(() => null);
      saved = res.ok;
      if (!saved) setSaveError(json?.error || 'Could not save. Try again.');
    } catch {
      setSaveError('Could not save. Check your connection.');
    }
    changesRef.current += 1;
    await load(new AbortController().signal);
    setBusy(false);
    if (saved) onChanged();
    return saved;
  };

  // Never show one month's figures under another's name.
  const people = data?.month === monthKey ? data.people : null;
  const bills = data?.bills ?? { total: 0, paid: 0, overdue: 0, count: 0 };
  const spent = round((people ?? []).reduce((sum, p) => sum + p.total, 0));
  const total = round(spent + bills.paid);
  const shares = data?.shares ?? [];
  const money = homeMoney({
    shares,
    gives: data?.gives ?? {},
    carry: data?.carry ?? null,
    holder: data?.holder ?? null,
    spent: Object.fromEntries((people ?? []).map((person) => [person.id, person.total])),
    billsPaid: bills.paid,
  });
  const needsSetup =
    canEdit && data?.estimate === null && money.contributed === 0 && money.groceries === 0;
  const isPlanned = money.contributed > 0 || money.extra !== 0;
  const kpis = [
    {
      label: 'Received',
      value: money.sent,
      of: money.toSend,
      onOpen: data?.starts ? undefined : () => jumpTo('contributions'),
    },
    {
      label: 'Groceries',
      // What someone without a budget buys comes out of the other money.
      value: money.groceries > 0 ? round(spent - money.spentFromPot) : spent,
      of: money.groceries,
      onOpen: () => jumpTo('groceries'),
    },
    {
      label: 'Bill Pay',
      value: bills.paid,
      of: bills.total,
      alert: bills.overdue > 0 ? `${bills.overdue} overdue` : undefined,
      onOpen: renderBills ? () => jumpTo('bills') : undefined,
    },
  ];
  const keyFigures = (
    <div role="group" aria-label="Key figures" className="grid grid-cols-3 gap-2">
      {kpis.map((kpi) => (
        <Kpi key={kpi.label} {...kpi} />
      ))}
    </div>
  );
  const billsCard = renderBills && (
    <div id="bills">{renderBills(isPlanned ? money.forBills : null)}</div>
  );
  const choosePeople = onChoosePeople && (
    <button
      type="button"
      onClick={onChoosePeople}
      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-ui-300 px-3 py-2.5 text-xs font-semibold text-ui-700"
    >
      <Users className="h-4 w-4" />
      Add or Remove People
    </button>
  );
  const byPerson = (
    <div id="groceries" className="space-y-2">
      <GroceriesByPerson
        monthKey={monthKey}
        people={people ?? []}
        total={spent}
        isPlanned={isPlanned}
        canOpen={(id) => lists.some((list) => list.id === id)}
        onOpen={onOpen}
      />
      {choosePeople}
    </div>
  );

  const spentCard = (
    <section
      aria-label="Home total"
      className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">Spent in {monthLabel}</h2>
        <span className="text-2xl font-extrabold text-ui-900 tabular-nums">{figure(total)}</span>
      </div>
    </section>
  );
  const startNotice = data?.starts && (
    <section
      aria-label="Home budget"
      className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm"
    >
      <h2 className="text-sm font-bold text-ui-700">
        The home budget starts in {formatMonth(data.starts)}
      </h2>
      <p className="mt-0.5 text-xs text-ui-500">
        Contributions and budgets from before then are not counted.
      </p>
      <button
        type="button"
        onClick={() => data.starts && onOpenMonth(data.starts)}
        className="mt-2 w-full py-2 px-3 rounded-xl bg-accent text-accent-ink text-xs font-semibold"
      >
        Open {formatMonth(data.starts).split(' ')[0]}
      </button>
    </section>
  );

  return (
    <main className="flex-1 px-3 pt-3 space-y-3">
      {(saveError || error) && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
          {saveError || error}
        </p>
      )}
      {!people && !error && <p className="py-8 text-center text-xs text-ui-500">Loading...</p>}
      {data && people && (
        <>
          {data.starts ? (
            wide ? (
              <>
                <div className={PC_COLUMNS}>
                  <div className="space-y-3">
                    {spentCard}
                    {startNotice}
                    {byPerson}
                  </div>
                  <div className="space-y-3">
                    {keyFigures}
                    {billsCard}
                  </div>
                </div>
              </>
            ) : (
              <>
                {spentCard}
                {keyFigures}
                {startNotice}
                {byPerson}
                {billsCard}
              </>
            )
          ) : needsSetup ? (
            <>
              <HomeSetup
                key={monthKey}
                month={monthLabel.split(' ')[0]}
                people={people}
                holder={people.find((person) => person.id === data.holder) ?? null}
                spent={total}
                busy={busy}
                onSave={async (plan) => {
                  if (await change({ action: 'setup', ...plan })) {
                    await change({ action: 'send_parts' });
                  }
                }}
                onChoosePeople={onChoosePeople}
              />
              {/* Only what is already there. */}
              {spent > 0 && byPerson}
              {bills.count > 0 && billsCard}
            </>
          ) : (
            <HomeCollection
              key={monthKey}
              homeName={homeName ?? HOME_NAME}
              people={people}
              separate={data.separate ?? []}
              estimate={data.estimate}
              shares={shares}
              gives={data.gives}
              money={money}
              billsTotal={bills.total}
              billsPaid={bills.paid}
              spent={total}
              monthKey={monthKey}
              keyFigures={keyFigures}
              overdue={bills.overdue}
              wide={wide}
              bills={billsCard}
              holder={people.find((person) => person.id === data.holder) ?? null}
              month={monthLabel.split(' ')[0]}
              carriedFrom={
                data.plan_from && data.plan_from !== monthKey ? formatMonth(data.plan_from) : null
              }
              carry={data.carry}
              lastMonth={data.last_month}
              formatMonth={formatMonth}
              onOpenMonth={onOpenMonth}
              canEdit={canEdit}
              busy={busy}
              onChange={change}
              parts={data.parts ?? null}
            >
              {byPerson}
            </HomeCollection>
          )}
        </>
      )}
    </main>
  );
}
