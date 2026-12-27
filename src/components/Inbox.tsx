import React, { useEffect } from 'react';
import {
  Bell,
  CalendarDays,
  List,
  ReceiptText,
  ShoppingBag,
  TriangleAlert,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { INBOX_DAYS, type InboxData, type InboxItem, type InboxKind } from '@/lib/inbox-types';
import { getMaldivesDateKey } from '@/lib/supabase';

const LOOKS: Record<InboxKind, [LucideIcon, string]> = {
  part: [Wallet, 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300'],
  bill: [ReceiptText, 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'],
  bought: [
    ShoppingBag,
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  ],
  added: [List, 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'],
  budget: [TriangleAlert, 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'],
  month: [CalendarDays, 'bg-ui-100 text-ui-600'],
  shared: [Users, 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'],
};

function timeText(at: string, today: string, dayOnly: boolean): string {
  const date = new Date(at);
  if (dayOnly && getMaldivesDateKey(date) === today) return 'Today';
  return getMaldivesDateKey(date) === today
    ? date.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: 'Indian/Maldives',
      })
    : date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'Indian/Maldives',
      });
}

interface GroupProps {
  title: string;
  items: InboxItem[];
  today: string;
  /** These wait for the person. */
  waiting?: boolean;
  onOpen: (url: string) => void;
}

function Group({ title, items, today, waiting = false, onOpen }: GroupProps) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3
        className={`px-1 pb-1 text-xs font-bold ${
          waiting ? 'text-amber-700 dark:text-amber-300' : 'text-ui-500'
        }`}
      >
        {title}
      </h3>
      <ul
        className={`divide-y rounded-xl border ${
          waiting
            ? 'divide-amber-200 border-amber-300 bg-amber-50 dark:divide-amber-500/30 dark:border-amber-500/40 dark:bg-amber-500/10'
            : 'divide-ui-100 border-ui-200 bg-ui-0'
        }`}
      >
        {items.map((item) => {
          const [Icon, color] = LOOKS[item.kind];
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onOpen(item.url)}
                className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${color}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 break-words">
                  <span
                    className={`block text-sm leading-snug text-ui-900 ${
                      item.isNew ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {item.title}
                  </span>
                  <span className="block text-xs text-ui-500">{item.body}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 pt-0.5 text-[11px] text-ui-500">
                  {timeText(item.at, today, waiting)}
                  {item.isNew && (
                    <span
                      role="img"
                      aria-label="New"
                      className="h-2 w-2 rounded-full bg-rose-600"
                    />
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** What happened that this person should know, with what waits for them on top. */
export default function Inbox({
  top,
  data,
  failed,
  today,
  onOpen,
  onClose,
}: {
  /** Where the bell ends, so it opens right under it. */
  top: number;
  data: InboxData | null;
  failed: boolean;
  /** Today's date in the Maldives. */
  today: string;
  onOpen: (url: string) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const messages = data?.messages ?? [];
  const isToday = ({ at }: InboxItem) => getMaldivesDateKey(new Date(at)) === today;
  const isEmpty = data !== null && data.needs.length === 0 && messages.length === 0;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 px-3 pb-3 pc:justify-start"
      style={{ paddingTop: top + 8 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Inbox"
        className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-ui-50 shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-ui-50 px-4 pb-2 pt-4">
          <h2 className="text-base font-bold text-ui-900">Inbox</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inbox"
            className="shrink-0 p-1 text-ui-400 hover:text-ui-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-3 px-3 pb-4">
          {failed && (
            <p role="alert" className="px-1 text-xs font-semibold text-rose-600 dark:text-rose-300">
              Could not load the latest. Check your connection.
            </p>
          )}
          {!data && !failed && (
            <p className="px-1 py-6 text-center text-xs text-ui-500">Loading...</p>
          )}
          {isEmpty && (
            <div className="px-4 py-8 text-center">
              <Bell className="mx-auto h-8 w-8 text-ui-400" />
              <p className="mt-2 text-sm font-bold text-ui-900">You’re All Caught Up</p>
              <p className="mt-1 text-xs text-ui-500">
                New messages show here for {INBOX_DAYS} days.
              </p>
            </div>
          )}
          <Group title="Needs You" waiting items={data?.needs ?? []} {...{ today, onOpen }} />
          <Group title="Today" items={messages.filter(isToday)} {...{ today, onOpen }} />
          <Group
            title="Earlier"
            items={messages.filter((item) => !isToday(item))}
            {...{ today, onOpen }}
          />
        </div>
      </div>
    </div>
  );
}
