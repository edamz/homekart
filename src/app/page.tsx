'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { flushSync } from 'react-dom';
import { toPng } from 'html-to-image';
import { reportAsCsv, reportAsText } from '@/lib/home-report';
import { useHomeReport } from '@/lib/use-home-report';
import {
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  Share,
  ClipboardPaste,
  FileSpreadsheet,
  List,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Search,
  ArrowUp,
  ArrowDown,
  Repeat,
  RotateCcw,
  TrendingUp,
  Settings,
  Copy,
  AlertTriangle,
  Users,
  ChevronsUpDown,
  ShoppingBasket,
  House,
  Wallet,
  type LucideIcon,
  ReceiptText,
} from 'lucide-react';
import { getMaldivesDateKey, getMaldivesMonthKey, parseSmartLine } from '@/lib/supabase';
import { HEARTBEAT_MS, revealRow } from '@/lib/reveal';
import { forgetAllEntries, forgetEntries, loadSavedEntries, saveEntries } from '@/lib/saved-entries';
import LayoutSwitch from '@/components/LayoutSwitch';
import { useWide } from '@/lib/use-wide';
import { useShortcutPush } from '@/lib/use-shortcut-push';
import { PendingEntry, postEntry, usePendingEntries } from '@/lib/use-pending-entries';
import PendingEntries from '@/components/PendingEntries';
import HomeBills from '@/components/HomeBills';
import HomeList from '@/components/HomeList';
import HomeDashboard from '@/components/HomeDashboard';
import ListPicker from '@/components/ListPicker';
import HomeReportTable from '@/components/HomeReportTable';
import HomeYear from '@/components/HomeYear';
import PeopleModal from '@/components/PeopleModal';
import { ChooseCodeForm, postAuth, SignInForm } from '@/components/SignIn';
import { budgetPacing } from '@/lib/pacing';
import { canSeeHome, HOME_PUSH, type EnvKey, type Me, type OpenList } from '@/lib/people-types';
import { THEMES } from '@/lib/themes';
import QuickAddSheet from '@/components/QuickAddSheet';
import ShoppingList, { selectShoppingList } from '@/components/ShoppingList';
import PracticeMode from '@/components/PracticeMode';
import SettingsModal from '@/components/SettingsModal';
import TrashModal from '@/components/TrashModal';
import PasteModal from '@/components/PasteModal';
import UnlockDialog from '@/components/UnlockDialog';

interface Entry {
  id: string;
  month_key: string;
  items: string;
  amount: number;
  entry_date?: string | null;
  created_at?: string;
}

type ExportThemeKey = 'emerald' | 'classic' | 'midnight' | 'receipt';
type Tab = 'home' | 'log' | 'shop' | 'trends' | 'export';
type HomeView = 'budget' | 'bills' | 'list';
/** What supports the entries and the budget, shown smaller beside them. */
const SERVICE_TABS: Array<{ id: Tab; label: string; Icon: LucideIcon }> = [
  { id: 'shop', label: 'To Buy', Icon: ShoppingBasket },
  { id: 'trends', label: 'Trends', Icon: TrendingUp },
  { id: 'export', label: 'Report', Icon: FileSpreadsheet },
];
const HOME_VIEW_NAMES: Record<HomeView, string> = {
  budget: 'Overview',
  bills: 'Bill Pay',
  list: 'Everyone’s List',
};
const HOME_LIST_SEEN_KEY = 'homekart_home_list_seen';
type Access = 'checking' | 'error' | 'passcode' | 'pin' | 'signin' | 'choose_code' | 'ready';

/** The two lists there are until personal sign-ins are turned on. */
const HOUSEHOLD_LISTS: OpenList[] = [
  { id: 'mine', name: 'Adam', color: 'emerald' },
  { id: 'spouse', name: 'Amee', color: 'violet' },
];
const LISTS_KEY = 'homekart_open_lists';
/** The name of the tab beside Entries, so it has its place before the sign-in is checked. */
const HOME_TAB_KEY = 'homekart_open_lists_tab';
const HOME_TAB_ICONS: Record<string, LucideIcon> = {
  Budget: Wallet,
  'Bill Pay': ReceiptText,
  Home: House,
};

/** To Buy is amber for everyone, matching its tab. */
const SHOP_COLORS = {
  btnPrimary: 'bg-amber-400 hover:bg-amber-500 text-slate-900',
  btnIcon: 'bg-amber-400 disabled:bg-ui-300 text-slate-900',
  chip: 'bg-amber-50 dark:bg-amber-400/10 hover:bg-amber-100 dark:hover:bg-amber-400/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-400/30',
  focusBorder: 'focus:border-amber-500',
  activeText: 'text-amber-700 dark:text-amber-300',
  activeBgSoft: 'bg-amber-50 dark:bg-amber-400/10',
  activeBorderSoft: 'border-amber-200 dark:border-amber-400/30',
};

interface TrendMonthData {
  monthKey: string;
  label: string;
  shortLabel: string;
  total: number;
  count: number;
}

const EXPORT_THEMES: Record<
  ExportThemeKey,
  {
    name: string;
    dot: string;
    outerCanvas: string;
    card: string;
    banner: string;
    brand: string;
    month: string;
    theadRow: string;
    thIndex: string;
    thItems: string;
    thAmount: string;
    trEven: string;
    trOdd: string;
    tdIndex: string;
    tdItems: string;
    tdAmount: string;
    tfootRow: string;
    tfootLabel: string;
    tfootAmount: string;
  }
> = {
  emerald: {
    name: 'Emerald',
    dot: 'bg-emerald-500',
    outerCanvas: 'bg-slate-200 p-2.5 sm:p-3',
    card: 'w-full bg-white rounded-xl border-2 border-slate-900 shadow-md overflow-hidden',
    banner:
      'bg-slate-900 text-white px-4 py-2 flex items-center justify-between border-b-2 border-emerald-500',
    brand: 'text-base font-black tracking-widest text-emerald-400',
    month: 'text-xs font-semibold text-slate-200 text-right',
    theadRow:
      'bg-emerald-700 text-white font-bold uppercase tracking-wider text-[11px]',
    thIndex: 'border-b border-r border-emerald-600 py-2 px-2 text-center w-9',
    thItems: 'border-b border-r border-emerald-600 py-2 px-2.5 text-left',
    thAmount: 'border-b border-emerald-600 py-2 px-3 text-center whitespace-nowrap w-20',
    trEven: 'bg-white',
    trOdd: 'bg-slate-50',
    tdIndex:
      'border-b border-r border-slate-300 py-1.5 px-2 text-center font-semibold text-slate-600 tabular-nums',
    tdItems:
      'border-b border-r border-slate-300 py-1.5 px-2.5 text-slate-900 font-medium leading-snug break-words',
    tdAmount:
      'border-b border-r border-slate-300 py-1.5 px-3 text-center font-semibold text-slate-900 tabular-nums',
    tfootRow: 'bg-slate-900 text-white font-extrabold text-sm',
    tfootLabel:
      'py-2.5 px-3 text-left tracking-wide uppercase text-emerald-400',
    tfootAmount: 'py-2.5 px-3 text-center tabular-nums text-white',
  },
  classic: {
    name: 'Classic',
    dot: 'bg-slate-800',
    outerCanvas: 'bg-slate-200 p-2.5 sm:p-3',
    card: 'w-full bg-white rounded-xl border-2 border-slate-900 shadow-md overflow-hidden',
    banner:
      'bg-white text-slate-900 px-4 py-2 flex items-center justify-between border-b-2 border-slate-900',
    brand: 'text-base font-black tracking-widest text-slate-900',
    month: 'text-xs font-bold text-slate-600 text-right',
    theadRow:
      'bg-slate-100 text-slate-900 font-bold uppercase tracking-wider text-[11px]',
    thIndex: 'border-b border-r border-slate-400 py-2 px-2 text-center w-9',
    thItems: 'border-b border-r border-slate-400 py-2 px-2.5 text-left',
    thAmount: 'border-b border-r border-slate-400 py-2 px-3 text-center whitespace-nowrap w-20',
    trEven: 'bg-white',
    trOdd: 'bg-slate-50/70',
    tdIndex:
      'border-b border-r border-slate-300 py-1.5 px-2 text-center font-semibold text-slate-500 tabular-nums',
    tdItems:
      'border-b border-r border-slate-300 py-1.5 px-2.5 text-slate-900 font-medium leading-snug break-words',
    tdAmount:
      'border-b border-r border-slate-300 py-1.5 px-3 text-center font-semibold text-slate-900 tabular-nums',
    tfootRow: 'bg-slate-100 text-slate-900 font-extrabold text-sm border-t-2 border-slate-900',
    tfootLabel: 'py-2.5 px-3 text-left tracking-wide uppercase text-slate-900',
    tfootAmount: 'py-2.5 px-3 text-center tabular-nums text-slate-900',
  },
  midnight: {
    name: 'Midnight',
    dot: 'bg-indigo-500',
    outerCanvas: 'bg-slate-900 p-2.5 sm:p-3',
    card: 'w-full bg-slate-950 rounded-xl border border-slate-700 shadow-xl overflow-hidden',
    banner:
      'bg-slate-950 text-white px-4 py-2 flex items-center justify-between border-b border-emerald-500/60',
    brand: 'text-base font-black tracking-widest text-emerald-400',
    month: 'text-xs font-semibold text-slate-300 text-right',
    theadRow:
      'bg-slate-900 text-emerald-400 font-bold uppercase tracking-wider text-[11px]',
    thIndex: 'border-b border-r border-slate-800 py-2 px-2 text-center w-9',
    thItems: 'border-b border-r border-slate-800 py-2 px-2.5 text-left',
    thAmount: 'border-b border-r border-slate-800 py-2 px-3 text-center whitespace-nowrap w-20',
    trEven: 'bg-slate-950',
    trOdd: 'bg-slate-900/50',
    tdIndex:
      'border-b border-r border-slate-800 py-1.5 px-2 text-center font-semibold text-slate-500 tabular-nums',
    tdItems:
      'border-b border-r border-slate-800 py-1.5 px-2.5 text-slate-100 font-medium leading-snug break-words',
    tdAmount:
      'border-b border-r border-slate-800 py-1.5 px-3 text-center font-semibold text-white tabular-nums',
    tfootRow:
      'bg-slate-900 text-white font-extrabold text-sm border-t border-emerald-500/60',
    tfootLabel:
      'py-2.5 px-3 text-left tracking-wide uppercase text-emerald-400',
    tfootAmount: 'py-2.5 px-3 text-center tabular-nums text-emerald-400',
  },
  receipt: {
    name: 'Receipt',
    dot: 'bg-amber-600',
    outerCanvas: 'bg-[#e7e0d2] p-2.5 sm:p-3',
    card: 'w-full bg-[#faf6ee] rounded-xl border border-stone-400 shadow-md overflow-hidden font-mono',
    banner:
      'bg-[#f3ece0] text-stone-900 px-4 py-2 flex items-center justify-between border-b border-dashed border-stone-400',
    brand: 'text-base font-black tracking-widest text-stone-900',
    month: 'text-xs font-bold text-stone-600 text-right',
    theadRow:
      'bg-[#f3ece0] text-stone-700 font-bold uppercase tracking-wider text-[11px]',
    thIndex:
      'border-b border-r border-dashed border-stone-400 py-2 px-2 text-center w-9',
    thItems:
      'border-b border-r border-dashed border-stone-400 py-2 px-2.5 text-left',
    thAmount:
      'border-b border-dashed border-stone-400 py-2 px-3 text-center whitespace-nowrap w-20',
    trEven: 'bg-[#faf6ee]',
    trOdd: 'bg-[#f5efe4]',
    tdIndex:
      'border-b border-r border-dashed border-stone-300 py-1.5 px-2 text-center font-semibold text-stone-500 tabular-nums',
    tdItems:
      'border-b border-r border-dashed border-stone-300 py-1.5 px-2.5 text-stone-900 font-medium leading-snug break-words',
    tdAmount:
      'border-b border-r border-dashed border-stone-300 py-1.5 px-3 text-center font-semibold text-stone-900 tabular-nums',
    tfootRow:
      'bg-[#f3ece0] text-stone-900 font-extrabold text-sm border-t border-dashed border-stone-500',
    tfootLabel: 'py-2.5 px-3 text-left tracking-wide uppercase text-stone-800',
    tfootAmount: 'py-2.5 px-3 text-center tabular-nums text-stone-900',
  },
};

