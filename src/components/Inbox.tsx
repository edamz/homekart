import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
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

/** How far to swipe to mark a message as read. */
const SWIPE_PX = 70;

/** One message. Swiping a new one either way marks it as read, as does opening it. */
function InboxRow({
  item,
  time,
  onOpen,
  onRead,
}: {
  item: InboxItem;
  time: string;
  onOpen: (item: InboxItem) => void;
  onRead: (item: InboxItem) => void;
}) {
  const [Icon, color] = LOOKS[item.kind];
  const [offset, setOffset] = useState(0);
  const startRef = useRef<{ x: number; y: number; isSwipe: boolean } | null>(null);
  const willRead = Math.abs(offset) >= SWIPE_PX;
  const stop = () => {
    startRef.current = null;
    setOffset(0);
  };
  return (
    <li
      className="relative touch-pan-y overflow-hidden"
      onTouchStart={(e) => {
        const { clientX, clientY } = e.touches[0];
        startRef.current =
          item.isNew && e.touches.length === 1 ? { x: clientX, y: clientY, isSwipe: false } : null;
      }}
      onTouchMove={(e) => {
        const start = startRef.current;
        if (!start) return;
        const dx = e.touches[0].clientX - start.x;
        const dy = e.touches[0].clientY - start.y;
        if (!start.isSwipe) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
          // Up or down scrolls.
          if (Math.abs(dy) >= Math.abs(dx)) return stop();
          start.isSwipe = true;
        }
        setOffset(Math.max(-120, Math.min(120, dx)));
      }}
      onTouchCancel={stop}
      onTouchEnd={(e) => {
        if (startRef.current?.isSwipe && e.cancelable) e.preventDefault();
        if (willRead) onRead(item);
        stop();
      }}
    >
      {offset !== 0 && (
        <span
          aria-hidden
          style={{ width: Math.abs(offset) }}
          className={`absolute inset-y-0 flex items-center justify-center gap-1 overflow-hidden text-xs font-bold text-white ${
            offset > 0 ? 'left-0' : 'right-0'
          } ${willRead ? 'bg-blue-700' : 'bg-blue-600'}`}
        >
          <Check className="h-4 w-4 shrink-0" strokeWidth={3} />
          Read
        </span>
      )}
      <div
        className="flex items-start"
        style={{
          transform: offset ? `translateX(${offset}px)` : undefined,
          transition: offset ? undefined : 'transform 150ms',
        }}
      >
        <button
          type="button"
          onClick={() => onOpen(item)}
          className="flex min-w-0 flex-1 items-start gap-2.5 px-3 py-2.5 text-left"
        >
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${color}`}>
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
            {time}
            {item.isNew && (
              <span role="img" aria-label="New" className="h-2 w-2 rounded-full bg-rose-600" />
            )}
          </span>
        </button>
        {item.isNew && (
          <button
            type="button"
            title="Mark as Read"
            aria-label={`Mark as read: ${item.title}`}
            onClick={() => onRead(item)}
            className="mr-1.5 mt-1.5 hidden shrink-0 rounded-lg p-1.5 text-ui-500 hover:bg-ui-100 hover:text-ui-900 pc:block"
          >
            <Check className="h-4 w-4" />
          </button>
        )}
      </div>
    </li>
  );
}

interface GroupProps {
  title: string;
  items: InboxItem[];
  today: string;
  /** These wait for the person. */
  waiting?: boolean;
  onOpen: (item: InboxItem) => void;
  onRead: (item: InboxItem) => void;
}

function Group({ title, items, today, waiting = false, onOpen, onRead }: GroupProps) {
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
        className={`divide-y overflow-hidden rounded-xl border ${
          waiting
            ? 'divide-amber-200 border-amber-300 bg-amber-50 dark:divide-amber-500/30 dark:border-amber-500/40 dark:bg-amber-500/10'
            : 'divide-ui-100 border-ui-200 bg-ui-0'
        }`}
      >
        {items.map((item) => (
          <InboxRow
            key={item.id}
            item={item}
            time={timeText(item.at, today, waiting)}
            onOpen={onOpen}
            onRead={onRead}
          />
        ))}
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
  onRead,
  onReadAll,
  onClose,
}: {
  /** Where the bell ends, so it opens right under it. */
  top: number;
  data: InboxData | null;
  failed: boolean;
  /** Today's date in the Maldives. */
  today: string;
  onOpen: (item: InboxItem) => void;
  onRead: (item: InboxItem) => void;
  onReadAll: () => void;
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
  const hasNew = [...(data?.needs ?? []), ...messages].some(({ isNew }) => isNew);
  const isEmpty = data !== null && data.needs.length === 0 && messages.length === 0;
  return (
    <div
      className="pinned fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 px-3 pb-3 pc:justify-start"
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
          <h2 className="flex-1 text-base font-bold text-ui-900">Inbox</h2>
          {hasNew && (
            <button
              type="button"
              onClick={onReadAll}
              className="shrink-0 py-1 text-xs font-semibold text-ui-600 underline underline-offset-2"
            >
              Mark All Read
            </button>
          )}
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
          {hasNew && (
            <p className="px-1 text-[11px] text-ui-500 pc:hidden">
              Swipe a message to mark it as read.
            </p>
          )}
          <Group
            title="Needs You"
            waiting
            items={data?.needs ?? []}
            {...{ today, onOpen, onRead }}
          />
          <Group title="Today" items={messages.filter(isToday)} {...{ today, onOpen, onRead }} />
          <Group
            title="Earlier"
            items={messages.filter((item) => !isToday(item))}
            {...{ today, onOpen, onRead }}
          />
        </div>
      </div>
    </div>
  );
}