function formatMonthLabel(monthKey: string) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function formatShortMonth(monthKey: string) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'short',
  });
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function formatEntryDate(iso?: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function formatDayHeading(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

function formatEntryDateFull(iso?: string | null): string {
  if (!iso) return 'Date not recorded';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function resolveQuickDate(raw: string, monthKey: string): {
  cleaned: string;
  entryDate: string | null;
} {
  const [year, month] = monthKey.split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');

  const dayMatch = raw.match(/^\s*(\d{1,2})d\s+(.+)$/i);
  if (dayMatch) {
    const day = Math.min(31, Math.max(1, Number(dayMatch[1])));
    return {
      cleaned: dayMatch[2],
      entryDate: `${year}-${pad(month)}-${pad(day)}`,
    };
  }

  if (/^\s*yesterday\s+/i.test(raw)) {
    const now = new Date(Date.now() + 5 * 60 * 60 * 1000);
    const y = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
    return {
      cleaned: raw.replace(/^\s*yesterday\s+/i, ''),
      entryDate: y.toISOString().slice(0, 10),
    };
  }

  // Today, unless adding to another month, where the day isn't known.
  const today = getMaldivesDateKey();
  return { cleaned: raw, entryDate: today.startsWith(monthKey) ? today : null };
}

interface AppLink {
  tab: 'shop' | 'export' | 'home';
  env?: EnvKey;
  month?: string;
  /** Which part of Home. */
  view?: HomeView;
  /** Which To Buy list. */
  shop?: string;
}

const LIST_ID = /^[a-z0-9]{1,32}$/;
const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Reads a link from a notification or the To Buy icon. */
function readAppLink(search: string): AppLink | null {
  const params = new URLSearchParams(search);
  const month = params.get('month') ?? '';
  const env = params.get('list');
  if (params.get('tab') === 'shop') {
    return {
      tab: 'shop',
      env: env && LIST_ID.test(env) ? env : undefined,
      shop: params.get('shop') ?? undefined,
    };
  }
  if (params.get('tab') === 'home') {
    const view = params.get('view');
    return {
      tab: 'home',
      view: view === 'bills' || view === 'budget' ? view : 'list',
      month: MONTH_KEY.test(month) ? month : undefined,
    };
  }
  return env &&
    LIST_ID.test(env) &&
    params.get('tab') === 'export' &&
    MONTH_KEY.test(month)
    ? { tab: 'export', env, month }
    : null;
}

/** How long to hold an entry to repeat it. */
const HOLD_MS = 500;

function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function getEntriesSignature(list: Entry[]): string {
  return list.map((e) => `${e.id}:${e.items}:${Number(e.amount)}:${e.entry_date ?? ''}`).join('|');
}

export default function HomeKartApp() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [envKey, setEnvKey] = useState<EnvKey>('mine');
  /** Who is signed in, or null while personal sign-ins are off. */
  const [me, setMe] = useState<Me | null>(null);
  const [lists, setLists] = useState<OpenList[]>(HOUSEHOLD_LISTS);
  const [showPeople, setShowPeople] = useState(false);
  const [showLists, setShowLists] = useState(false);
  const [showChangeCode, setShowChangeCode] = useState(false);
  const [isMineShared, setIsMineShared] = useState<boolean>(false);
  const [access, setAccess] = useState<Access>('checking');
  const [hasMinePin, setHasMinePin] = useState<boolean>(false);
  const [minePinEntered, setMinePinEntered] = useState(false);
  const [removePin, setRemovePin] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>('');
  const [showPinModal, setShowPinModal] = useState<boolean>(false);
  const [monthKey, setMonthKey] = useState<string>(getMaldivesMonthKey);
  const [tab, setTab] = useState<Tab>('log');
  const [savedHomeTab, setSavedHomeTab] = useState<string | null>(null);
  const [homeRefresh, setHomeRefresh] = useState(0);
  const [homeView, setHomeView] = useState<HomeView>('budget');
  const [homeListNotice, setHomeListNotice] = useState(false);

  /** Goes up when a notification opens a list, so To Buy shows that one. */
  const [shopOpened, setShopOpened] = useState(0);

  const [quickInput, setQuickInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchAllMonths, setSearchAllMonths] = useState(false);
  const [allEntries, setAllEntries] = useState<Entry[]>([]);
  const [loadingAllEntries, setLoadingAllEntries] = useState(false);
  const quickInputRef = useRef<HTMLInputElement>(null);
  const wide = useWide();
  const [pinnedStaples, setPinnedStaples] = useState<string[]>([]);
  const [pinnedStaplesInput, setPinnedStaplesInput] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editItems, setEditItems] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [isReordering, setIsReordering] = useState(false);

  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);
  const savingRef = useRef(false);
  const [loading, setLoading] = useState(true);
  /** Whose entries, and for which month, are in `entries`. */
  const [loadedFor, setLoadedFor] = useState('');
  const [autoHideBinIcon, setAutoHideBinIcon] = useState(false);
  /** Showing the saved copy while access is checked. */
  const [showingSaved, setShowingSaved] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  /** The report shows the whole home budget instead of the open list. */
  const [reportsHome, setReportsHome] = useState(false);
  const [exportTheme, setExportTheme] = useState<ExportThemeKey>('emerald');
  const [showExportIndex, setShowExportIndex] = useState<boolean>(true);
  const [showExportDates, setShowExportDates] = useState<boolean>(false);

  const [monthlyBudget, setMonthlyBudget] = useState<number>(0);
  /** The home budget decides it, so Settings leaves it out. */
  const [budgetManaged, setBudgetManaged] = useState(false);
  /** The month whose home budget hasn't been set yet, if it is the open one. */
  const [waitingMonth, setWaitingMonth] = useState<string | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [practicing, setPracticing] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const settingsOpenRef = useRef(false);

  const [showTrashModal, setShowTrashModal] = useState(false);
  const [trashedEntries, setTrashedEntries] = useState<Entry[]>([]);
  const [loadingTrash, setLoadingTrash] = useState(false);
  const [trashFilterMonth, setTrashFilterMonth] = useState<string>('ALL');
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [copiedFormat, setCopiedFormat] = useState<'text' | 'csv' | null>(null);

  const [trendMonths, setTrendMonths] = useState<TrendMonthData[]>([]);
  /** Amee's total for the month shown, or null when it isn't known. */
  const [spouseTotal, setSpouseTotal] = useState<number | null>(null);
  const [loadingTrends, setLoadingTrends] = useState(false);

  const [deletedBackup, setDeletedBackup] = useState<{
    entry: Entry;
    index: number;
  } | null>(null);
  const pendingDeleteRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdPointRef = useRef({ x: 0, y: 0 });
  const [swipingId, setSwipingId] = useState<string | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<number>(0);
  /** Entries left in a month their date doesn't match, so the app doesn't ask again. */
  const [keptInMonth, setKeptInMonth] = useState<string[]>([]);
  const [movingMisplaced, setMovingMisplaced] = useState(false);
  /** Entries just added, which beat like a heart for a moment. */
  const [addedIds, setAddedIds] = useState<string[]>([]);
  /** The entry being held down long enough to repeat it on release. */
  const [heldId, setHeldId] = useState<string | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; id: string } | null>(null);

  const lastEntriesSigRef = useRef<string>('');
  /** Counts loads and changes made here, so a slow load never replaces something newer. */
  const entryLoadsRef = useRef(0);
  const entryChangesRef = useRef(0);
  const changeEntries = (next: React.SetStateAction<Entry[]>) => {
    entryChangesRef.current += 1;
    setEntries(next);
  };
  const lastBudgetRef = useRef<number>(0);
  const exportCardRef = useRef<HTMLDivElement>(null);
  const budgetInputRef = useRef<HTMLInputElement>(null);
  const pasteTextareaRef = useRef<HTMLTextAreaElement>(null);

  const envKeyRef = useRef(envKey);
  useEffect(() => {
    envKeyRef.current = envKey;
  }, [envKey]);

  /** Opens another list, dropping this one's data so it never shows under the other name. */
  const applyEnvSwitch = useCallback((next: EnvKey) => {
    setEnvKey(next);
    setEditingId(null);
    setDuplicateWarning(null);
    setEntries([]);
    setLoadedFor('');
    setAllEntries([]);
    setTrashedEntries([]);
    setTrendMonths([]);
    setSpouseTotal(null);
    setMonthlyBudget(0);
    setDeletedBackup(null);
    setShowSettingsModal(false);
    try {
      localStorage.setItem('homekart_env_key', next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const checkAccess = useCallback(
    async (env: EnvKey, quiet = false) => {
      if (!quiet) setAccess('checking');
      try {
        const res = await fetch('/api/auth', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);

        if (json.signin_required) {
          setAccess('signin');
          return;
        }
        if (json.me) {
          const open: OpenList[] = json.lists;
          setMe(json.me);
          setLists(open);
          try {
            localStorage.setItem(LISTS_KEY, JSON.stringify(open));
          } catch {
            // Ignore storage errors
          }
          if (json.must_change) {
            setAccess('choose_code');
            return;
          }
          if (!open.some((list) => list.id === env)) applyEnvSwitch(json.me.id);
          setAccess('ready');
          return;
        }

        setMe(null);
        setLists(HOUSEHOLD_LISTS);
        if (!HOUSEHOLD_LISTS.some((list) => list.id === env)) applyEnvSwitch('spouse');
        if (json.app_locked) setAccess('passcode');
        else if (env === 'mine' && json.mine_locked) setAccess('pin');
        else setAccess('ready');
      } catch {
        if (!quiet) setAccess('error');
      }
    },
    [applyEnvSwitch]
  );

  // Shows the right lock screen if access is withdrawn while the app is open.
  const apiFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      const res = await fetch(url, init);
      if (res.status === 401 || res.status === 403) {
        const body = await res.clone().json().catch(() => null);
        if (body?.code === 'passcode_required') setAccess('passcode');
        if (body?.code === 'mine_locked') setAccess('pin');
        if (['signin_required', 'choose_code', 'not_your_list'].includes(body?.code)) {
          checkAccess(envKeyRef.current);
        }
      }
      return res;
    },
    [checkAccess]
  );

  const push = useShortcutPush(envKey, access === 'ready', apiFetch);
  const homePush = useShortcutPush(
    HOME_PUSH,
    access === 'ready' && me?.home_list === true,
    apiFetch
  );

  useEffect(() => {
    let startEnv: EnvKey = 'mine';
    try {
      const savedLists = JSON.parse(localStorage.getItem(LISTS_KEY) ?? 'null');
      if (Array.isArray(savedLists) && savedLists.length > 0) setLists(savedLists);
      setSavedHomeTab(localStorage.getItem(HOME_TAB_KEY));
      const savedEnv = localStorage.getItem('homekart_env_key');
      if (savedEnv && LIST_ID.test(savedEnv)) {
        startEnv = savedEnv;
        setEnvKey(savedEnv);
      }
      // Opened from a notification or the To Buy icon.
      const link = readAppLink(
        window.location.pathname === '/buy' ? '?tab=shop' : window.location.search
      );
      if (link) {
        if (link.env) {
          startEnv = link.env;
          setEnvKey(link.env);
        }
        if (link.shop) selectShoppingList(startEnv, link.shop);
        setTab(link.tab);
        // Bills are part of the budget view for those who see that.
        if (link.view) setHomeView(link.view);
        if (link.month) setMonthKey(link.month);
      }
      const startMonth = link?.month ?? getMaldivesMonthKey();
      const saved = loadSavedEntries<Entry>(startEnv, startMonth);
      if (saved) {
        setEntries(saved.entries);
        setMonthlyBudget(saved.budget);
        setLoadedFor(`${startEnv}:${startMonth}`);
        setShowingSaved(true);
      }
      // The To Buy icon keeps its address, so a reload stays on To Buy.
      if (link?.env || link?.tab === 'home') {
        window.history.replaceState(null, '', '/');
      }
      setAutoHideBinIcon(localStorage.getItem('homekart_autohide_bin') === 'true');
      const kept = JSON.parse(localStorage.getItem('homekart_kept_in_month') ?? '[]');
      if (Array.isArray(kept)) setKeptInMonth(kept);
      const savedTheme = localStorage.getItem('homekart_export_theme') as ExportThemeKey | null;
      if (savedTheme && EXPORT_THEMES[savedTheme]) {
        setExportTheme(savedTheme);
      }
    } catch {
      // Ignore storage errors
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .catch((err) => console.error('Service worker failed', err));
    }
    checkAccess(startEnv);
  }, [checkAccess]);

  useEffect(() => {
    if (access !== 'checking') setShowingSaved(false);
    if (access === 'pin') forgetEntries('mine');
    if (access === 'passcode' || access === 'signin') forgetAllEntries();
  }, [access]);

  // A list that is no longer shared shouldn't stay on this device.
  useEffect(() => {
    if (access === 'ready' && me) forgetAllEntries(lists.map((list) => list.id));
  }, [access, me, lists]);

  useEffect(() => {
    const isLoaded = loadedFor === `${envKey}:${monthKey}`;
    if (access !== 'ready' || !isLoaded || monthKey !== getMaldivesMonthKey()) return;
    saveEntries(envKey, { month: monthKey, entries, budget: monthlyBudget });
  }, [access, loadedFor, envKey, monthKey, entries, monthlyBudget]);

  // Leave the offline screen by itself once the connection is back.
  useEffect(() => {
    if (access !== 'error') return;
    const retry = () => checkAccess(envKey);
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [access, envKey, checkAccess]);

  const handleSelectTheme = (themeKey: ExportThemeKey) => {
    setExportTheme(themeKey);
    try {
      localStorage.setItem('homekart_export_theme', themeKey);
    } catch {
      // Ignore storage errors
    }
  };

  const shownRef = useRef('');
  useEffect(() => {
    shownRef.current = `${envKey}:${monthKey}`;
  }, [envKey, monthKey]);

  const fetchBudget = useCallback(async (onlyIfChanged = false) => {
    try {
      const res = await apiFetch(
        `/api/settings?env=${encodeURIComponent(envKey)}&month=${encodeURIComponent(monthKey)}`
      );
      const json = await res.json();
      // Another list or month was opened meanwhile.
      if (shownRef.current !== `${envKey}:${monthKey}`) return;
      // Do not overwrite the sharing toggle while it is being edited.
      if (res.ok && !settingsOpenRef.current) {
        setIsMineShared(json.is_mine_shared === true);
        setHasMinePin(json.has_mine_pin === true);
        setMinePinEntered(json.mine_pin_entered === true);
        const saved: string[] | null = Array.isArray(json.pinned_staples)
          ? json.pinned_staples
          : null;
        // Staples used to live on each device. Add this device's to the list once.
        const legacy = (localStorage.getItem('homekart_pinned_staples') ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (legacy.length > 0) {
          const known = new Set((saved ?? []).map((s) => s.toLowerCase()));
          const merged = [
            ...(saved ?? []),
            ...legacy.filter((s) => !known.has(s.toLowerCase())),
          ];
          setPinnedStaples(merged);
          const mergeRes = await apiFetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ env_key: envKey, pinned_staples: merged }),
          });
          if (mergeRes.ok) localStorage.removeItem('homekart_pinned_staples');
        } else {
          setPinnedStaples(saved ?? []);
        }
      }
      if (res.ok) {
        setBudgetManaged(json.budget_managed === true);
        setWaitingMonth(json.budget_waiting === true ? monthKey : null);
      }
      if (res.ok && typeof json.monthly_budget === 'number') {
        if (!onlyIfChanged || json.monthly_budget !== lastBudgetRef.current) {
          lastBudgetRef.current = json.monthly_budget;
          setMonthlyBudget(json.monthly_budget);
        }
      }
    } catch {
      // Ignore network errors
    }
  }, [envKey, monthKey, apiFetch]);

  useEffect(() => {
    if (access === 'ready') fetchBudget(false);
  }, [access, fetchBudget]);

  // On a PC, N starts a new entry or To Buy item.
  useEffect(() => {
    if (!wide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      // Not behind an open window.
      if (document.querySelector('.fixed.inset-0')) return;
      const box = document.querySelector<HTMLInputElement>('[data-add-box]');
      if (!box) return;
      e.preventDefault();
      box.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wide]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showPasteModal) setShowPasteModal(false);
        else if (showQuickAdd) setShowQuickAdd(false);
        else if (showSettingsModal) setShowSettingsModal(false);
        else if (showTrashModal) setShowTrashModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showPasteModal, showQuickAdd, showSettingsModal, showTrashModal]);

  useEffect(() => {
    settingsOpenRef.current = showSettingsModal;
    if (showSettingsModal) {
      setTimeout(() => {
        // Leave the cursor alone if a field was already tapped.
        if (!(document.activeElement instanceof HTMLInputElement)) budgetInputRef.current?.focus();
      }, 50);
    }
  }, [showSettingsModal]);

  useEffect(() => {
    setFormError(null);
  }, [showQuickAdd]);

  useEffect(() => {
    setFormError(null);
    if (showPasteModal) {
      setTimeout(() => pasteTextareaRef.current?.focus(), 50);
    }
  }, [showPasteModal]);

  const fetchTrends = useCallback(async (targetMonthKey: string) => {
    setLoadingTrends(true);
    try {
      const res = await apiFetch(`/api/trends?month=${encodeURIComponent(targetMonthKey)}&env=${encodeURIComponent(envKey)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.keys) && json.totals) {
        const results: TrendMonthData[] = json.keys.map((k: string) => ({
          monthKey: k,
          label: formatMonthLabel(k),
          shortLabel: formatShortMonth(k),
          total: Number(json.totals[k]?.total || 0),
          count: Number(json.totals[k]?.count || 0),
        }));
        setTrendMonths(results);
        setSpouseTotal(typeof json.spouse_total === 'number' ? json.spouse_total : null);
      }
    } catch {
      // Ignore trend fetch errors
    } finally {
      setLoadingTrends(false);
    }
  }, [envKey]);

  useEffect(() => {
    if (access === 'ready') fetchTrends(monthKey);
  }, [access, monthKey, fetchTrends]);

  const fetchTrash = useCallback(async () => {
    setLoadingTrash(true);
    try {
      const res = await apiFetch(`/api/entries?trash=true&env=${encodeURIComponent(envKey)}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setErrorBanner(json.error || 'Could not load Recycle Bin.');
        return;
      }
      if (Array.isArray(json.entries)) {
        setTrashedEntries(
          json.entries.map((row: Entry) => ({
            ...row,
            amount: Number(row.amount),
          }))
        );
      }
    } catch {
      setErrorBanner('Offline or unreachable while loading Recycle Bin.');
    } finally {
      setLoadingTrash(false);
    }
  }, [envKey]);

  useEffect(() => {
    if (access === 'ready') fetchTrash();
  }, [access, fetchTrash]);

  const handleRestoreEntry = async (id: string) => {
    try {
      const res = await apiFetch('/api/entries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, restore: true }),
      });
      if (!res.ok) {
        setErrorBanner('Failed to restore entry.');
        return;
      }
      setErrorBanner(null);
      setTrashedEntries((prev) => prev.filter((item) => item.id !== id));
      await fetchEntries();
      fetchTrends(monthKey);
    } catch {
      setErrorBanner('Offline or unreachable while restoring entry.');
    }
  };

  const handlePermanentDelete = async (id: string) => {
    try {
      const res = await apiFetch(
        `/api/entries?id=${encodeURIComponent(id)}&permanent=true`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        setErrorBanner('Failed to permanently delete entry.');
        return;
      }
      setErrorBanner(null);
      setConfirmDeleteId(null);
      setTrashedEntries((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setErrorBanner('Offline or unreachable while deleting entry.');
    }
  };

  const handleEmptyTrash = async () => {
    try {
      const res = await apiFetch(`/api/entries?empty_trash=true&env=${encodeURIComponent(envKey)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setErrorBanner('Failed to empty Recycle Bin.');
        return;
      }
      setErrorBanner(null);
      setConfirmEmptyTrash(false);
      setTrashedEntries([]);
    } catch {
      setErrorBanner('Offline or unreachable while emptying Recycle Bin.');
    }
  };


  const normalizeItemText = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const findDuplicateEntry = (items: string, amount: number) => {
    const normItems = normalizeItemText(items);
    return entries.find(
      (e) => normalizeItemText(e.items) === normItems && Number(e.amount) === Number(amount)
    );
  };

  const showsHomeReport = reportsHome && me !== null && canSeeHome(me.role);
  const { report: homeReport, failed: homeReportFailed } = useHomeReport({
    open: showsHomeReport && tab === 'export',
    monthKey,
    withBills: me !== null && me.bills !== 'none',
    refreshCount: homeRefresh,
    apiFetch,
    formatMonth: formatMonthLabel,
  });
  const canExport = showsHomeReport ? homeReport !== null : entries.length > 0;

  const handleCopyExport = async (format: 'text' | 'csv') => {
    if (showsHomeReport && !homeReport) return;
    const content =
      showsHomeReport && homeReport
        ? format === 'csv'
          ? reportAsCsv(homeReport, monthKey)
          : reportAsText(homeReport, formatMonthLabel(monthKey))
        : format === 'csv'
        ? [
            'Index,Items,Amount,Month',
            ...entries.map(
              (e, idx) =>
                `${idx + 1},"${e.items.replace(/"/g, '""')}",${Number(e.amount)},${e.month_key}`
            ),
          ].join('\n')
        : [
            `HOMEKART — ${formatMonthLabel(monthKey)}`,
            ...entries.map((e, idx) => `${idx + 1}. ${e.items} — ${e.amount.toLocaleString()}`),
            `Total: ${totalAmount.toLocaleString()}`,
          ].join('\n');

    try {
      await navigator.clipboard.writeText(content);
      setCopiedFormat(format);
      setTimeout(() => setCopiedFormat(null), 2000);
    } catch {
      setErrorBanner('Could not copy to clipboard.');
    }
  };

  const fetchEntries = useCallback(async () => {
    const load = ++entryLoadsRef.current;
    const isLatest = () => load === entryLoadsRef.current;
    setLoading(true);
    try {
      let changes: number;
      let res: Response;
      let json;
      // Something added or changed here meanwhile may be missing from the answer, so ask again.
      do {
        changes = entryChangesRef.current;
        res = await apiFetch(`/api/entries?month=${encodeURIComponent(monthKey)}&env=${encodeURIComponent(envKey)}`);
        json = await res.json();
        if (!isLatest()) return;
      } while (changes !== entryChangesRef.current);
      if (!res.ok) {
        setErrorBanner(json.error || 'Failed to load entries.');
      }
      if (res.ok && Array.isArray(json.entries)) {
        setErrorBanner(null);
        const normalized = json.entries.map((row: Entry) => ({
          ...row,
          amount: Number(row.amount),
        }));
        lastEntriesSigRef.current = getEntriesSignature(normalized);
        setEntries(normalized);
        setLoadedFor(`${envKey}:${monthKey}`);
      }
    } catch (e) {
      if (!isLatest()) return;
      console.error('Failed to fetch entries', e);
      setErrorBanner('Could not load entries. Check your connection.');
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [monthKey, envKey]);

  const silentRefresh = useCallback(async () => {
    if (access !== 'ready' || editingId || isReordering) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return;
    }

    const loads = entryLoadsRef.current;
    const changes = entryChangesRef.current;
    try {
      const res = await apiFetch(`/api/entries?month=${encodeURIComponent(monthKey)}&env=${encodeURIComponent(envKey)}`);
      const json = await res.json();
      const isCurrent =
        loads === entryLoadsRef.current && changes === entryChangesRef.current;
      if (isCurrent && res.ok && Array.isArray(json.entries)) {
        const normalized = json.entries.map((row: Entry) => ({
          ...row,
          amount: Number(row.amount),
        }));
        const nextSig = getEntriesSignature(normalized);
        if (nextSig !== lastEntriesSigRef.current) {
          lastEntriesSigRef.current = nextSig;
          setEntries(normalized);
          fetchTrends(monthKey);
        }
      }
      fetchBudget(true);
    } catch {
      // Ignore silent background errors
    }
  }, [access, monthKey, envKey, editingId, isReordering, fetchBudget, fetchTrends]);

  useEffect(() => {
    if (access === 'ready') fetchEntries();
  }, [access, fetchEntries]);

  const {
    pending,
    add: addPending,
    discard: discardPending,
  } = usePendingEntries(() => {
    if (access !== 'ready') return;
    fetchEntries();
    fetchTrends(monthKey);
  });
  const visiblePending = pending.filter((entry) => entry.env_key === envKey);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        silentRefresh();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    const interval = setInterval(silentRefresh, 10000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(interval);
    };
  }, [silentRefresh]);

  useEffect(() => {
    if (!searchAllMonths) return;
    let active = true;
    setLoadingAllEntries(true);
    apiFetch(`/api/entries?all=true&env=${encodeURIComponent(envKey)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (active && Array.isArray(json.entries)) {
          setAllEntries(
            json.entries.map((row: Entry) => ({
              ...row,
              amount: Number(row.amount),
            }))
          );
        }
      })
      .catch(() => setErrorBanner('Could not load all months for search.'))
      .finally(() => {
        if (active) setLoadingAllEntries(false);
      });
    return () => {
      active = false;
    };
  }, [searchAllMonths, envKey, entries.length]);

  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);

  const prevMonthKey = useMemo(() => shiftMonthKey(monthKey, -1), [monthKey]);
  const prevMonthData = useMemo(
    () => trendMonths.find((m) => m.monthKey === prevMonthKey) || null,
    [trendMonths, prevMonthKey]
  );

  const monthDiff = prevMonthData ? totalAmount - prevMonthData.total : 0;
  const monthDiffPercent =
    prevMonthData && prevMonthData.total > 0
      ? Math.round((monthDiff / prevMonthData.total) * 100)
      : null;

  const searchPool = searchAllMonths && allEntries.length > 0 ? allEntries : entries;

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return searchPool
      .filter((entry) => {
        const shortDate = formatEntryDate(entry.entry_date)?.toLowerCase() ?? '';
        const fullDate = formatEntryDateFull(entry.entry_date).toLowerCase();
        return (
          entry.items.toLowerCase().includes(q) ||
          String(entry.amount).includes(q) ||
          entry.month_key.toLowerCase().includes(q) ||
          (entry.entry_date ?? '').includes(q) ||
          shortDate.includes(q) ||
          fullDate.includes(q)
        );
      })
      .sort((a, b) => {
        const da = a.entry_date ?? '';
        const db = b.entry_date ?? '';
        if (da !== db) return db.localeCompare(da);
        return b.month_key.localeCompare(a.month_key);
      });
  }, [entries, allEntries, searchAllMonths, searchQuery]);

  /** Newest day first, with undated entries last. A search is one plain list. */
  const entryGroups = useMemo(() => {
    const total = (list: Entry[]) =>
      Math.round(list.reduce((sum, entry) => sum + entry.amount, 0) * 100) / 100;
    if (searchQuery.trim()) {
      return [{ key: 'search', label: null, entries: filteredEntries, total: 0 }];
    }
    const byDay = new Map<string, Entry[]>();
    for (const entry of filteredEntries) {
      const day = entry.entry_date ?? '';
      byDay.set(day, [...(byDay.get(day) ?? []), entry]);
    }
    const today = getMaldivesDateKey();
    const yesterday = getMaldivesDateKey(new Date(Date.now() - 24 * 60 * 60 * 1000));
    return [...byDay.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([day, list]) => ({
        key: day || 'undated',
        label:
          day === today
            ? 'Today'
            : day === yesterday
              ? 'Yesterday'
              : day
                ? formatDayHeading(day)
                : byDay.size > 1
                  ? 'No Date'
                  : null,
        entries: list,
        total: total(list),
      }));
  }, [filteredEntries, searchQuery]);

  const lastBoughtMatch = useMemo(() => {
    if (!searchQuery.trim() || filteredEntries.length === 0) return null;
    return filteredEntries[0];
  }, [searchQuery, filteredEntries]);

  const filteredTotal = useMemo(
    () => filteredEntries.reduce((sum, item) => sum + item.amount, 0),
    [filteredEntries]
  );

  const frequentStaples = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const entry of entries) {
      const parts = entry.items
        .split(/[,&+/]/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s.length <= 22);
      for (const part of parts) {
        const key = part.toLowerCase();
        const existing = counts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(key, {
            label: part.charAt(0).toUpperCase() + part.slice(1),
            count: 1,
          });
        }
      }
    }
    const pinnedSet = new Set(pinnedStaples.map((s) => s.toLowerCase()));
    const autoList = Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .map((item) => item.label)
      .filter((label) => !pinnedSet.has(label.toLowerCase()));
    return [...pinnedStaples, ...autoList].slice(0, 8);
  }, [entries, pinnedStaples]);

  const handleStapleTap = (staple: string) => {
    const current = quickInput.trim();
    if (!current) {
      setQuickInput(`${staple} `);
    } else if (/^\d+(\.\d+)?$/.test(current)) {
      setQuickInput(`${staple} ${current}`);
    } else {
      setQuickInput(`${current.replace(/,\s*$/, '')}, ${staple} `);
    }
    quickInputRef.current?.focus();
  };

  const quickPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    const { cleaned, entryDate } = resolveQuickDate(quickInput, monthKey);
    const parsed = parseSmartLine(cleaned);
    if (!parsed) return null;
    return {
      items: parsed.items,
      amount: parsed.amount,
      dateLabel: entryDate ? formatEntryDate(entryDate) : null,
    };
  }, [quickInput, monthKey]);

  // iPhones only open the keyboard if the field is focused during the tap itself,
  // so the sheet has to be on screen before this handler returns.
  const inApp = access === 'ready' || (access === 'checking' && showingSaved);
  const canAdd = me?.can_record !== false;
  /** On a PC the add box stays beside the entries, instead of opening over them. */
  const hasAddPanel = wide && inApp && tab === 'log' && canAdd;

  const openQuickAdd = () => {
    if (!hasAddPanel) flushSync(() => setShowQuickAdd(true));
    quickInputRef.current?.focus();
  };

  /** Opens the add box filled in from an older entry, with the price ready to change. */
  const repeatEntry = (entry: Entry) => {
    const text = `${entry.items} ${entry.amount}`;
    flushSync(() => {
      setEditingId(null);
      setSearchQuery('');
      setSearchAllMonths(false);
      setMonthKey(getMaldivesMonthKey());
      setFormError(null);
      setQuickInput(text);
      if (!hasAddPanel) setShowQuickAdd(true);
    });
    quickInputRef.current?.focus();
    quickInputRef.current?.setSelectionRange(entry.items.length + 1, text.length);
  };

  /** Goes to the top of the list, or down to the new entry if it can't be seen from there. */
  const showAdded = (...ids: string[]) => {
    const [id] = ids;
    setAddedIds(ids);
    setTimeout(() => setAddedIds((current) => (current === ids ? [] : current)), HEARTBEAT_MS);
    revealRow(id ? `entry-${id}` : null, { fromTop: true });
  };

  const toggleAutoHideBin = () => {
    const next = !autoHideBinIcon;
    setAutoHideBinIcon(next);
    try {
      localStorage.setItem('homekart_autohide_bin', String(next));
    } catch {
      // Ignore storage errors
    }
  };

  const cancelHold = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
    setHeldId(null);
  };

  /** Saves an entry, or keeps it to send later. Resolves to an error message, or null. */
  const saveNewEntry = async (newEntry: PendingEntry): Promise<string | null> => {
    let res: Response;
    try {
      res = await postEntry(newEntry, apiFetch);
    } catch (err) {
      try {
        // No connection: keep it on this device and send it later.
        addPending(newEntry);
        return null;
      } catch {
        console.error('Add failed', err);
        return 'Could not add entry. Check your connection and try again.';
      }
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.entry) return json.error || 'Could not add entry.';

    if (newEntry.month_key === monthKey) {
      changeEntries((prev) => {
        const next = [
          ...prev.filter((item) => item.id !== json.entry.id),
          { ...json.entry, amount: Number(json.entry.amount) },
        ];
        lastEntriesSigRef.current = getEntriesSignature(next);
        return next;
      });
    } else {
      setDuplicateWarning(
        `Added to ${formatMonthLabel(newEntry.month_key)}, not the month shown here.`
      );
    }
    fetchTrends(monthKey);
    return null;
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const { cleaned, entryDate } = resolveQuickDate(quickInput, monthKey);
    const parsed = parseSmartLine(cleaned);
    if (!parsed || savingRef.current) return;

    if (entryDate && !isRealDate(entryDate)) {
      setFormError(`${entryDate} is not a valid date.`);
      return;
    }

    // "yesterday" can fall outside the month being viewed.
    const entryMonth = entryDate ? entryDate.slice(0, 7) : monthKey;
    const inViewedMonth = entryMonth === monthKey;

    const dup = inViewedMonth ? findDuplicateEntry(parsed.items, parsed.amount) : undefined;
    if (dup) {
      setDuplicateWarning(`Possible duplicate in ${formatMonthLabel(monthKey)}: "${dup.items}" (${dup.amount.toLocaleString()})`);
    } else {
      setDuplicateWarning(null);
    }

    const newEntry: PendingEntry = {
      id: crypto.randomUUID(),
      env_key: envKey,
      month_key: entryMonth,
      items: parsed.items,
      amount: parsed.amount,
      entry_date: entryDate,
    };

    savingRef.current = true;
    setSavingEntry(true);
    const message = await saveNewEntry(newEntry);
    savingRef.current = false;
    setSavingEntry(false);
    setFormError(message);
    if (!message) {
      setQuickInput('');
      setShowQuickAdd(false);
      showAdded(newEntry.id);
    }
  };

  const handleCheckout = (items: string, amount: number) =>
    saveNewEntry({
      id: crypto.randomUUID(),
      env_key: envKey,
      month_key: getMaldivesMonthKey(),
      items,
      amount,
      entry_date: getMaldivesDateKey(),
    });

  const handleBulkPaste = async () => {
    if (savingRef.current) return;
    const lines = pasteText.split(/\r?\n/).filter((l) => l.trim());
    const parsedLines = lines.map((l) => parseSmartLine(l));
    const readable = lines.filter((_, i) => parsedLines[i]);
    const unreadable = lines.filter((_, i) => !parsedLines[i]);
    if (readable.length === 0) {
      setFormError('No lines with a price were found.');
      return;
    }

    const dupCount = parsedLines.filter((p) => p && findDuplicateEntry(p.items, p.amount)).length;

    savingRef.current = true;
    setSavingEntry(true);
    setFormError(null);
    try {
      const res = await apiFetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          env_key: envKey,
          month_key: monthKey,
          lines: readable,
        }),
      });
      const json = await res.json();
      if (!res.ok || !Array.isArray(json.entries)) {
        setFormError(json.error || 'Could not import pasted lines.');
        return;
      }
      changeEntries((prev) => {
        const next = [
          ...prev,
          ...json.entries.map((row: Entry) => ({
            ...row,
            amount: Number(row.amount),
          })),
        ];
        lastEntriesSigRef.current = getEntriesSignature(next);
        return next;
      });
      setDuplicateWarning(
        dupCount > 0
          ? `${dupCount} pasted ${dupCount === 1 ? 'line matches' : 'lines match'} an existing entry this month.`
          : null
      );
      fetchTrends(monthKey);

      // Keep anything that was not imported so it can be fixed.
      setPasteText(unreadable.join('\n'));
      if (unreadable.length > 0) {
        setFormError(
          `Added ${json.entries.length}. The ${unreadable.length === 1 ? 'line' : 'lines'} left above had no price.`
        );
      } else {
        setShowPasteModal(false);
        showAdded(...json.entries.map((row: Entry) => row.id));
      }
    } catch (err) {
      console.error('Bulk paste failed', err);
      setFormError('Could not import. Check your connection and try again.');
    } finally {
      savingRef.current = false;
      setSavingEntry(false);
    }
  };

  const startEdit = (entry: Entry) => {
    setEditingId(entry.id);
    setEditItems(entry.items);
    setEditAmount(String(entry.amount));
    setEditDate(entry.entry_date ?? '');
  };

  const saveEdit = async (id: string) => {
    const num = parseFloat(editAmount);
    if (!editItems.trim() || isNaN(num)) return;
    const original = [...entries, ...allEntries].find((entry) => entry.id === id);
    if (!original) return;
    // A new date in another month moves the entry there.
    const isRedated = editDate && editDate !== original.entry_date;
    const entryMonth = isRedated ? editDate.slice(0, 7) : original.month_key;

    try {
      const res = await apiFetch('/api/entries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          items: editItems.trim(),
          amount: num,
          entry_date: editDate || null,
          ...(isRedated ? { month_key: entryMonth } : {}),
        }),
      });
      if (res.ok) {
        const applyEdit = (list: Entry[]) =>
          list.map((item) =>
            item.id === id
              ? {
                  ...item,
                  items: editItems.trim(),
                  amount: num,
                  entry_date: editDate || null,
                  month_key: entryMonth,
                }
              : item
          );
        setAllEntries(applyEdit);
        changeEntries((prev) => {
          const next = applyEdit(prev).filter((item) => item.month_key === monthKey);
          lastEntriesSigRef.current = getEntriesSignature(next);
          return next;
        });
        if (entryMonth !== original.month_key) {
          setDuplicateWarning(`Moved to ${formatMonthLabel(entryMonth)}.`);
          // Also brings the entry in if it was moved to the month shown.
          fetchEntries();
        }
        setEditingId(null);
        fetchTrends(monthKey);
      } else {
        const json = await res.json().catch(() => null);
        setErrorBanner(json?.error || 'Could not save changes.');
      }
    } catch (err) {
      console.error('Edit failed', err);
      setErrorBanner('Could not save changes.');
    }
  };

  /** Entries dated in a month other than the one they count in. */
  const misplaced = entries.filter(
    (entry) =>
      entry.entry_date &&
      !entry.entry_date.startsWith(entry.month_key) &&
      !keptInMonth.includes(entry.id)
  );

  const moveMisplaced = async () => {
    setMovingMisplaced(true);
    try {
      for (const entry of misplaced) {
        const res = await apiFetch('/api/entries', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: entry.id, month_key: entry.entry_date?.slice(0, 7) }),
        });
        if (!res.ok) throw new Error('Move failed');
      }
    } catch (err) {
      console.error('Moving entries failed', err);
      setErrorBanner('Could not move every entry. Check your connection and try again.');
    } finally {
      setMovingMisplaced(false);
      silentRefresh();
      fetchTrends(monthKey);
    }
  };

  const keepMisplaced = () => {
    const next = [...keptInMonth, ...misplaced.map((entry) => entry.id)];
    setKeptInMonth(next);
    try {
      localStorage.setItem('homekart_kept_in_month', JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const moveEntry = async (index: number, targetIndex: number) => {
    if (isReordering) return;
    if (targetIndex < 0 || targetIndex >= entries.length) return;

    setIsReordering(true);

    const currentEntry = entries[index];
    const targetEntry = entries[targetIndex];

    const parsedEditAmt = parseFloat(editAmount);
    const activeItems =
      editingId === currentEntry.id && editItems.trim()
        ? editItems.trim()
        : currentEntry.items;
    const activeAmount =
      editingId === currentEntry.id && !isNaN(parsedEditAmt)
        ? parsedEditAmt
        : currentEntry.amount;
    const activeDate =
      editingId === currentEntry.id
        ? editDate || null
        : currentEntry.entry_date ?? null;
    const targetDate = targetEntry.entry_date ?? null;

    const updated = [...entries];
    updated[index] = {
      ...currentEntry,
      items: targetEntry.items,
      amount: targetEntry.amount,
      entry_date: targetDate,
    };
    updated[targetIndex] = {
      ...targetEntry,
      items: activeItems,
      amount: activeAmount,
      entry_date: activeDate,
    };
    lastEntriesSigRef.current = getEntriesSignature(updated);
    changeEntries(updated);

    if (editingId === currentEntry.id) {
      setEditingId(targetEntry.id);
      setEditItems(activeItems);
      setEditAmount(String(activeAmount));
      setEditDate(activeDate ?? '');
    }

    try {
      const responses = await Promise.all([
        apiFetch('/api/entries', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: currentEntry.id,
            items: targetEntry.items,
            amount: targetEntry.amount,
            entry_date: targetDate,
          }),
        }),
        apiFetch('/api/entries', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: targetEntry.id,
            items: activeItems,
            amount: activeAmount,
            entry_date: activeDate,
          }),
        }),
      ]);
      if (responses.some((r) => !r.ok)) throw new Error('Reorder rejected');
    } catch (err) {
      console.error('Reorder failed', err);
      // A half-finished swap would overwrite one entry, so put both back.
      await Promise.allSettled(
        [currentEntry, targetEntry].map((item) =>
          apiFetch('/api/entries', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: item.id,
              items: item.items,
              amount: item.amount,
              entry_date: item.entry_date ?? null,
            }),
          })
        )
      );
      await fetchEntries();
      setErrorBanner('Could not reorder entries. Please check the list.');
    } finally {
      setIsReordering(false);
    }
  };

  const deleteEntryWithUndo = async (entry: Entry, index: number) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);

    changeEntries((prev) => {
      const next = prev.filter((item) => item.id !== entry.id);
      lastEntriesSigRef.current = getEntriesSignature(next);
      return next;
    });
    if (editingId === entry.id) setEditingId(null);
    setDeletedBackup({ entry, index });

    undoTimerRef.current = setTimeout(() => {
      setDeletedBackup(null);
    }, 5000);

    const request = apiFetch(`/api/entries?id=${encodeURIComponent(entry.id)}`, {
      method: 'DELETE',
    });
    pendingDeleteRef.current = request.then((r) => r.ok, () => false);

    try {
      const res = await request;
      if (!res.ok) throw new Error('Delete failed');
      fetchTrash();
      fetchTrends(monthKey);
    } catch (err) {
      console.error('Delete failed', err);
      setErrorBanner('Could not delete entry on server; restored to list.');
      changeEntries((prev) => {
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, entry);
        lastEntriesSigRef.current = getEntriesSignature(next);
        return next;
      });
      setDeletedBackup(null);
    }
  };

  const handleUndoDelete = async () => {
    if (!deletedBackup) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);

    const { entry, index } = deletedBackup;
    setDeletedBackup(null);

    // Restoring before the delete lands would leave the entry in the bin.
    const deleted = await pendingDeleteRef.current;
    if (!deleted) return;

    try {
      const res = await apiFetch('/api/entries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: entry.id, restore: true }),
      });
      if (!res.ok) throw new Error('Restore failed');
      if (entry.month_key === monthKey) {
        changeEntries((prev) => {
          if (prev.some((item) => item.id === entry.id)) return prev;
          const next = [...prev];
          next.splice(Math.min(index, next.length), 0, entry);
          lastEntriesSigRef.current = getEntriesSignature(next);
          return next;
        });
      }
      fetchTrash();
      fetchTrends(monthKey);
    } catch (err) {
      console.error('Undo failed', err);
      setErrorBanner('Could not undo. The entry is still in the Recycle Bin.');
    }
  };

  const saveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(budgetInput);
    const cleanVal = !isNaN(val) && val > 0 ? val : 0;

    const nextPinned = pinnedStaplesInput
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    setSavingBudget(true);
    setSettingsError(null);
    try {
      const res = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          env_key: envKey,
          ...(budgetManaged ? {} : { monthly_budget: cleanVal }),
          pinned_staples: nextPinned,
          // Sharing and the PIN belong to Adam's profile. A blank PIN means no change.
          ...(envKey === 'mine' && !me ? { is_mine_shared: isMineShared } : {}),
          ...(envKey === 'mine' && !me && (removePin || pinInput) ? { mine_pin: pinInput } : {}),
        }),
      });
      if (res.ok) {
        if (!budgetManaged) {
          lastBudgetRef.current = cleanVal;
          setMonthlyBudget(cleanVal);
        }
        setPinnedStaples(nextPinned);
        if (removePin || pinInput) {
          setHasMinePin(!removePin);
          setMinePinEntered(!removePin);
          push.refresh();
        }
        setShowSettingsModal(false);
      } else {
        const json = await res.json().catch(() => null);
        setSettingsError(json?.error || 'Could not save settings.');
      }
    } catch (err) {
      console.error('Failed to save budget', err);
      setSettingsError('Could not save settings. Check your connection.');
    } finally {
      setSavingBudget(false);
    }
  };

  const handleShareOrDownloadImage = async () => {
    if (!exportCardRef.current) return;
    setIsExporting(true);

    try {
      const dataUrl = await toPng(exportCardRef.current, {
        pixelRatio: 3,
      });

      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const reportName = showsHomeReport ? 'Home' : ui.name;
      const fileName = `HomeKart-${reportName}-${monthKey}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `HomeKart (${reportName}) — ${formatMonthLabel(monthKey)}`,
        });
      } else {
        const link = document.createElement('a');
        link.download = fileName;
        link.href = dataUrl;
        link.click();
      }
    } catch (err) {
      console.error('Export failed:', err);
      setErrorBanner('Could not generate export image.');
    } finally {
      setIsExporting(false);
    }
  };

  const budgetPercent =
    monthlyBudget > 0
      ? Math.min(100, Math.round((totalAmount / monthlyBudget) * 100))
      : 0;
  const budgetRemaining = monthlyBudget - totalAmount;

  const pacing = budgetPacing(monthKey, monthlyBudget, budgetRemaining);

  const maxTrendTotal = useMemo(() => {
    const maxVal = Math.max(...trendMonths.map((m) => m.total), 1);
    return maxVal;
  }, [trendMonths]);

  const sixMonthAverage = useMemo(() => {
    const active = trendMonths.filter((m) => m.total > 0);
    if (active.length === 0) return 0;
    return Math.round(
      active.reduce((sum, m) => sum + m.total, 0) / active.length
    );
  }, [trendMonths]);

  const avgPerTrip =
    entries.length > 0 ? Math.round(totalAmount / entries.length) : 0;

  const t = EXPORT_THEMES[exportTheme];
  const currentList = lists.find((list) => list.id === envKey) ?? lists[0];
  const ui = { name: currentList.name, ...THEMES[currentList.color] };
  const nextList = lists[(lists.indexOf(currentList) + 1) % lists.length];
  const seesHome = me !== null && canSeeHome(me.role);
  const seesBills = me !== null && me.bills !== 'none';
  const seesList = me?.home_list === true;
  const homeViews: HomeView[] = [
    ...(seesHome ? (['budget'] as const) : seesBills ? (['bills'] as const) : []),
    ...(seesList ? (['list'] as const) : []),
  ];
  const shownView = homeViews.find((view) => view === homeView) ?? homeViews[0];
  // Someone allowed only the bills gets a tab with just those.
  const onlyBills = seesBills && !seesHome && !seesList;
  const showHomeTab = homeViews.length > 0;
  // Home closes by itself if the role changes while it is open.
  const onHome = showHomeTab && tab === 'home';
  const homeTabName = showHomeTab ? (seesHome ? 'Budget' : onlyBills ? 'Bill Pay' : 'Home') : null;
  /** Until the sign-in is checked, the tab this phone had last time keeps its place. */
  const homeTabShown = access === 'checking' && me === null ? savedHomeTab : homeTabName;
  const homeOpening = access === 'checking' && tab === 'home' && !showHomeTab;
  /** What everyone uses most comes first, then the budget. */
  const mainTabs: Array<{ id: Tab; label: string; Icon: LucideIcon }> = [
    { id: 'log', label: 'Entries', Icon: List },
    ...(homeTabShown && HOME_TAB_ICONS[homeTabShown]
      ? [{ id: 'home' as const, label: homeTabShown, Icon: HOME_TAB_ICONS[homeTabShown] }]
      : []),
  ];
  useEffect(() => {
    if (access !== 'ready') return;
    setSavedHomeTab(homeTabName);
    try {
      if (homeTabName) localStorage.setItem(HOME_TAB_KEY, homeTabName);
      else localStorage.removeItem(HOME_TAB_KEY);
    } catch {
      // Ignore storage errors
    }
  }, [access, homeTabName]);
  useEffect(() => {
    if (access === 'ready' && tab === 'home' && !showHomeTab) setTab('log');
  }, [access, tab, showHomeTab]);
  // Entries were private before, so tell each person once that this changed.
  const listOpened = seesList && me.role !== 'admin' && access === 'ready';
  useEffect(() => {
    if (!listOpened) {
      setHomeListNotice(false);
      return;
    }
    try {
      setHomeListNotice(localStorage.getItem(HOME_LIST_SEEN_KEY) !== '1');
    } catch {
      setHomeListNotice(true);
    }
  }, [listOpened]);
  const dismissHomeListNotice = () => {
    setHomeListNotice(false);
    try {
      localStorage.setItem(HOME_LIST_SEEN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };
  // Two lists switch with one tap. More than that need a menu.
  const hasPicker =
    me !== null &&
    (me.can_create_budgets || lists.length > 2 || lists.some((list) => list.budget_of));

  const handleSwitchEnv = async (next: EnvKey) => {
    if (next === envKey) return;
    if (me) {
      if (lists.some((list) => list.id === next)) applyEnvSwitch(next);
      return;
    }
    try {
      if (next === 'spouse') {
        // Leaving Adam's profile locks it again on this device.
        const res = await fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lock_mine: true }),
        });
        if (!res.ok) throw new Error('Lock failed');
        forgetEntries('mine');
      } else {
        const res = await fetch('/api/auth', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        if (json.app_locked) {
          setAccess('passcode');
          return;
        }
        if (json.mine_locked) {
          setShowSettingsModal(false);
          setShowPinModal(true);
          return;
        }
      }
      applyEnvSwitch(next);
    } catch {
      setShowSettingsModal(false);
      setErrorBanner('Could not switch profile. Check your connection.');
    }
  };

  // A notification was tapped while the app was already open.
  const openLinkRef = useRef<(url: string) => void>(() => undefined);
  useEffect(() => {
    openLinkRef.current = (url) => {
      const link = readAppLink(url.split('?')[1] ?? '');
      if (!link) return;
      if (link.shop) {
        selectShoppingList(link.env ?? envKey, link.shop);
        setShopOpened((count) => count + 1);
      }
      setTab(link.tab);
      if (link.tab === 'home') {
        setHomeView(link.view ?? 'list');
        setMonthKey(link.month ?? getMaldivesMonthKey());
        setHomeRefresh((count) => count + 1);
      }
      if (link.month) setMonthKey(link.month);
      if (access === 'ready' && link.env) handleSwitchEnv(link.env);
    };
  });
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (typeof event.data?.open === 'string') openLinkRef.current(event.data.open);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  const shoppingList = (allowAdd: boolean) => (
    <ShoppingList
      key={`${envKey}:${shopOpened}`}
      envKey={envKey}
      ui={{ ...ui, ...SHOP_COLORS }}
      suggestions={frequentStaples}
      canAdd={allowAdd}
      apiFetch={apiFetch}
      onCheckout={handleCheckout}
    />
  );

  const submitUnlock = async (
    credential: { passcode: string } | { pin: string }
  ): Promise<string | null> => {
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credential),
      });
      if (res.ok) return null;
      const json = await res.json();
      return json.error || 'Could not unlock.';
    } catch {
      return 'Could not connect. Try again.';
    }
  };

  const renderBills = (leftForBills: number | null) => (
    <HomeBills
      key={monthKey}
      monthKey={monthKey}
      refreshCount={homeRefresh}
      leftForBills={leftForBills}
      apiFetch={apiFetch}
      onChanged={() => setHomeRefresh((count) => count + 1)}
    />
  );

  const signOut = async () => {
    let endpoint: string | undefined;
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      endpoint = (await registration?.pushManager?.getSubscription())?.endpoint;
    } catch {
      // Notifications were never turned on here.
    }
    const message = await postAuth({ sign_out: true, endpoint });
    if (message) {
      setSettingsError(message);
      return;
    }
    try {
      // Entries still waiting to be sent stay, and are sent when their owner signs in again.
      for (const key of Object.keys(localStorage)) {
        if (/^homekart_(entries|shop|push|open_lists|env_key)/.test(key)) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage errors
    }
    // Starting again leaves nothing of theirs in memory.
    window.location.replace('/');
  };

  const openPaste = () => {
    setShowQuickAdd(false);
    setShowPasteModal(true);
  };

  const quickAddSheet = (onOpenPaste?: () => void, panel = false) => (
    <QuickAddSheet
      panel={panel}
      envKey={envKey}
      apiFetch={apiFetch}
      entryCount={entries.length}
      ui={ui}
      quickInput={quickInput}
      setQuickInput={setQuickInput}
      quickInputRef={quickInputRef}
      monthKey={monthKey}
      resolveQuickDate={resolveQuickDate}
      quickPreview={quickPreview}
      frequentStaples={frequentStaples}
      onStapleTap={handleStapleTap}
      onSubmit={handleQuickAdd}
      error={formError}
      saving={savingEntry}
      onClose={() => setShowQuickAdd(false)}
      onOpenPaste={onOpenPaste}
    />
  );

  if (!inApp) {
    return (
      <div className="min-h-screen max-w-lg pc:max-w-none mx-auto flex flex-col items-center justify-center gap-3 bg-slate-900 text-slate-300 text-sm">
        <h1 className="text-lg font-extrabold tracking-wider text-emerald-400">HOMEKART</h1>
        {access === 'checking' && <p>Loading...</p>}
        {access === 'error' && (
          <>
            <p className="px-6 text-center">
              No connection. You can still add to {ui.name}&apos;s list, and it will be sent
              when you&apos;re back online.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => checkAccess(envKey)}
                className="px-4 py-2 rounded-xl border border-slate-600 font-semibold"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={openQuickAdd}
                className={`px-4 py-2 rounded-xl font-semibold ${ui.btnPrimary}`}
              >
                Add an Entry
              </button>
            </div>
            <PendingEntries entries={visiblePending} onDiscard={discardPending} />
            <div className="w-full max-w-sm bg-ui-50 rounded-2xl pb-3">{shoppingList(false)}</div>
            {showQuickAdd && quickAddSheet()}
          </>
        )}
        {access === 'passcode' && (
          <UnlockDialog
            key="passcode"
            title="Enter Household Passcode"
            onSubmit={async (passcode) => {
              const message = await submitUnlock({ passcode });
              if (!message) await checkAccess(envKey);
              return message;
            }}
          />
        )}
        {access === 'signin' && <SignInForm onDone={() => checkAccess(envKey)} />}
        {access === 'choose_code' && me && (
          <ChooseCodeForm name={me.name} onDone={() => checkAccess(envKey)} />
        )}
        {access === 'pin' && (
          <UnlockDialog
            key="pin"
            title="Enter Adam's PIN"
            numeric
            onSubmit={async (pin) => {
              const message = await submitUnlock({ pin });
              if (!message) setAccess('ready');
              return message;
            }}
            cancelLabel="Open Amee"
            onCancel={() => {
              applyEnvSwitch('spouse');
              setAccess('ready');
            }}
          />
        )}
      </div>
    );
  }

  if (practicing && access === 'ready' && me?.role === 'admin') {
    return (
      <PracticeMode
        who={me.name}
        theme={t}
        formatMonth={formatMonthLabel}
        apiFetch={apiFetch}
        onClose={() => setPracticing(false)}
      />
    );
  }

  return (
    <div className="min-h-screen max-w-lg mx-auto flex flex-col bg-ui-50 pb-24 shadow-xl pc:max-w-none pc:grid pc:grid-cols-[20rem_minmax(0,1fr)] pc:items-start pc:pb-0 pc:shadow-none">
      {/* Across the top on a phone, down the side on a PC. */}
      <header
        className={`sticky top-0 z-20 ${ui.headerBg} text-white px-4 pt-3.5 pb-3 shadow-md transition-colors duration-200 pc:h-screen pc:overflow-y-auto pc:px-5 pc:pt-5 pc:pb-20`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h1 className={`text-[15px] font-extrabold tracking-wider ${ui.brand}`}>HOMEKART</h1>
            {lists.length > 1 || hasPicker ? (
              <button
                type="button"
                onClick={() => (hasPicker ? setShowLists(true) : handleSwitchEnv(nextList.id))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs leading-none font-bold border transition ${ui.pill}`}
                title={`Switch list (${lists.map((list) => list.name).join(' / ')})`}
              >
                <span className="max-w-[84px] truncate leading-tight">{ui.name}</span>
                {!me && envKey === 'mine' && isMineShared && <Users className="w-3 h-3" />}
                <ChevronsUpDown className="w-3 h-3 opacity-70" />
              </button>
            ) : (
              <span
                className={`max-w-[120px] truncate px-2.5 py-1.5 rounded-full text-xs leading-none font-bold border ${ui.pill}`}
              >
                {ui.name}
              </span>
            )}
          </div>
          <div className="flex items-center -mr-2 text-slate-300">
            <button
              type="button"
              onClick={() => {
                fetchEntries();
                fetchBudget(false);
                fetchTrends(monthKey);
                setHomeRefresh((count) => count + 1);
              }}
              className="w-9 h-9 flex items-center justify-center rounded-lg hover:text-white active:scale-95 transition"
              title="Refresh Entries"
            >
              <RefreshCw className={`w-[18px] h-[18px] ${loading ? 'animate-spin' : ''}`} />
            </button>
            {(!autoHideBinIcon || trashedEntries.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  fetchTrash();
                  setConfirmDeleteId(null);
                  setConfirmEmptyTrash(false);
                  setShowTrashModal(true);
                }}
                className="relative w-9 h-9 flex items-center justify-center rounded-lg hover:text-white active:scale-95 transition"
                title="Recycle Bin"
              >
                <Trash2 className="w-[18px] h-[18px]" />
                {trashedEntries.length > 0 && (
                  <span
                    className={`absolute top-0.5 right-0 min-w-[15px] h-[15px] px-0.5 rounded-full ${ui.bar} text-slate-950 text-[10px] font-bold flex items-center justify-center leading-none`}
                  >
                    {trashedEntries.length}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                // Clear these before the window shows, so nothing typed is lost.
                setPinInput('');
                setRemovePin(false);
                setSettingsError(null);
                setPinnedStaplesInput(pinnedStaples.join(', '));
                setBudgetInput(monthlyBudget > 0 ? String(monthlyBudget) : '');
                fetchTrash();
                setShowSettingsModal(true);
              }}
              className="w-9 h-9 flex items-center justify-center rounded-lg hover:text-white active:scale-95 transition"
              title="Settings"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 mt-1 pc:mt-5 pc:block">
          <div className="flex items-center min-w-0 -ml-2 text-slate-300">
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              className="shrink-0 w-9 h-9 flex items-center justify-center rounded-lg hover:text-white active:scale-95 transition"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              aria-label="Month"
              className="min-w-0 bg-transparent text-base text-slate-100 font-semibold focus:outline-none [color-scheme:dark]"
            />
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              className="shrink-0 w-9 h-9 flex items-center justify-center rounded-lg hover:text-white active:scale-95 transition"
              aria-label="Next month"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          {/* Home has its own totals, for everyone. */}
          <div className={`text-right shrink-0 pc:mt-3 pc:text-left ${onHome || homeOpening ? 'hidden' : ''}`}>
            <span className="sr-only">Monthly Total</span>
            <span className="text-[28px] font-extrabold tracking-tight tabular-nums text-white block leading-none">
              {totalAmount.toLocaleString()}
            </span>
            {prevMonthData && prevMonthData.total > 0 && (
              <span
                className={`text-[11px] font-semibold block mt-1 leading-none ${
                  monthDiff <= 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {monthDiff === 0
                  ? `Same as ${prevMonthData.shortLabel}`
                  : monthDiff < 0
                    ? `↓ ${Math.abs(monthDiff).toLocaleString()} vs ${prevMonthData.shortLabel}`
                    : `↑ ${monthDiff.toLocaleString()} vs ${prevMonthData.shortLabel}`}
              </span>
            )}
          </div>
        </div>

        {waitingMonth === monthKey && !onHome && !homeOpening && (
          <p className="mt-2.5 pt-2 border-t border-slate-800 text-[11px] text-slate-300">
            {formatMonthLabel(monthKey).split(' ')[0]}&apos;s budget isn&apos;t set yet
          </p>
        )}
        {monthlyBudget > 0 && !onHome && !homeOpening && (
          <div className="mt-2.5 pt-2 border-t border-slate-800">
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-400">
                Budget:{' '}
                <strong className="text-slate-200">
                  {monthlyBudget.toLocaleString()}
                </strong>
              </span>
              <span
                className={
                  budgetRemaining < 0
                    ? 'text-rose-400 font-semibold'
                    : 'text-emerald-400 font-semibold'
                }
              >
                {budgetRemaining >= 0
                  ? `${budgetRemaining.toLocaleString()} left`
                  : `${Math.abs(budgetRemaining).toLocaleString()} over`}
                {pacing && (
                  <span className="text-slate-400 font-normal"> · {pacing}</span>
                )}
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  budgetPercent >= 100
                    ? 'bg-rose-500'
                    : budgetPercent >= 80
                    ? 'bg-amber-400'
                    : ui.bar
                }`}
                style={{ width: `${budgetPercent}%` }}
              />
            </div>
          </div>
        )}

        <nav
          aria-label="Main"
          className="mt-2.5 flex items-stretch gap-1 rounded-xl bg-slate-800 p-1 pc:mt-6 pc:flex-col pc:rounded-none pc:bg-transparent pc:p-0"
        >
          {mainTabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => setTab(id)}
              className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 py-2.5 text-sm font-bold rounded-lg whitespace-nowrap transition pc:flex-none pc:justify-start pc:gap-3 pc:px-3 pc:font-semibold ${
                tab === id ? ui.tabActive : 'text-slate-200 hover:text-white'
              }`}
            >
              <Icon className="shrink-0 w-4 h-4 max-[379px]:hidden" />
              {label}
            </button>
          ))}
          <span className="my-1.5 w-px shrink-0 bg-slate-600 pc:hidden" />
          {SERVICE_TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => setTab(id)}
              className={`shrink-0 min-w-[2.75rem] flex flex-col items-center justify-center gap-0.5 px-1 py-1 text-[11px] leading-none font-medium rounded-lg whitespace-nowrap transition pc:flex-row pc:justify-start pc:gap-3 pc:px-3 pc:py-2.5 pc:text-sm pc:font-semibold ${
                tab !== id
                  ? 'text-slate-300 hover:text-white'
                  : id === 'shop'
                    ? 'bg-amber-400 text-slate-900 shadow-sm'
                    : ui.tabActive
              }`}
            >
              <Icon className="shrink-0 w-4 h-4" />
              {label}
            </button>
          ))}
        </nav>
      </header>

      <div className="flex flex-1 flex-col pc:w-full pc:max-w-5xl pc:mx-auto pc:px-4 pc:pt-3 pc:pb-10">
      {errorBanner && (
        <div
          role="alert"
          className="mx-3 mt-3 flex items-center justify-between gap-2 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-300 text-xs px-3 py-2 rounded-lg"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-rose-500 dark:text-rose-300 hover:text-rose-700 dark:hover:text-rose-200"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {(tab === 'log' || tab === 'shop') && (
        <PendingEntries entries={visiblePending} onDiscard={discardPending} />
      )}

      {tab === 'log' && (
        <main
          className={`flex-1 px-3 pt-3 ${
            hasAddPanel ? 'pc:grid pc:grid-cols-[minmax(0,1fr)_20rem] pc:items-start pc:gap-4' : ''
          }`}
        >
          <div className="min-w-0">
          {homeListNotice && (
            <div className="mb-2 flex items-start gap-2 rounded-lg border border-ui-300 bg-ui-0 px-3 py-2 text-xs text-ui-700">
              <span className="flex-1">
                Everyone in the home budget can now see new entries in each other&apos;s lists, under
                Home. Older entries stay private.
              </span>
              <button
                type="button"
                onClick={dismissHomeListNotice}
                className="shrink-0 font-semibold text-emerald-700 dark:text-emerald-300"
              >
                OK
              </button>
            </div>
          )}
          {duplicateWarning && (
            <div className="mb-2 flex items-center justify-between gap-2 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-300 text-xs px-3 py-2 rounded-lg">
              <span className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                <span className="truncate">{duplicateWarning}</span>
              </span>
              <button type="button" onClick={() => setDuplicateWarning(null)} className="text-amber-600 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {misplaced.length > 0 && !editingId && (
            <div className="mb-2 bg-amber-50 dark:bg-amber-400/10 border border-amber-200 dark:border-amber-400/30 text-amber-900 dark:text-amber-300 text-xs px-3 py-2 rounded-lg">
              <p>
                Dated in another month, but counted in {formatMonthLabel(monthKey)}:
              </p>
              <ul className="mt-1 font-semibold">
                {misplaced.map((entry) => (
                  <li key={entry.id} className="break-words">
                    {entry.items} {entry.amount.toLocaleString()} ({formatEntryDate(entry.entry_date)})
                  </li>
                ))}
              </ul>
              <div className="flex gap-2 mt-2">
                <button
                  type="button"
                  onClick={moveMisplaced}
                  disabled={movingMisplaced}
                  className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-900 font-semibold disabled:opacity-50"
                >
                  Move to {misplaced.length === 1 ? 'Its' : 'Their'} Own Month
                </button>
                <button type="button" onClick={keepMisplaced} className="px-2 py-1.5 font-semibold">
                  Leave Here
                </button>
              </div>
            </div>
          )}

          {(entries.length > 0 || searchAllMonths) && (
            <div className="flex items-center gap-1.5 mb-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-ui-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search"
                  aria-label="Search items, amounts or dates"
                  className={`w-full bg-ui-0 border border-ui-200 rounded-lg pl-8 pr-8 py-1.5 text-base text-ui-800 placeholder:text-ui-400 focus:outline-none ${ui.focusBorder}`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ui-400 hover:text-ui-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {(searchQuery.trim() !== '' || searchAllMonths) && (
                <button
                  type="button"
                  onClick={() => setSearchAllMonths((prev) => !prev)}
                  title="Search Across All Months"
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    searchAllMonths
                      ? `${ui.activeBgSoft} ${ui.activeText} ${ui.activeBorderSoft}`
                      : 'bg-ui-0 text-ui-500 border-ui-200 hover:text-ui-700'
                  }`}
                >
                  All Months
                </button>
              )}
            </div>
          )}

          {lastBoughtMatch && (
            <div className={`${ui.activeBgSoft} border ${ui.activeBorderSoft} ${ui.activeText} text-xs px-3 py-1.5 rounded-lg mb-2 font-medium`}>
              {loadingAllEntries ? (
                'Searching all months...'
              ) : (
                <>
                  Last &ldquo;{searchQuery.trim()}&rdquo;:{' '}
                  <strong>{lastBoughtMatch.amount.toLocaleString()}</strong> on{' '}
                  <strong>{formatEntryDateFull(lastBoughtMatch.entry_date)}</strong> (
                  {lastBoughtMatch.month_key})
                </>
              )}
            </div>
          )}

          {searchQuery.trim() !== '' && (
            <div className="flex items-center justify-between bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-300 text-xs px-3 py-1.5 rounded-lg mb-2.5">
              <span>
                Found <strong>{filteredEntries.length}</strong>{' '}
                {filteredEntries.length === 1 ? 'trip' : 'trips'}
                {searchAllMonths ? ' (all months)' : ''}
              </span>
              <span className="font-bold tabular-nums">
                Subtotal: {filteredTotal.toLocaleString()}
              </span>
            </div>
          )}

          {loading && loadedFor !== `${envKey}:${monthKey}` ? (
            <div className="text-center py-12 text-xs text-ui-400">
              Loading entries...
            </div>
          ) : entries.length === 0 ? (
            <div className="text-center py-14 px-4 bg-ui-0 rounded-xl border border-dashed border-ui-300">
              <p className="text-sm font-medium text-ui-600">
                No entries for {formatMonthLabel(monthKey)}
              </p>
              <p className="text-xs text-ui-400 mt-1">
                {hasAddPanel ? 'Type in the add box' : 'Tap the + button below'} to add items, or add via your Shortcut.
              </p>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="text-center py-10 px-4 bg-ui-0 rounded-xl border border-ui-200">
              <p className="text-sm text-ui-500">
                No items matching &ldquo;{searchQuery}&rdquo;
              </p>
            </div>
          ) : (
entryGroups.map((group) => (
              <section key={group.key} className="mb-3">
                {group.label && (
                  <h2 className="flex justify-between px-1.5 mb-1 text-xs font-bold text-ui-600">
                    <span>{group.label}</span>
                    <span className="tabular-nums">{group.total.toLocaleString()}</span>
                  </h2>
                )}
                <div className="bg-ui-0 rounded-xl border border-ui-200 divide-y divide-ui-100 shadow-sm overflow-hidden">
                  {group.entries.map((entry, idx) => {
                    const realIndex = entries.findIndex((e) => e.id === entry.id);
                    const isSearching = searchQuery.trim() !== '';
                    // Outside a search, the heading above gives the date.
                    const formattedShortDate = isSearching ? formatEntryDate(entry.entry_date) : null;

                    return (
                      <React.Fragment key={entry.id}>

                        <div id={`entry-${entry.id}`} className="relative overflow-hidden">
                          {swipingId === entry.id && swipeOffset < 0 && (
                            <div className={`absolute inset-y-0 right-0 flex items-center justify-end pr-4 text-white text-xs font-bold w-full pointer-events-none transition-colors ${
                              swipingId === entry.id && swipeOffset <= -75 ? 'bg-rose-700' : 'bg-rose-600'
                            }`}>
                              <Trash2 className="w-4 h-4 mr-1" />
                              {swipingId === entry.id && swipeOffset <= -75 ? 'Release to Delete' : 'Delete'}
                            </div>
                          )}
                          <div
                            onTouchStart={(e) => {
                              cancelHold();
                              const onButton = (e.target as HTMLElement).closest('button');
                              if (editingId !== entry.id && !onButton && e.touches.length === 1) {
                                holdPointRef.current = {
                                  x: e.touches[0].clientX,
                                  y: e.touches[0].clientY,
                                };
                                holdTimerRef.current = setTimeout(() => setHeldId(entry.id), HOLD_MS);
                              }
                              if (editingId === entry.id || isSearching || e.touches.length !== 1) return;
                              touchStartRef.current = {
                                x: e.touches[0].clientX,
                                y: e.touches[0].clientY,
                                id: entry.id,
                              };
                              setSwipingId(entry.id);
                              setSwipeOffset(0);
                            }}
                            onTouchMove={(e) => {
                              if (
                                Math.hypot(
                                  e.touches[0].clientX - holdPointRef.current.x,
                                  e.touches[0].clientY - holdPointRef.current.y
                                ) > 10
                              ) {
                                cancelHold();
                              }
                              if (!touchStartRef.current || touchStartRef.current.id !== entry.id || e.touches.length !== 1) return;
                              const dx = e.touches[0].clientX - touchStartRef.current.x;
                              const dy = e.touches[0].clientY - touchStartRef.current.y;
                              if (Math.abs(dy) > Math.abs(dx) && Math.abs(swipeOffset) < 10) {
                                touchStartRef.current = null;
                                setSwipingId(null);
                                setSwipeOffset(0);
                                return;
                              }
                              if (dx < 0) {
                                setSwipeOffset(Math.max(dx, -110));
                              } else {
                                setSwipeOffset(0);
                              }
                            }}
                            onTouchCancel={() => {
                              cancelHold();
                              touchStartRef.current = null;
                              setSwipingId(null);
                              setSwipeOffset(0);
                            }}
                            onTouchEnd={(e) => {
                              const held = heldId === entry.id;
                              cancelHold();
                              if (held) {
                                // Opened on release, as iPhones only show the keyboard then.
                                e.preventDefault();
                                touchStartRef.current = null;
                                setSwipingId(null);
                                setSwipeOffset(0);
                                repeatEntry(entry);
                                return;
                              }
                              if (touchStartRef.current && touchStartRef.current.id === entry.id) {
                                if (swipeOffset <= -75) {
                                  deleteEntryWithUndo(entry, realIndex);
                                }
                              }
                              touchStartRef.current = null;
                              setSwipingId(null);
                              setSwipeOffset(0);
                            }}
                            style={{
                              transform:
                                swipingId === entry.id && swipeOffset < 0
                                  ? `translateX(${swipeOffset}px)`
                                  : 'translateX(0px)',
                              transition:
                                swipingId === entry.id ? 'none' : 'transform 180ms ease-out',
                            }}
                            className={`relative z-10 pl-3 pr-2.5 flex items-start gap-2 ${
                              editingId === entry.id
                                ? `${ui.activeBgSoft} py-2.5`
                                : `${heldId === entry.id ? 'bg-ui-100' : 'bg-ui-0'} py-1.5 select-none sm:select-auto [-webkit-touch-callout:none]`
                            } ${addedIds.includes(entry.id) ? `heartbeat ${ui.beat}` : ''}`}
                          >
                          {editingId === entry.id ? (
                            <div className="min-w-0 flex-1 flex flex-col gap-2">
                              <input
                                type="text"
                                value={editItems}
                                onChange={(e) => setEditItems(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveEdit(entry.id); } else if (e.key === 'Escape') { setEditingId(null); } }}
                                placeholder="Items"
                                className={`w-full min-w-0 bg-ui-0 border ${ui.activeBorderSoft} ${ui.focusBorder} rounded-md px-2.5 py-1.5 text-base text-ui-900 focus:outline-none`}
                              />
                              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  value={editAmount}
                                  onChange={(e) => setEditAmount(e.target.value)}
                                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveEdit(entry.id); } else if (e.key === 'Escape') { setEditingId(null); } }}
                                  placeholder="Amount"
                                  className={`w-24 min-w-0 bg-ui-0 border ${ui.activeBorderSoft} ${ui.focusBorder} rounded-md px-2 py-1.5 text-base font-semibold text-ui-900 tabular-nums focus:outline-none`}
                                />
                                <input
                                  type="date"
                                  value={editDate}
                                  onChange={(e) => setEditDate(e.target.value)}
                                  aria-label="Entry date"
                                  className={`min-w-0 bg-ui-0 border ${ui.activeBorderSoft} ${ui.focusBorder} rounded-md px-2 py-1.5 text-xs font-semibold text-ui-900 focus:outline-none`}
                                />
                                <div className="flex items-center gap-1 shrink-0">
                                  {!isSearching && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => moveEntry(realIndex, entries.indexOf(group.entries[idx - 1]))}
                                        disabled={idx === 0 || isReordering}
                                        className="p-1.5 bg-ui-0 border border-ui-300 disabled:opacity-30 text-ui-600 rounded-md active:scale-95"
                                        title="Move Up"
                                      >
                                        <ArrowUp className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => moveEntry(realIndex, entries.indexOf(group.entries[idx + 1]))}
                                        disabled={
                                          idx === group.entries.length - 1 || isReordering
                                        }
                                        className="p-1.5 bg-ui-0 border border-ui-300 disabled:opacity-30 text-ui-600 rounded-md active:scale-95"
                                        title="Move Down"
                                      >
                                        <ArrowDown className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => saveEdit(entry.id)}
                                    disabled={isReordering}
                                    className={`flex items-center gap-1 ${ui.btnPrimary} disabled:opacity-50 px-2.5 py-1.5 rounded-md text-xs font-semibold shadow-sm active:scale-95`}
                                    aria-label="Save"
                                  >
                                    <Check className="w-4 h-4" />
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    className="p-1.5 bg-ui-0 border border-ui-300 text-ui-600 rounded-md active:scale-95"
                                    aria-label="Cancel"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => repeatEntry(entry)}
                                className={`self-start flex items-center gap-1 py-1 text-xs font-semibold ${ui.activeText}`}
                              >
                                <Repeat className="w-3.5 h-3.5" />
                                Add Again Today
                              </button>
                            </div>
                          ) : (
                            <>
                              <div
                                onClick={() => startEdit(entry)}
                                className="min-w-0 flex-1 py-0.5 text-sm text-ui-800 leading-5 break-words cursor-pointer"
                              >
                                {entry.items}
                              </div>

                              {(searchAllMonths && isSearching || formattedShortDate) && (
                                <div className="shrink-0 h-6 flex items-center gap-1">
                                  {searchAllMonths && isSearching && (
                                    <span className={`px-1.5 py-0.5 rounded ${ui.activeBgSoft} border ${ui.activeBorderSoft} text-[9px] font-bold ${ui.activeText} uppercase leading-none`}>
                                      {formatShortMonth(entry.month_key)}
                                    </span>
                                  )}
                                  {formattedShortDate && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSearchQuery(formattedShortDate);
                                      }}
                                      className={`px-1.5 py-0.5 rounded bg-ui-100 text-[10px] font-semibold text-ui-500 leading-none transition ${ui.dateHover}`}
                                      title="Tap to filter by this date"
                                    >
                                      {formattedShortDate}
                                    </button>
                                  )}
                                </div>
                              )}

                              {/* Amount */}
                              <div
                                onClick={() => startEdit(entry)}
                                className="shrink-0 text-sm leading-6 font-bold text-ui-900 tabular-nums cursor-pointer"
                              >
                                {entry.amount.toLocaleString()}
                              </div>

                              <button
                                type="button"
                                onClick={() => startEdit(entry)}
                                className="hidden sm:inline-flex shrink-0 px-1.5 py-[5px] text-ui-400 hover:text-ui-600"
                                aria-label="Edit"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteEntryWithUndo(entry, realIndex)}
                                className="shrink-0 -my-1.5 -mr-1 px-2.5 py-[11px] text-ui-400 hover:text-rose-600 dark:hover:text-rose-200"
                                aria-label="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
              </section>
            ))
          )}
          </div>
          {hasAddPanel && <aside className="sticky top-3">{quickAddSheet(openPaste, true)}</aside>}
        </main>
      )}

      {homeOpening && (
        <main className="flex-1 px-3 pt-3">
          <p className="py-8 text-center text-sm text-ui-500">Loading...</p>
        </main>
      )}
      {onHome && homeViews.length > 1 && (
        <div
          role="group"
          aria-label="Home view"
          className="mx-3 mt-3 grid grid-cols-2 gap-1 pc:w-80 rounded-xl bg-ui-200 p-1"
        >
          {homeViews.map((view) => (
            <button
              key={view}
              type="button"
              aria-pressed={view === shownView}
              onClick={() => setHomeView(view)}
              className={`rounded-lg py-1.5 text-xs font-semibold ${
                view === shownView ? 'bg-ui-0 text-ui-900 shadow-sm' : 'text-ui-600'
              }`}
            >
              {HOME_VIEW_NAMES[view]}
            </button>
          ))}
        </div>
      )}
      {onHome && shownView === 'list' && (
        <main className="flex-1 px-3 pt-3 pc:w-full pc:max-w-3xl">
          <HomeList monthKey={monthKey} refreshCount={homeRefresh} apiFetch={apiFetch} />
        </main>
      )}
      {onHome && shownView === 'bills' && (
        <main className="flex-1 px-3 pt-3 pc:w-full pc:max-w-3xl">{renderBills(null)}</main>
      )}
      {onHome && shownView === 'budget' && (
        <HomeDashboard
          monthKey={monthKey}
          monthLabel={formatMonthLabel(monthKey)}
          lists={lists}
          refreshCount={homeRefresh}
          canEdit={canAdd}
          formatMonth={formatMonthLabel}
          onOpenMonth={setMonthKey}
          onChanged={() => fetchBudget(true)}
          apiFetch={apiFetch}
          onOpen={(id) => {
            handleSwitchEnv(id);
            setTab('log');
          }}
          renderBills={seesBills ? renderBills : undefined}
        />
      )}

      {tab === 'shop' && shoppingList(canAdd)}

      {tab === 'trends' && (
        <main className="flex-1 px-3 pt-3 space-y-3 pc:grid pc:grid-cols-2 pc:items-start pc:gap-3 pc:space-y-0">
          <div className="space-y-3">
          {seesHome && (
            <HomeYear
              year={monthKey.slice(0, 4)}
              refreshCount={homeRefresh}
              apiFetch={apiFetch}
              formatMonth={formatMonthLabel}
              onOpenMonth={(month) => {
                setMonthKey(month);
                setHomeView('budget');
                setTab('home');
              }}
            />
          )}
          {envKey === 'mine' && spouseTotal !== null && (
            <div className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-ui-500">
                  Household
                </h2>
                <span className="text-xl font-extrabold text-ui-900 tabular-nums">
                  {(Math.round((totalAmount + spouseTotal) * 100) / 100).toLocaleString()}
                </span>
              </div>
              <div className="mt-2 flex h-2 gap-0.5 rounded-full overflow-hidden bg-ui-100">
                {totalAmount + spouseTotal > 0 && (
                  <>
                    <div className="bg-emerald-500" style={{ flexGrow: totalAmount }} />
                    <div className="bg-violet-500" style={{ flexGrow: spouseTotal }} />
                  </>
                )}
              </div>
              <div className="mt-2 flex justify-between text-xs text-ui-600 tabular-nums">
                <span>
                  Adam <strong className="text-ui-900">{totalAmount.toLocaleString()}</strong>
                </span>
                <span>
                  Amee <strong className="text-ui-900">{spouseTotal.toLocaleString()}</strong>
                </span>
              </div>
            </div>
          )}

          <div className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-ui-500">
                Month Comparison
              </h2>
              {monthDiffPercent !== null && (
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    monthDiff <= 0
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70'
                      : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70'
                  }`}
                >
                  {monthDiff === 0
                    ? '0%'
                    : `${monthDiff > 0 ? '+' : ''}${monthDiffPercent}%`}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-ui-50 rounded-lg p-3 border border-ui-200">
                <span className="text-[11px] font-medium text-ui-500 block">
                  {formatMonthLabel(monthKey)}
                </span>
                <span className="text-lg font-extrabold text-ui-900 tabular-nums mt-0.5 block">
                  {totalAmount.toLocaleString()}
                </span>
                <span className="text-[11px] text-ui-400">
                  {entries.length} {entries.length === 1 ? 'trip' : 'trips'}
                </span>
              </div>

              <div className="bg-ui-50 rounded-lg p-3 border border-ui-200">
                <span className="text-[11px] font-medium text-ui-500 block">
                  {formatMonthLabel(prevMonthKey)}
                </span>
                <span className="text-lg font-extrabold text-ui-700 tabular-nums mt-0.5 block">
                  {prevMonthData ? prevMonthData.total.toLocaleString() : '—'}
                </span>
                <span className="text-[11px] text-ui-400">
                  {prevMonthData
                    ? `${prevMonthData.count} ${
                        prevMonthData.count === 1 ? 'trip' : 'trips'
                      }`
                    : 'No Data'}
                </span>
              </div>
            </div>

            {prevMonthData && prevMonthData.total > 0 && (
              <div className="mt-3 pt-2.5 border-t border-ui-100 text-xs text-ui-600 flex items-center justify-between">
                <span>Difference vs {prevMonthData.shortLabel}:</span>
                <span
                  className={`font-bold tabular-nums ${
                    monthDiff <= 0 ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300'
                  }`}
                >
                  {monthDiff === 0
                    ? '0'
                    : monthDiff < 0
                    ? `-${Math.abs(monthDiff).toLocaleString()} (Saved)`
                    : `+${monthDiff.toLocaleString()} (Higher)`}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-ui-0 rounded-xl border border-ui-200 p-3.5 shadow-sm">
              <span className="text-[11px] uppercase tracking-wider text-ui-400 block">
                Avg Per Trip
              </span>
              <span className="text-base font-extrabold text-ui-900 tabular-nums mt-0.5 block">
                {avgPerTrip.toLocaleString()}
              </span>
            </div>
            <div className="bg-ui-0 rounded-xl border border-ui-200 p-3.5 shadow-sm">
              <span className="text-[11px] uppercase tracking-wider text-ui-400 block">
                6-Month Avg
              </span>
              <span className="text-base font-extrabold text-ui-900 tabular-nums mt-0.5 block">
                {sixMonthAverage.toLocaleString()}
              </span>
            </div>
          </div>

          </div>

          <div className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-ui-500">
                6-Month Spending Trend
              </h2>
              <span className="text-[11px] text-ui-400">{wide ? 'Click' : 'Tap'} bar to open</span>
            </div>

            {loadingTrends && trendMonths.length === 0 ? (
              <div className="py-10 text-center text-xs text-ui-400">
                Loading trend data...
              </div>
            ) : (
              <div className="space-y-3">
                {trendMonths.map((item) => {
                  const isSelected = item.monthKey === monthKey;
                  const widthPct =
                    item.total > 0
                      ? Math.max(6, Math.round((item.total / maxTrendTotal) * 100))
                      : 0;

                  return (
                    <button
                      key={item.monthKey}
                      type="button"
                      onClick={() => {
                        setMonthKey(item.monthKey);
                        setTab('log');
                      }}
                      className="w-full text-left group"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span
                          className={`font-semibold ${
                            isSelected ? ui.activeText : 'text-ui-700'
                          }`}
                        >
                          {item.label}
                          <span className="ml-1.5 text-[10px] font-normal text-ui-400">
                            {item.count} {item.count === 1 ? 'trip' : 'trips'}
                          </span>
                          {monthlyBudget > 0 && item.total > monthlyBudget && (
                            <span className="ml-1.5 text-[10px] bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 px-1.5 py-0.5 rounded font-bold">
                              Over
                            </span>
                          )}
                          {isSelected && (
                            <span className={`ml-1.5 text-[10px] ${ui.activeBgSoft} ${ui.activeText} border ${ui.activeBorderSoft} px-1.5 py-0.5 rounded font-bold`}>
                              Selected
                            </span>
                          )}
                        </span>
                        <span className="font-bold tabular-nums text-ui-900">
                          {item.total.toLocaleString()}
                        </span>
                      </div>
                      <div className="w-full h-3 bg-ui-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isSelected
                              ? ui.bar
                              : `bg-ui-400 ${ui.trendHover}`
                          }`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      )}

      {tab === 'export' && (
        <main className="flex-1 px-2.5 sm:px-3 pt-3 pc:grid pc:grid-cols-[22rem_minmax(0,1fr)] pc:items-start pc:gap-6">
          <div>
          {seesHome && (
            <div
              role="group"
              aria-label="Report on"
              className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-ui-200 p-1"
            >
              {[false, true].map((home) => (
                <button
                  key={String(home)}
                  type="button"
                  aria-pressed={home === reportsHome}
                  onClick={() => setReportsHome(home)}
                  className={`truncate rounded-lg px-2 py-1.5 text-xs font-semibold ${
                    home === reportsHome ? 'bg-ui-0 text-ui-900 shadow-sm' : 'text-ui-600'
                  }`}
                >
                  {home ? 'Whole Home' : `${ui.name}’s List`}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-4 gap-1.5 bg-ui-200/80 p-1 rounded-xl mb-3">
            {(Object.keys(EXPORT_THEMES) as ExportThemeKey[]).map((key) => {
              const item = EXPORT_THEMES[key];
              const active = exportTheme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectTheme(key)}
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
                    active
                      ? 'bg-ui-0 text-ui-900 shadow-sm'
                      : 'text-ui-600 hover:text-ui-900'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                  <span className="truncate">{item.name}</span>
                </button>
              );
            })}
          </div>

          <div className={`grid ${showsHomeReport ? 'grid-cols-2' : 'grid-cols-4'} gap-1.5 mb-2.5`}>
            {!showsHomeReport && (
            <>
            <button
              type="button"
              onClick={() => setShowExportIndex((prev) => !prev)}
              className={`py-2 px-1 rounded-lg text-[11px] whitespace-nowrap font-semibold border transition ${
                showExportIndex
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-600 dark:border-slate-600'
                  : 'bg-ui-0 text-ui-600 border-ui-300 hover:bg-ui-50'
              }`}
            >
              Row # {showExportIndex ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => setShowExportDates((prev) => !prev)}
              className={`py-2 px-1 rounded-lg text-[11px] whitespace-nowrap font-semibold border transition ${
                showExportDates
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-600 dark:border-slate-600'
                  : 'bg-ui-0 text-ui-600 border-ui-300 hover:bg-ui-50'
              }`}
            >
              Dates {showExportDates ? 'On' : 'Off'}
            </button>
            </>
            )}
            <button
              type="button"
              onClick={() => handleCopyExport('text')}
              disabled={!canExport}
              className="py-2 px-1 rounded-lg bg-ui-0 border border-ui-300 disabled:opacity-40 text-[11px] whitespace-nowrap font-semibold text-ui-700 hover:bg-ui-50 flex items-center justify-center gap-1"
            >
              <Copy className="shrink-0 w-3 h-3" />
              {copiedFormat === 'text' ? 'Copied' : 'Copy Text'}
            </button>
            <button
              type="button"
              onClick={() => handleCopyExport('csv')}
              disabled={!canExport}
              className="py-2 px-1 rounded-lg bg-ui-0 border border-ui-300 disabled:opacity-40 text-[11px] whitespace-nowrap font-semibold text-ui-700 hover:bg-ui-50 flex items-center justify-center gap-1"
            >
              <Copy className="shrink-0 w-3 h-3" />
              {copiedFormat === 'csv' ? 'Copied' : 'Copy CSV'}
            </button>
          </div>

          <button
            onClick={handleShareOrDownloadImage}
            disabled={isExporting || !canExport}
            className={`w-full mb-3.5 ${ui.btnPrimary} disabled:bg-ui-300 font-semibold py-3 px-4 rounded-xl shadow-md flex items-center justify-center gap-2 active:scale-[0.99] transition`}
          >
            <Share className="w-4 h-4" />
            {isExporting ? 'Generating Image...' : wide ? 'Save Image' : 'Save to iPhone Photos / Share'}
          </button>

          </div>

          {showsHomeReport && !homeReport ? (
            <p
              role={homeReportFailed ? 'alert' : undefined}
              className="py-8 text-center text-xs text-ui-500"
            >
              {homeReportFailed ? 'Could not load the report. Check your connection.' : 'Loading...'}
            </p>
          ) : (
          /* Kept narrow on a PC, so the picture still reads well on a phone. */
          <div
            ref={exportCardRef}
            className={`w-full pc:max-w-md rounded-2xl overflow-hidden ${t.outerCanvas}`}
          >
            <div className={t.card}>
              <div className={t.banner}>
                <div className={t.brand}>HOMEKART</div>
                <div className={`${t.month} uppercase tracking-wide`}>
                  {showsHomeReport && 'Home, '}
                  {formatMonthLabel(monthKey)}
                </div>
              </div>

              {showsHomeReport && homeReport ? (
                <HomeReportTable report={homeReport} theme={t} />
              ) : (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className={t.theadRow}>
                    {showExportIndex && <th className={t.thIndex}>#</th>}
                    <th className={t.thItems}>Items</th>
                    <th className={t.thAmount}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry, index) => {
                    const shortDt = showExportDates ? formatEntryDate(entry.entry_date) : null;
                    return (
                      <tr
                        key={entry.id}
                        className={index % 2 === 0 ? t.trEven : t.trOdd}
                      >
                        {showExportIndex && <td className={t.tdIndex}>{index + 1}</td>}
                        <td className={t.tdItems}>
                          {entry.items}
                          {shortDt && (
                            <span className="ml-1.5 text-[10px] font-normal opacity-60">
                              {shortDt}
                            </span>
                          )}
                        </td>
                        <td className={`${t.tdAmount} whitespace-nowrap`}>
                          {entry.amount.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className={t.tfootRow}>
                    <td colSpan={showExportIndex ? 2 : 1} className={t.tfootLabel}>
                      Total
                    </td>
                    <td className={`${t.tfootAmount} whitespace-nowrap`}>
                      {totalAmount.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
              )}
            </div>
          </div>
          )}
        </main>
      )}

      </div>

      {deletedBackup && (
        <div className="fixed bottom-24 left-1/2 pc:bottom-8 pc:left-[calc(50%+10rem)] -translate-x-1/2 z-40 w-[92%] max-w-sm bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center justify-between gap-3">
          <span className="text-xs truncate">
            Deleted <strong>{deletedBackup.entry.items}</strong>
          </span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className={`shrink-0 flex items-center gap-1 ${ui.btnPrimary} text-xs font-bold px-3 py-1.5 rounded-lg active:scale-95 transition`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo
          </button>
        </div>
      )}

      {tab === 'log' && canAdd && !hasAddPanel && (
        <button
          type="button"
          onClick={openQuickAdd}
          aria-label="Add expense"
          className={`fixed bottom-5 right-5 sm:right-[max(1.25rem,calc(50vw-14.75rem))] pc:right-5 z-30 w-14 h-14 rounded-full shadow-2xl flex items-center justify-center active:scale-95 transition ${ui.btnPrimary}`}
        >
          <Plus className="w-7 h-7" />
        </button>
      )}

      {showQuickAdd && !hasAddPanel && quickAddSheet(openPaste)}

      {showSettingsModal && (
        <SettingsModal
          ui={ui}
          envKey={envKey}
          me={me}
          lists={lists}
          onOpenPeople={() => {
            setShowSettingsModal(false);
            setShowPeople(true);
          }}
          onPractice={() => {
            setShowSettingsModal(false);
            setPracticing(true);
          }}
          onChangeCode={() => {
            setShowSettingsModal(false);
            setShowChangeCode(true);
          }}
          onSignOut={signOut}
          onSwitchEnv={handleSwitchEnv}
          isMineShared={isMineShared}
          setIsMineShared={setIsMineShared}
          hasMinePin={hasMinePin}
          removePin={removePin}
          setRemovePin={setRemovePin}
          pinInput={pinInput}
          setPinInput={setPinInput}
          budgetManaged={budgetManaged}
          budgetInput={budgetInput}
          setBudgetInput={setBudgetInput}
          budgetInputRef={budgetInputRef}
          pinnedStaplesInput={pinnedStaplesInput}
          setPinnedStaplesInput={setPinnedStaplesInput}
          trashedCount={trashedEntries.length}
          onOpenTrash={() => {
            setShowSettingsModal(false);
            fetchTrash();
            setConfirmDeleteId(null);
            setConfirmEmptyTrash(false);
            setShowTrashModal(true);
          }}
          exportTheme={exportTheme}
          exportThemes={EXPORT_THEMES}
          onSelectTheme={handleSelectTheme}
          push={push}
          homePush={me?.home_list ? homePush : null}
          autoHideBinIcon={autoHideBinIcon}
          onToggleAutoHideBin={toggleAutoHideBin}
          apiFetch={apiFetch}
          onRestored={() => {
            fetchEntries();
            fetchTrash();
            fetchTrends(monthKey);
          }}
          savingBudget={savingBudget}
          error={settingsError}
          onSubmit={saveBudget}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showPeople && (
        <PeopleModal
          myId={me?.id ?? null}
          askPin={hasMinePin && !minePinEntered}
          apiFetch={apiFetch}
          onTurnedOn={() => {
            setShowPeople(false);
            checkAccess(envKey);
          }}
          onClose={() => {
            setShowPeople(false);
            // An admin may have turned something on for themselves.
            if (me) checkAccess(envKey, true);
          }}
        />
      )}

      {showLists && me && (
        <ListPicker
          me={me}
          lists={lists}
          envKey={envKey}
          apiFetch={apiFetch}
          onOpen={(id) => {
            setShowLists(false);
            handleSwitchEnv(id);
          }}
          onChanged={async (openId) => {
            await checkAccess(envKey, true);
            if (openId) {
              setShowLists(false);
              applyEnvSwitch(openId);
            }
          }}
          onClose={() => setShowLists(false)}
        />
      )}

      {showChangeCode && me && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
          <ChooseCodeForm
            name={me.name}
            askCurrent
            hasPin={me.has_pin}
            onDone={() => {
              setShowChangeCode(false);
              push.refresh();
              if (me.home_list) homePush.refresh();
            }}
            onCancel={() => setShowChangeCode(false)}
          />
        </div>
      )}

      {showTrashModal && (
        <TrashModal
          ui={ui}
          trashedEntries={trashedEntries}
          loadingTrash={loadingTrash}
          trashFilterMonth={trashFilterMonth}
          setTrashFilterMonth={setTrashFilterMonth}
          confirmDeleteId={confirmDeleteId}
          setConfirmDeleteId={setConfirmDeleteId}
          confirmEmptyTrash={confirmEmptyTrash}
          setConfirmEmptyTrash={setConfirmEmptyTrash}
          formatMonthLabel={formatMonthLabel}
          onRestore={handleRestoreEntry}
          onPermanentDelete={handlePermanentDelete}
          onEmptyTrash={handleEmptyTrash}
          error={errorBanner}
          onClose={() => setShowTrashModal(false)}
        />
      )}

      {showPasteModal && (
        <PasteModal
          ui={ui}
          pasteText={pasteText}
          setPasteText={setPasteText}
          pasteTextareaRef={pasteTextareaRef}
          onClose={() => setShowPasteModal(false)}
          onImport={handleBulkPaste}
          error={formError}
          saving={savingEntry}
        />
      )}

      {showPinModal && (
        <UnlockDialog
          title="Enter Adam's PIN"
          numeric
          onSubmit={async (pin) => {
            const message = await submitUnlock({ pin });
            if (!message) {
              setShowPinModal(false);
              applyEnvSwitch('mine');
            }
            return message;
          }}
          onCancel={() => setShowPinModal(false)}
        />
      )}

      <LayoutSwitch />
    </div>
  );
}
