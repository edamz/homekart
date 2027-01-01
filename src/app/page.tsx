'use client';

import { withStaple } from '@/lib/staples';
import { describeMoney } from '@/lib/trip-types';
import { figure, round } from '@/lib/money';
import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import { flushSync } from 'react-dom';
import ReportTab from '@/components/ReportTab';
import { REPORT_THEMES, type ReportThemeKey } from '@/lib/report-themes';
import {
  Trash2,
  Edit3,
  Check,
  X,
  FileSpreadsheet,
  List,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Search,
  ArrowUp,
  ArrowDown,
  TrendingUp,
  Settings,
  Bell,
  AlertTriangle,
  Users,
  ChevronsUpDown,
  ShoppingBasket,
  House,
  Wallet,
  type LucideIcon,
  ReceiptText,
  Plus,
} from 'lucide-react';
import { capitalizeItems } from '@/lib/item-name';
import type { ListTrends as ListTrendsData } from '@/lib/trends';
import { useInbox } from '@/lib/use-inbox';
import { getMaldivesDateKey, getMaldivesMonthKey, parseSmartLine } from '@/lib/supabase';
import { HEARTBEAT_MS, revealRow } from '@/lib/reveal';
import { forgetAllEntries, forgetEntries, loadSavedEntries, saveEntries } from '@/lib/saved-entries';
import LayoutSwitch from '@/components/LayoutSwitch';
import { useWide } from '@/lib/use-wide';
import { useShortcutPush } from '@/lib/use-shortcut-push';
import { PendingEntry, postEntry, usePendingEntries } from '@/lib/use-pending-entries';
import PendingEntries from '@/components/PendingEntries';
import ByThisDay from '@/components/ByThisDay';
import PassingNote from '@/components/PassingNote';
import { useKeyboardRoom } from '@/lib/use-keyboard-room';
import { usePassingNote } from '@/lib/use-passing-note';
import { AddButton, EditForm, FoundBar, rowBinClass, SearchBox, UndoBar } from '@/components/SpendingParts';
import ToBuyCard from '@/components/ToBuyCard';
import HomeBills from '@/components/HomeBills';
import HomeList from '@/components/HomeList';
import HomeDashboard from '@/components/HomeDashboard';
import ListPicker from '@/components/ListPicker';
import Choice from '@/components/Choice';
import HomeTrends from '@/components/HomeTrends';
import ListTrends from '@/components/ListTrends';
import SeparateBudget from '@/components/SeparateBudget';
import ShortTerm from '@/components/ShortTerm';
import PeopleModal from '@/components/PeopleModal';
import { ChooseCodeForm, ChoosePinPage, postAuth, rememberPerson, SignInForm } from '@/components/SignIn';
import { budgetPacing } from '@/lib/pacing';
import {
  canSeeHome,
  HOME_PUSH,
  APP_THEMES,
  COLORS,
  type AppTheme,
  type EnvKey,
  type Me,
  type OpenList,
} from '@/lib/people-types';
import { SHOP_COLORS, THEMES } from '@/lib/themes';
import { budgetLooks, budgetsOf, mainLook, type Look } from '@/lib/budget-look';
import { forgetTrips, useTrips } from '@/lib/use-trips';
import { useMyPart } from '@/lib/use-my-part';
import MyPartCard from '@/components/MyPartCard';
import CategoryIcon from '@/components/CategoryIcon';
import { CategorySelect } from '@/components/CategoryPicker';
import { categoryOf, choicesFor, MONTHLY_CATEGORIES, type Category } from '@/lib/categories';
import Rearrange, { dragClass } from '@/components/Rearrange';
import QuickAddSheet from '@/components/QuickAddSheet';
import ShoppingList, { selectShoppingList } from '@/components/ShoppingList';
import PracticeMode from '@/components/PracticeMode';
import Inbox from '@/components/Inbox';
import AppSettings from '@/components/AppSettings';
import { ListSettings, TripSettings } from '@/components/BudgetSettings';
import SettingsModal from '@/components/SettingsModal';
import TrashModal from '@/components/TrashModal';
import PasteModal from '@/components/PasteModal';
import { entriesName, HOME_NAME, titleOf } from '@/lib/budget-name';
import UnlockDialog from '@/components/UnlockDialog';

interface Entry {
  id: string;
  month_key: string;
  items: string;
  amount: number;
  entry_date?: string | null;
  created_at?: string;
  /** The id of its category. */
  type?: string;
}

/** 'short' is a short-term budget, which is a place of its own without the other tabs. */
type Tab = 'home' | 'log' | 'shop' | 'trends' | 'export' | 'short';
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
  list: 'Everyone’s Spending',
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
const NO_BUDGETS_KEY = 'homekart_no_budgets';
/** The colours of the list that was last open, so they don't change while opening. */
const THEME_KEY = 'homekart_open_lists_theme';
const HOME_TAB_ICONS: Record<string, LucideIcon> = {
  Budget: Wallet,
  'Bill Pay': ReceiptText,
  Everyone: House,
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
  tab: 'shop' | 'export' | 'home' | 'part' | 'log' | 'short';
  env?: EnvKey;
  month?: string;
  /** Which part of Home. */
  view?: HomeView;
  /** Which To Buy list. */
  shop?: string;
  /** Which short-term budget. */
  trip?: string;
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
  if (params.get('tab') === 'part' && MONTH_KEY.test(month)) return { tab: 'part', month };
  if (params.get('tab') === 'home') {
    const view = params.get('view');
    return {
      tab: 'home',
      env: env && LIST_ID.test(env) ? env : undefined,
      view: view === 'bills' || view === 'budget' ? view : 'list',
      month: MONTH_KEY.test(month) ? month : undefined,
    };
  }
  const trip = params.get('trip');
  if (trip) return { tab: 'short', trip };
  if (!env || !LIST_ID.test(env)) return null;
  if (params.get('tab') === 'export' && MONTH_KEY.test(month)) return { tab: 'export', env, month };
  return params.get('tab') ? null : { tab: 'log', env };
}

function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const LOAD_TIMEOUT_MS = 8000;
const LOAD_ATTEMPTS = 3;
const LOAD_RETRY_MS = 1000;

/** Says a changed category, and nothing when it is as it was. */
const typeChange = (before: string | null | undefined, after: string | null | undefined) =>
  (before ?? null) === (after ?? null) ? {} : { type: after ?? null };

function getEntriesSignature(list: Entry[]): string {
  return list.map((e) => `${e.id}:${e.items}:${Number(e.amount)}:${e.entry_date ?? ''}:${e.type ?? ''}`).join('|');
}

export default function HomeKartApp() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [envKey, setEnvKey] = useState<EnvKey>('mine');
  /** Who is signed in, or null while personal sign-ins are off. */
  const [me, setMe] = useState<Me | null>(null);
  const [lists, setLists] = useState<OpenList[]>(HOUSEHOLD_LISTS);
  const [savedLook, setSavedLook] = useState<Look | null>(null);
  const [showPeople, setShowPeople] = useState(false);
  /** The lists, or straight to the form for a short-term budget. */
  /** How far down the list menu opens, which is just under the name, or null while closed. */
  const [listsTop, setListsTop] = useState<number | null>(null);
  /** The short-term budget that was opened. */
  const [shortOpen, setShortOpen] = useState<string | null>(null);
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
  /** Set when there was only their own spending to open the last time: 'new' if they may make one. */
  const [savedNoBudgets, setSavedNoBudgets] = useState<string | null>(null);
  useKeyboardRoom();
  const [homeRefresh, setHomeRefresh] = useState(0);
  const [addNote, showAddNote] = usePassingNote();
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
  const [editCategory, setEditCategory] = useState<string | null>(null);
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
  const [budgetLoadedFor, setBudgetLoadedFor] = useState('');
  const [autoHideBinIcon, setAutoHideBinIcon] = useState(true);
  /** Showing the saved copy while access is checked. */
  const [showingSaved, setShowingSaved] = useState(false);
  /** The report shows the whole home budget instead of the open list. */
  const [reportsHome, setReportsHome] = useState(true);
  const [exportTheme, setExportTheme] = useState<ReportThemeKey>('emerald');

  const [monthlyBudget, setMonthlyBudget] = useState<number>(0);
  /** The open budget's own categories, or null when it has only what each starts with. */
  const [ownCategories, setOwnCategories] = useState<Category[] | null>(null);
  const categories = ownCategories ?? MONTHLY_CATEGORIES;
  /** What they chose for the item being added, or undefined until they do. */
  const [quickCategory, setQuickCategory] = useState<string | null | undefined>(undefined);
  /** The same list again changes nothing on screen. */
  const showCategories = useCallback((next: Category[] | null) => {
    setOwnCategories((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
  }, []);
  /** The home budget decides it, so Settings leaves it out. */
  const [budgetManaged, setBudgetManaged] = useState(false);
  /** The month whose home budget hasn't been set yet, if it is the open one. */
  const [waitingMonth, setWaitingMonth] = useState<string | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  /** The row of App Settings that is open to begin with. */
  const [settingsStart, setSettingsStart] = useState<string | null>(null);
  /** The list or short-term budget whose settings are open. They close if it does. */
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const closeInbox = useCallback(() => setInboxTop(null), []);
  const closeSettings = useCallback(() => {
    setShowSettingsModal(false);
    setSettingsFor(null);
    setSettingsStart(null);
  }, []);
  const [practicing, setPracticing] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const settingsOpenRef = useRef(false);
  const topRowRef = useRef<HTMLDivElement>(null);

  const [showTrashModal, setShowTrashModal] = useState(false);
  const [trashedEntries, setTrashedEntries] = useState<Entry[]>([]);
  const [loadingTrash, setLoadingTrash] = useState(false);
  const [trashFilterMonth, setTrashFilterMonth] = useState<string>('ALL');
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  /** The open list over the last months, or null until it has loaded. */
  const [trends, setTrends] = useState<ListTrendsData | null>(null);
  const [trendsFailed, setTrendsFailed] = useState(false);
  /** Whether Trends shows the home budget, or null to go by whether it has started. */
  const [trendsPick, setTrendsPick] = useState<boolean | null>(null);

  const [deletedBackup, setDeletedBackup] = useState<{
    entry: Entry;
    index: number;
  } | null>(null);
  const pendingDeleteRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [swipingId, setSwipingId] = useState<string | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<number>(0);
  /** Entries left in a month their date doesn't match, so the app doesn't ask again. */
  const [keptInMonth, setKeptInMonth] = useState<string[]>([]);
  const [movingMisplaced, setMovingMisplaced] = useState(false);
  /** Entries just added, which beat like a heart for a moment. */
  const [addedIds, setAddedIds] = useState<string[]>([]);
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
  const budgetInputRef = useRef<HTMLInputElement>(null);
  const pasteTextareaRef = useRef<HTMLTextAreaElement>(null);

  const envKeyRef = useRef(envKey);
  useEffect(() => {
    envKeyRef.current = envKey;
  }, [envKey]);

  const monthKeyRef = useRef(monthKey);
  useEffect(() => {
    monthKeyRef.current = monthKey;
  }, [monthKey]);

  /** Opens another list, dropping this one's data so it never shows under the other name. */
  const applyEnvSwitch = useCallback((next: EnvKey) => {
    // Nothing would load it again if it is already open.
    if (next === envKeyRef.current) {
      setShowSettingsModal(false);
      return;
    }
    // Shows what this device last saw of it until the latest arrives.
    const saved = loadSavedEntries<Entry>(next, monthKeyRef.current);
    setEnvKey(next);
    setEditingId(null);
    setDuplicateWarning(null);
    setEntries(saved?.entries ?? []);
    setLoadedFor(saved ? `${next}:${monthKeyRef.current}` : '');
    lastEntriesSigRef.current = getEntriesSignature(saved?.entries ?? []);
    setAllEntries([]);
    setTrashedEntries([]);
    setTrends(null);
    setTrendsFailed(false);
    setMonthlyBudget(saved?.budget ?? 0);
    setOwnCategories(saved?.categories ?? null);
    setQuickCategory(undefined);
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
          rememberPerson(json.must_change ? null : json.me.name);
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
        setSavedLook(null);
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

  const myPart = useMyPart(
    access === 'ready' && me !== null && me.role !== 'separate',
    homeRefresh,
    getMaldivesDateKey(),
    apiFetch
  );
  const askForPart = myPart.ask;
  const inbox = useInbox(access === 'ready' && me ? me.id : null, homeRefresh, apiFetch);
  /** Where the bell ends while the inbox is open, or null. */
  const [inboxTop, setInboxTop] = useState<number | null>(null);

  // Each person's own, and another list's while that is open.
  const push = useShortcutPush(me?.id ?? envKey, access === 'ready', apiFetch);
  const openId = tab === 'short' && shortOpen ? shortOpen : envKey;
  const listPush = useShortcutPush(
    openId,
    access === 'ready' && me !== null && openId !== me.id,
    apiFetch
  );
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
      setSavedNoBudgets(localStorage.getItem(NO_BUDGETS_KEY));
      const look = localStorage.getItem(THEME_KEY);
      setSavedLook([...COLORS, ...APP_THEMES].find((option) => option === look) ?? null);
      const savedEnv = localStorage.getItem('homekart_env_key');
      if (savedEnv && LIST_ID.test(savedEnv)) {
        startEnv = savedEnv;
        setEnvKey(savedEnv);
      }
      // Opened from a notification or the To Buy icon.
      const link = readAppLink(
        window.location.pathname === '/buy' ? '?tab=shop' : window.location.search
      );
      if (link?.tab === 'part') {
        if (link.month) askForPart(link.month);
      } else if (link) {
        // A link to the home budget leaves any separate budget that was open.
        const isSeparate = (id: string) =>
          Array.isArray(savedLists) &&
          savedLists.some((list: OpenList) => list.id === id && list.budget_of);
        const own: OpenList | undefined =
          link.tab === 'home' && isSeparate(startEnv)
            ? savedLists.find((list: OpenList) => list.own && !list.budget_of)
            : undefined;
        const target = link.env ?? own?.id;
        if (target) {
          startEnv = target;
          setEnvKey(target);
        }
        if (link.shop) selectShoppingList(startEnv, link.shop);
        setTab(link.tab);
        // A link to a report is for that list.
        if (link.tab === 'export') setReportsHome(false);
        if (link.trip) setShortOpen(link.trip);
        // Bills are part of the budget view for those who see that.
        if (link.view) setHomeView(link.view);
        if (link.month) setMonthKey(link.month);
      }
      const startMonth = (link?.tab !== 'part' && link?.month) || getMaldivesMonthKey();
      const saved = loadSavedEntries<Entry>(startEnv, startMonth);
      if (saved) {
        setEntries(saved.entries);
        setMonthlyBudget(saved.budget);
        setLoadedFor(`${startEnv}:${startMonth}`);
        setShowingSaved(true);
      }
      // The To Buy icon keeps its address, so a reload stays on To Buy.
      if (link?.env || link?.trip || link?.tab === 'home' || link?.tab === 'part') {
        window.history.replaceState(null, '', '/');
      }
      setAutoHideBinIcon(localStorage.getItem('homekart_autohide_bin') !== 'false');
      const kept = JSON.parse(localStorage.getItem('homekart_kept_in_month') ?? '[]');
      if (Array.isArray(kept)) setKeptInMonth(kept);
      const savedTheme = localStorage.getItem('homekart_export_theme') as ReportThemeKey | null;
      if (savedTheme && REPORT_THEMES[savedTheme]) {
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
    if (access === 'passcode' || access === 'signin') {
      forgetAllEntries();
      forgetTrips();
    }
  }, [access]);

  // A list that is no longer shared shouldn't stay on this device.
  useEffect(() => {
    if (access === 'ready' && me) forgetAllEntries(lists.map((list) => list.id));
  }, [access, me, lists]);

  useEffect(() => {
    const isLoaded = loadedFor === `${envKey}:${monthKey}`;
    if (access !== 'ready' || !isLoaded || monthKey !== getMaldivesMonthKey()) return;
    saveEntries(envKey, {
      month: monthKey,
      entries,
      budget: monthlyBudget,
      ...(ownCategories ? { categories: ownCategories } : {}),
    });
  }, [access, loadedFor, envKey, monthKey, entries, monthlyBudget, ownCategories]);

  // Leave the offline screen by itself once the connection is back.
  useEffect(() => {
    if (access !== 'error') return;
    const retry = () => checkAccess(envKey);
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [access, envKey, checkAccess]);

  const handleSelectTheme = (themeKey: ReportThemeKey) => {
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
        setBudgetLoadedFor(`${envKey}:${monthKey}`);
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
    // Another list or month may be opened meanwhile.
    const isShown = () => shownRef.current === `${envKey}:${targetMonthKey}`;
    try {
      const res = await apiFetch(`/api/trends?month=${encodeURIComponent(targetMonthKey)}&env=${encodeURIComponent(envKey)}`);
      const json = await res.json();
      if (!isShown()) return;
      if (res.ok && Array.isArray(json.months)) setTrends(json);
      setTrendsFailed(!res.ok);
    } catch {
      if (isShown()) setTrendsFailed(true);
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
      setErrorBanner('Could not load the Recycle Bin. Check your connection.');
    } finally {
      setLoadingTrash(false);
    }
  }, [envKey]);

  const showsListSettings = settingsFor === envKey;
  useEffect(() => {
    if (showsListSettings) fetchTrash();
  }, [showsListSettings, fetchTrash]);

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
        setErrorBanner('Could not restore this.');
        return;
      }
      setErrorBanner(null);
      setTrashedEntries((prev) => prev.filter((item) => item.id !== id));
      await fetchEntries();
      fetchTrends(monthKey);
    } catch {
      setErrorBanner('Could not bring this back. Check your connection.');
    }
  };

  const handlePermanentDelete = async (id: string) => {
    try {
      const res = await apiFetch(
        `/api/entries?id=${encodeURIComponent(id)}&permanent=true`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        setErrorBanner('Could not delete this for good.');
        return;
      }
      setErrorBanner(null);
      setConfirmDeleteId(null);
      setTrashedEntries((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setErrorBanner('Could not delete this. Check your connection.');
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
      setErrorBanner('Could not empty the Recycle Bin. Check your connection.');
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

  /** Asks again if the connection drops the answer, as when a phone changes networks. */
  const requestEntries = useCallback(
    async (isWanted: () => boolean): Promise<Response> => {
      for (let attempt = 1; ; attempt += 1) {
        try {
          return await apiFetch(
            `/api/entries?month=${encodeURIComponent(monthKey)}&env=${encodeURIComponent(envKey)}`,
            { signal: AbortSignal.timeout(LOAD_TIMEOUT_MS) }
          );
        } catch (err) {
          if (attempt === LOAD_ATTEMPTS || !navigator.onLine || !isWanted()) throw err;
          await new Promise((resolve) => setTimeout(resolve, LOAD_RETRY_MS));
        }
      }
    },
    [apiFetch, monthKey, envKey]
  );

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
        res = await requestEntries(isLatest);
        json = await res.json();
        if (!isLatest()) return;
      } while (changes !== entryChangesRef.current);
      if (!res.ok) {
        setErrorBanner(json.error || 'Could not load spending.');
      }
      if (res.ok && Array.isArray(json.entries)) {
        setErrorBanner(null);
        const normalized = json.entries.map((row: Entry) => ({
          ...row,
          amount: Number(row.amount),
        }));
        lastEntriesSigRef.current = getEntriesSignature(normalized);
        setEntries(normalized);
        showCategories(json.categories ?? null);
        setLoadedFor(`${envKey}:${monthKey}`);
      }
    } catch (e) {
      if (!isLatest()) return;
      console.error('Failed to fetch entries', e);
      setErrorBanner('Could not load spending. Check your connection.');
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [monthKey, envKey, requestEntries, showCategories]);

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
        showCategories(json.categories ?? null);
        const normalized = json.entries.map((row: Entry) => ({
          ...row,
          amount: Number(row.amount),
        }));
        const nextSig = getEntriesSignature(normalized);
        if (loadedFor !== `${envKey}:${monthKey}`) {
          // The first load failed or is stuck, so this takes its place.
          entryLoadsRef.current += 1;
          lastEntriesSigRef.current = nextSig;
          setEntries(normalized);
          setLoadedFor(`${envKey}:${monthKey}`);
          setLoading(false);
          setErrorBanner(null);
          fetchTrends(monthKey);
        } else if (nextSig !== lastEntriesSigRef.current) {
          lastEntriesSigRef.current = nextSig;
          setEntries(normalized);
          fetchTrends(monthKey);
        }
      }
      fetchBudget(true);
    } catch {
      // Ignore silent background errors
    }
  }, [access, monthKey, envKey, loadedFor, editingId, isReordering, fetchBudget, fetchTrends, showCategories]);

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

  const totalAmount = round(entries.reduce((sum, item) => sum + item.amount, 0));

  const prevMonthKey = useMemo(() => shiftMonthKey(monthKey, -1), [monthKey]);
  const prevMonth = trends?.months.find(({ month }) => month === prevMonthKey);
  const monthDiff = round(totalAmount - (prevMonth?.spent ?? 0));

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
          (entry.type && categoryOf(categories, entry.type).name.toLowerCase().includes(q)) ||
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
  }, [entries, allEntries, searchAllMonths, searchQuery, categories]);

  /** Newest day first, with undated entries last. A search is one plain list. */
  const entryGroups = useMemo(() => {
    const total = (list: Entry[]) =>
      round(list.reduce((sum, entry) => sum + entry.amount, 0));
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

  /** Icons show once a category is switched on, or something shown has one. */
  const showsCategories =
    categories.some(({ on }) => on) || filteredEntries.some(({ type }) => type);

  const lastBoughtMatch = useMemo(() => {
    if (!searchQuery.trim() || filteredEntries.length === 0) return null;
    return filteredEntries[0];
  }, [searchQuery, filteredEntries]);

  const filteredTotal = useMemo(
    () => round(filteredEntries.reduce((sum, item) => sum + item.amount, 0)),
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
    setQuickInput(withStaple(quickInput, staple));
    quickInputRef.current?.focus();
  };

  const quickPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    const { cleaned, entryDate } = resolveQuickDate(quickInput, monthKey);
    const parsed = parseSmartLine(cleaned);
    if (!parsed) return null;
    return {
      items: capitalizeItems(parsed.items),
      amount: parsed.amount,
      dateLabel: entryDate ? formatEntryDate(entryDate) : null,
    };
  }, [quickInput, monthKey]);

  // iPhones only open the keyboard if the field is focused during the tap itself,
  // so the sheet has to be on screen before this handler returns.
  const inApp = access === 'ready' || (access === 'checking' && showingSaved);
  const currentList = lists.find((list) => list.id === envKey) ?? lists[0];
  const canAdd = currentList.my_role !== 'viewer';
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
      setQuickCategory(entry.type);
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
        return 'Could not add this. Check your connection and try again.';
      }
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.entry) return json.error || 'Could not add this.';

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
    setHomeRefresh((count) => count + 1);
    return null;
  };

  const handleQuickAdd = async (e: React.FormEvent, category: string | null) => {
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
      setDuplicateWarning(`Possible duplicate in ${formatMonthLabel(monthKey)}: "${dup.items}" (${figure(dup.amount)})`);
    } else {
      setDuplicateWarning(null);
    }

    const newEntry: PendingEntry = {
      id: crypto.randomUUID(),
      env_key: envKey,
      month_key: entryMonth,
      items: capitalizeItems(parsed.items),
      amount: parsed.amount,
      entry_date: entryDate,
      ...(category ? { type: category } : {}),
    };

    savingRef.current = true;
    setSavingEntry(true);
    const message = await saveNewEntry(newEntry);
    savingRef.current = false;
    setSavingEntry(false);
    setFormError(message);
    if (!message) {
      setQuickInput('');
      setQuickCategory(undefined);
      setShowQuickAdd(false);
      showAdded(newEntry.id);
      if (tab === 'home') showAddNote(`Added ${newEntry.items} ${figure(newEntry.amount)}`);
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
          ? `${dupCount} pasted ${dupCount === 1 ? 'line matches' : 'lines match'} something already in this month.`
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
    setEditCategory(entry.type ?? null);
  };

  const saveEdit = async (id: string) => {
    const num = parseFloat(editAmount);
    if (!editItems.trim() || isNaN(num)) return;
    const original = [...entries, ...allEntries].find((entry) => entry.id === id);
    if (!original) return;
    const typed = editItems.trim();
    const items = typed === original.items ? typed : capitalizeItems(typed);
    // A new date in another month moves the entry there.
    const isRedated = editDate && editDate !== original.entry_date;
    const entryMonth = isRedated ? editDate.slice(0, 7) : original.month_key;

    try {
      const res = await apiFetch('/api/entries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          items,
          amount: num,
          entry_date: editDate || null,
          ...(isRedated ? { month_key: entryMonth } : {}),
          ...typeChange(original.type, editCategory),
        }),
      });
      if (res.ok) {
        const applyEdit = (list: Entry[]) =>
          list.map((item) =>
            item.id === id
              ? {
                  ...item,
                  items,
                  amount: num,
                  entry_date: editDate || null,
                  month_key: entryMonth,
                  type: editCategory ?? undefined,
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
      setErrorBanner('Could not move everything. Check your connection and try again.');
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

  /** Puts one day's items in this order. */
  const arrangeEntries = async (ids: string[]) => {
    if (isReordering) return;
    setIsReordering(true);
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    const next = [...ids];
    // The others keep their places.
    const arranged = entries.map((entry) =>
      ids.includes(entry.id) ? (byId.get(next.shift() ?? '') ?? entry) : entry
    );
    lastEntriesSigRef.current = getEntriesSignature(arranged);
    changeEntries(arranged);
    try {
      const res = await apiFetch('/api/entries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env_key: envKey, order: ids }),
      });
      if (!res.ok) throw new Error('Reorder rejected');
    } catch (err) {
      console.error('Reorder failed', err);
      await fetchEntries();
      setErrorBanner('Could not save the new order. Please check it.');
    } finally {
      setIsReordering(false);
    }
  };
  /** Moves an item one place up or down in its day. */
  const stepEntry = (group: Entry[], from: number, step: number) => {
    const ids = group.map(({ id }) => id);
    ids.splice(from + step, 0, ...ids.splice(from, 1));
    arrangeEntries(ids);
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
      setErrorBanner('Could not delete this, so it was put back.');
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
      setErrorBanner('Could not undo. It is still in the Recycle Bin.');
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

  const budgetPercent =
    monthlyBudget > 0
      ? Math.min(100, Math.round((totalAmount / monthlyBudget) * 100))
      : 0;
  const budgetRemaining = round(monthlyBudget - totalAmount);

  const pacing = budgetPacing(monthKey, monthlyBudget, budgetRemaining);

  const trips = useTrips(
    access === 'ready' ? me : null,
    homeRefresh,
    apiFetch
  );
  const ownColor = me?.color ?? lists.find((list) => list.own)?.color;
  const shortTerm = (me && trips.data?.trips) || [];
  const budgets = budgetsOf(lists, shortTerm);
  const looks = me ? budgetLooks(me, budgets) : {};
  /** A separate budget is open. Nothing about the home budget belongs with it. */
  const inSeparate = me !== null && currentList.budget_of !== undefined;
  const seesHome = me !== null && canSeeHome(me.role) && !inSeparate;
  const trendsHome = seesHome && (trendsPick ?? trends?.home_started !== false);
  const seesBills =
    me !== null && (inSeparate ? (currentList.bills ?? 'none') : me.bills) !== 'none';
  const seesList = inSeparate
    ? currentList.everyones === true && currentList.is_shared === true
    : me?.home_list === true;
  const homeViews: HomeView[] = [
    ...(seesHome || inSeparate ? (['budget'] as const) : seesBills ? (['bills'] as const) : []),
    ...(seesList ? (['list'] as const) : []),
  ];
  const shownView = homeViews.find((view) => view === homeView) ?? homeViews[0];
  /** The short-term budget on screen, which the whole app takes the colours of. */
  const shownTrip = tab === 'short' ? shortTerm.find(({ id }) => id === shortOpen) : undefined;
  // It closes by itself if it was removed or is no longer theirs to see.
  const tripGone = tab === 'short' && !shownTrip && trips.hasLoaded;
  useEffect(() => {
    if (tripGone) setTab('log');
  }, [tripGone]);
  /** How the open list looks. Until the sign-in is checked, as it did last time. */
  const listLook: Look = me
    ? (looks[envKey] ?? mainLook(me))
    : (savedLook ?? ownColor ?? currentList.color);
  const ui = {
    name: entriesName(currentList),
    ...THEMES[shownTrip ? looks[shownTrip.id] : listLook],
    // Someone else's spending keeps their colour, whatever the app's theme.
    pill: THEMES[
      shownTrip
        ? looks[shownTrip.id]
        : envKey === (me?.id ?? lists[0]?.id)
          ? listLook
          : (looks[envKey] ?? currentList.color)
    ].pill,
  };
  /** What the header says is open. */
  const openName = shownTrip?.name ?? titleOf(currentList);
  const isOpen = access === 'ready' || access === 'checking' || access === 'error';
  const tint = practicing ? 'practice' : shownTrip ? looks[shownTrip.id] : listLook;
  useLayoutEffect(() => {
    // For everything, pop-ups too. The shades are in globals.css.
    if (isOpen && tint) document.documentElement.dataset.tint = tint;
    else delete document.documentElement.dataset.tint;
  }, [isOpen, tint]);
  useEffect(() => {
    if (access !== 'ready' || !me) return;
    try {
      localStorage.setItem(THEME_KEY, listLook);
    } catch {
      // Ignore storage errors
    }
  }, [access, me, listLook]);
  /** What else has the same colours, so whoever chooses them can tell. */
  const twinOf = (id: string | null) => {
    if (!me) return undefined;
    const look = id === null ? mainLook(me) : looks[id];
    if (id !== null && mainLook(me) === look) return 'The app';
    // Ended ones keep their look, but are seldom opened.
    return budgets.find(
      (other) =>
        other.id !== id &&
        looks[other.id] === look &&
        !shortTerm.some((trip) => trip.id === other.id && trip.end)
    )?.name;
  };
  const selectAppTheme = (budget: string | null, theme: AppTheme | null) => {
    setMe((current) => {
      if (!current) return current;
      if (budget === null) return { ...current, theme };
      const { [budget]: _, ...others } = current.themes;
      return { ...current, themes: theme ? { ...others, [budget]: theme } : others };
    });
  };
  /** Deleted from what is open. */
  const binned = shownTrip
    ? shownTrip.bin.map(({ id, kind, row }) => ({
        id,
        month_key: row.date.slice(0, 7),
        items: kind === 'item' ? row.items : describeMoney(row, trips.data?.people ?? []),
        amount: row.amount,
      }))
    : trashedEntries;
  const showBin =
    (shownTrip ?? currentList).my_role !== 'viewer' && (!autoHideBinIcon || binned.length > 0);
  // Narrower where four would leave no room for the name.
  const isTight = showBin && me !== null;
  const headerButton = `${isTight ? 'w-7 min-[360px]:w-9 pc:w-7' : 'w-9'} h-9 flex items-center justify-center rounded-lg hover:text-white active:scale-95 transition`;
  const changeTripBin = async (body: Record<string, unknown>) => {
    const problem = await trips.send({ id: shownTrip?.id, ...body });
    setErrorBanner(problem);
    if (problem) return;
    setConfirmDeleteId(null);
    setConfirmEmptyTrash(false);
  };
  const openTrash = () => {
    setErrorBanner(null);
    if (shownTrip) trips.load();
    else fetchTrash();
    setTrashFilterMonth('ALL');
    setConfirmDeleteId(null);
    setConfirmEmptyTrash(false);
    setShowTrashModal(true);
  };
  const openAppSettings = (row: string | null = null) => {
    // Clear these before the window shows, so nothing typed is lost.
    setPinInput('');
    setRemovePin(false);
    setSettingsError(null);
    setPinnedStaplesInput(pinnedStaples.join(', '));
    setBudgetInput(monthlyBudget > 0 ? String(monthlyBudget) : '');
    fetchTrash();
    setSettingsStart(row);
    setShowSettingsModal(true);
  };
  const openBudgetSettings = () => {
    setSettingsFor(shownTrip?.id ?? envKey);
  };
  const saveStaples = async (staples: string[]): Promise<string | null> => {
    try {
      const res = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env_key: envKey, pinned_staples: staples }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        return json?.error || 'Could not save the pinned items.';
      }
      setPinnedStaples(staples);
      return null;
    } catch {
      return 'Could not save the pinned items. Check your connection.';
    }
  };
  const changeCategories = async (change: Record<string, unknown>): Promise<string | null> => {
    try {
      const res = await apiFetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env_key: envKey, ...change }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(json?.categories)) {
        return json?.error || 'Could not save. Try again.';
      }
      // A load that began before this would bring back the old ones.
      entryChangesRef.current += 1;
      showCategories(json.categories);
      return null;
    } catch {
      return 'Could not save. Check your connection.';
    }
  };
  const saveMonthlyBudget = async (amount: number): Promise<string | null> => {
    try {
      const res = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env_key: envKey, monthly_budget: amount }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        return json?.error || 'Could not save the budget.';
      }
      lastBudgetRef.current = amount;
      setMonthlyBudget(amount);
      return null;
    } catch {
      return 'Could not save the budget. Check your connection.';
    }
  };
  const nextList = lists[(lists.indexOf(currentList) + 1) % lists.length];
  // Someone allowed only the bills gets a tab with just those.
  const onlyBills = seesBills && !seesHome && !seesList;
  const showHomeTab = homeViews.length > 0 || inSeparate;
  // Home closes by itself if the role changes while it is open.
  const onHome = showHomeTab && tab === 'home';
  const homeTabName = showHomeTab ? (seesHome || inSeparate ? 'Budget' : onlyBills ? 'Bill Pay' : 'Everyone') : null;
  /** Until the sign-in is checked, the tab this phone had last time keeps its place. */
  const homeTabShown = access === 'checking' && me === null ? savedHomeTab : homeTabName;
  /** The budget has its own place to add, beside the month. */
  const addsOnBudget = onHome && shownView === 'budget' && canAdd;
  const homeOpening = access === 'checking' && tab === 'home' && !showHomeTab;
  /** What everyone uses most comes first, then the budget. */
  const mainTabs: Array<{ id: Tab; label: string; Icon: LucideIcon }> = [
    { id: 'log', label: 'Spending', Icon: List },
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
  const listOpened =
    seesList && !inSeparate && me !== null && me.role !== 'admin' && access === 'ready';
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
  // The menu also leads to the settings of what is open.
  // It keeps its shape while the sign-in is checked, so nothing moves.
  const hasPicker = me !== null || (access === 'checking' && savedLook !== null);
  /** Only their own spending to open, so there is no budget to name or choose. */
  const noBudgets =
    me !== null
      ? me.role === 'separate' && lists.length === 1 && shortTerm.length === 0
      : hasPicker && savedNoBudgets !== null;
  /** Making their first one takes the place of the name. */
  const offersNew = noBudgets && (me ? me.can_create_budgets : savedNoBudgets === 'new');
  useEffect(() => {
    if (access !== 'ready') return;
    const saved = noBudgets ? (offersNew ? 'new' : '1') : null;
    setSavedNoBudgets(saved);
    try {
      if (saved) localStorage.setItem(NO_BUDGETS_KEY, saved);
      else localStorage.removeItem(NO_BUDGETS_KEY);
    } catch {
      // Ignore storage errors
    }
  }, [access, noBudgets, offersNew]);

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
      if (link.tab === 'part') {
        if (link.month) myPart.ask(link.month);
        return;
      }
      if (link.shop) {
        selectShoppingList(link.env ?? envKey, link.shop);
        setShopOpened((count) => count + 1);
      }
      if (link.trip) {
        const { trip } = link;
        // It may have been shared since these were last loaded.
        trips.load().then(() => {
          setShortOpen(trip);
          setTab('short');
        });
        return;
      }
      const { env } = link;
      if (link.tab === 'log' && env && me && !lists.some((list) => list.id === env)) {
        checkAccess(envKey, true).then(() => {
          setTab('log');
          applyEnvSwitch(env);
        });
        return;
      }
      setTab(link.tab);
      if (link.tab === 'export') setReportsHome(false);
      if (link.tab === 'home') {
        setHomeView(link.view ?? 'list');
        setMonthKey(link.month ?? getMaldivesMonthKey());
        setHomeRefresh((count) => count + 1);
      }
      if (link.month) setMonthKey(link.month);
      const target = link.env ?? (link.tab === 'home' && inSeparate ? me?.id : undefined);
      if (access === 'ready' && target) handleSwitchEnv(target);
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
      ui={{
        ...ui,
        ...SHOP_COLORS,
        owner: me?.id === envKey ? null : currentList.name,
      }}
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
      key={`${envKey}:${monthKey}`}
      budgetId={inSeparate ? envKey : undefined}
      monthKey={monthKey}
      refreshCount={homeRefresh}
      leftForBills={leftForBills}
      apiFetch={apiFetch}
      onChanged={() => {
        setHomeRefresh((count) => count + 1);
        // A paid bill is in the spending of a separate budget.
        if (inSeparate) silentRefresh();
      }}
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
        if (/^homekart_(entries|shop|push|open_lists|env_key|trips)/.test(key)) {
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

  const warning = duplicateWarning && (
            <div className="mb-2 flex items-center justify-between gap-2 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-300 text-xs px-3 py-2 rounded-lg">
              <span className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                <span className="truncate">{duplicateWarning}</span>
              </span>
              <button type="button" onClick={() => setDuplicateWarning(null)} className="text-amber-600 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
  );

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
      categories={categories}
      spending={access === 'ready' ? entries : null}
      category={quickCategory}
      onCategory={setQuickCategory}
    />
  );

  /** Short-term budgets seen before, to add to without a connection. */
  const offlineTrips =
    access === 'error'
      ? (trips.data?.trips ?? []).filter((trip) => !trip.end && trip.my_role !== 'viewer')
      : [];
  const offlineTrip = offlineTrips.find((trip) => trip.id === shortOpen);

  if (access === 'signin') return <SignInForm onDone={() => checkAccess(envKey)} />;
  if (access === 'choose_code' && me) {
    return <ChoosePinPage name={me.name} onDone={() => checkAccess(envKey)} />;
  }

  if (!inApp) {
    return (
      <div className="min-h-screen max-w-lg pc:max-w-none mx-auto flex flex-col items-center justify-center gap-3 bg-slate-900 text-slate-300 text-sm">
        <h1 className="text-lg font-extrabold tracking-wider text-emerald-400">HOMEKART</h1>
        {access === 'checking' && <p>Loading...</p>}
        {access === 'error' && (
          <>
            <p className="px-6 text-center">
              No connection. You can still add to {ui.name}, and it will be sent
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
                Add Spending
              </button>
            </div>
            <PendingEntries entries={visiblePending} onDiscard={discardPending} />
            {offlineTrips.length > 0 && !offlineTrip && (
              <div className="flex w-full max-w-sm flex-col gap-2 px-6">
                <p className="text-center text-xs">Or add to a short-term budget:</p>
                {offlineTrips.map((trip) => (
                  <button
                    key={trip.id}
                    type="button"
                    onClick={() => setShortOpen(trip.id)}
                    className="px-4 py-2 rounded-xl border border-slate-600 font-semibold"
                  >
                    {trip.name}
                  </button>
                ))}
              </div>
            )}
            {offlineTrip && trips.data && trips.myId && (
              <div className="w-full max-w-sm bg-ui-50 rounded-2xl pb-3 pc:max-w-4xl">
                <ShortTerm
                  key={offlineTrip.id}
                  trip={offlineTrip}
                  people={trips.data.people}
                  trips={trips}
                  myId={trips.myId}
                  isOffline
                  today={getMaldivesDateKey()}
                  themeKey={exportTheme}
                  onSelectTheme={handleSelectTheme}
                  ui={ui}
                  formatMonth={formatMonthLabel}
                  formatDay={formatDayHeading}
                />
                <button
                  type="button"
                  onClick={() => setShortOpen(null)}
                  className="mt-3 w-full py-2 text-xs font-semibold text-ui-600"
                >
                  Close {offlineTrip.name}
                </button>
              </div>
            )}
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
        myId={me.id}
        themeKey={exportTheme}
        formatMonth={formatMonthLabel}
        formatDate={formatEntryDate}
        formatDay={formatDayHeading}
        apiFetch={apiFetch}
        onClose={() => setPracticing(false)}
      />
    );
  }

  return (
    <div className="min-h-screen max-w-lg mx-auto flex flex-col bg-ui-50 pb-24 shadow-xl pc:max-w-none pc:grid pc:grid-cols-[20rem_minmax(0,1fr)] pc:items-start pc:pb-0 pc:shadow-none">
      {/* Across the top on a phone, down the side on a PC. */}
      <header
        className={`sticky top-0 z-20 ${ui.headerBg} text-white px-4 pt-3.5 pb-3 shadow-md transition-colors duration-200 pc:h-screen pc:overflow-y-auto pc:pt-5 pc:pb-20`}
      >
        <div ref={topRowRef} className="flex items-center justify-between gap-2">
          <div
            className={`flex min-w-0 items-center ${
              isTight ? 'gap-1.5 min-[360px]:gap-2.5' : 'gap-2.5'
            }`}
          >
            <h1 className={`shrink-0 text-[15px] font-extrabold tracking-wider ${ui.brand}`}>HOMEKART</h1>
            {offersNew ? (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={(e) => setListsTop(e.currentTarget.getBoundingClientRect().bottom)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed px-2.5 py-1.5 text-xs font-bold leading-none transition ${ui.pill}`}
              >
                <Plus className="h-3 w-3 shrink-0" />
                New Budget
              </button>
            ) : noBudgets ? null : lists.length > 1 || hasPicker ? (
              <button
                type="button"
                aria-haspopup={hasPicker ? 'dialog' : undefined}
                onClick={(e) =>
                  hasPicker
                    ? setListsTop(e.currentTarget.getBoundingClientRect().bottom)
                    : handleSwitchEnv(nextList.id)
                }
                className={`inline-flex min-w-0 items-center gap-1 px-2.5 py-1.5 rounded-full text-xs leading-none font-bold border transition ${ui.pill}`}
                title={`Switch Budget (${lists.map(titleOf).join(' / ')})`}
              >
                <span className="max-w-[132px] truncate leading-tight">{openName}</span>
                {!me && envKey === 'mine' && isMineShared && <Users className="w-3 h-3" />}
                <ChevronsUpDown className="w-3 h-3 shrink-0 opacity-70" />
              </button>
            ) : (
              <span
                className={`max-w-[132px] truncate px-2.5 py-1.5 rounded-full text-xs leading-none font-bold border ${ui.pill}`}
              >
                {openName}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center -mr-2 text-slate-300">
            <button
              type="button"
              onClick={() => {
                fetchEntries();
                fetchBudget(false);
                fetchTrends(monthKey);
                setHomeRefresh((count) => count + 1);
              }}
              className={headerButton}
              title="Refresh Spending"
            >
              <RefreshCw className={`w-[18px] h-[18px] ${loading ? 'animate-spin' : ''}`} />
            </button>
            {showBin && (
              <button
                type="button"
                onClick={openTrash}
                className={`relative ${headerButton}`}
                title="Recycle Bin"
              >
                <Trash2 className="w-[18px] h-[18px]" />
                {binned.length > 0 && (
                  <span
                    className={`absolute top-0.5 right-0 min-w-[15px] h-[15px] px-0.5 rounded-full ${ui.bar} text-slate-950 text-[10px] font-bold flex items-center justify-center leading-none`}
                  >
                    {binned.length}
                  </span>
                )}
              </button>
            )}
            {hasPicker && (
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={inbox.newCount > 0 ? `Inbox, ${inbox.newCount} new` : 'Inbox'}
                onClick={(e) => {
                  setInboxTop(e.currentTarget.getBoundingClientRect().bottom);
                  inbox.open();
                }}
                className={`relative ${headerButton}`}
                title="Inbox"
              >
                <Bell className="w-[18px] h-[18px]" />
                {inbox.newCount > 0 && (
                  <span className="absolute top-0.5 right-0 min-w-[15px] h-[15px] px-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                    {inbox.newCount > 9 ? '9+' : inbox.newCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => openAppSettings()}
              className={headerButton}
              title="App Settings"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>

        {/* A short-term budget isn't kept by month. */}
        <div
          className={`items-center justify-between gap-2 mt-1 pc:mt-5 ${
            shownTrip ? 'hidden' : 'flex pc:block'
          }`}
        >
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
          {addsOnBudget && (
            <button
              type="button"
              onClick={openQuickAdd}
              className={`flex h-9 shrink-0 items-center gap-1 rounded-full pl-2.5 pr-3.5 text-sm font-bold transition active:scale-95 pc:mt-3 ${ui.btnPrimary}`}
            >
              <Plus className="h-4 w-4" strokeWidth={3} />
              Add
            </button>
          )}
          {/* Home has its own totals, for everyone. */}
          <div className={`text-right shrink-0 pc:mt-3 pc:text-left ${onHome || homeOpening ? 'hidden' : ''}`}>
            <span className="sr-only">Monthly Total</span>
            <span className="text-[28px] font-extrabold tracking-tight tabular-nums text-white block leading-none">
              {figure(totalAmount)}
            </span>
            {prevMonth && prevMonth.spent > 0 && (
              <span
                className={`text-[11px] font-semibold block mt-1 leading-none ${
                  monthDiff <= 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {monthDiff === 0
                  ? `Same as ${formatShortMonth(prevMonthKey)}`
                  : monthDiff < 0
                    ? `↓ ${figure(Math.abs(monthDiff))} vs ${formatShortMonth(prevMonthKey)}`
                    : `↑ ${figure(monthDiff)} vs ${formatShortMonth(prevMonthKey)}`}
              </span>
            )}
          </div>
        </div>

        {waitingMonth === monthKey && !shownTrip && !onHome && !homeOpening && (
          <p className="mt-2.5 pt-2 border-t border-slate-800 text-[11px] text-slate-300">
            {formatMonthLabel(monthKey).split(' ')[0]}&apos;s budget isn&apos;t set yet
          </p>
        )}
        {monthlyBudget > 0 && !shownTrip && !onHome && !homeOpening && (
          <div className="mt-2.5 pt-2 border-t border-slate-800">
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-400">
                Budget:{' '}
                <strong className="text-slate-200">
                  {figure(monthlyBudget)}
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
                  ? `${figure(budgetRemaining)} left`
                  : `${figure(Math.abs(budgetRemaining))} over`}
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

        {shownTrip ? (
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-700 pt-2 pc:mt-6 pc:flex-col pc:items-start">
            <button
              type="button"
              onClick={() => setTab('log')}
              className="-ml-1 flex min-w-0 items-center gap-0.5 py-1.5 text-sm font-semibold text-slate-200 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4 shrink-0" />
              <span className="truncate">Back to {titleOf(currentList)}</span>
            </button>
            <span className="shrink-0 text-xs text-slate-300">Short-Term Budget</span>
          </div>
        ) : (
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
              className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 py-2.5 text-sm max-[359px]:flex-auto max-[359px]:text-[13px] font-bold rounded-lg whitespace-nowrap transition pc:flex-none pc:justify-start pc:gap-3 pc:px-3 pc:font-semibold ${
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
        )}
      </header>

      <div className="flex flex-1 flex-col pc:w-full pc:max-w-6xl 2xl:pc:max-w-[96rem] pc:mx-auto pc:px-4 pc:pt-3 pc:pb-10">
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

      {(tab === 'log' || tab === 'shop' || addsOnBudget) && (
        <PendingEntries entries={visiblePending} onDiscard={discardPending} />
      )}

      {tab === 'log' && (
        <main
          className={`flex-1 px-3 pt-3 ${
            hasAddPanel ? 'pc:grid pc:grid-cols-[minmax(0,1fr)_20.5rem] pc:items-start pc:gap-3' : ''
          }`}
        >
          <div className="min-w-0">
          {homeListNotice && (
            <div className="mb-2 flex items-start gap-2 rounded-lg border border-ui-300 bg-ui-0 px-3 py-2 text-xs text-ui-700">
              <span className="flex-1">
                Everyone in the home budget can now see each other&apos;s new spending, under{' '}
                {homeTabName}. Older spending stays private.
              </span>
              <button
                type="button"
                onClick={dismissHomeListNotice}
                className="shrink-0 font-semibold text-accent-text"
              >
                OK
              </button>
            </div>
          )}
          {warning}

          {misplaced.length > 0 && !editingId && (
            <div className="mb-2 bg-amber-50 dark:bg-amber-400/10 border border-amber-200 dark:border-amber-400/30 text-amber-900 dark:text-amber-300 text-xs px-3 py-2 rounded-lg">
              <p>
                Dated in another month, but counted in {formatMonthLabel(monthKey)}:
              </p>
              <ul className="mt-1 font-semibold">
                {misplaced.map((entry) => (
                  <li key={entry.id} className="break-words">
                    {entry.items} {figure(entry.amount)} ({formatEntryDate(entry.entry_date)})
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

          {/* On a PC the whole list is one card. */}
          <div className="pc:rounded-xl pc:border pc:border-ui-200 pc:bg-ui-0 pc:p-4 pc:shadow-sm">
          {(entries.length > 0 || searchAllMonths) && (
            <div className="flex items-center gap-1.5 mb-2">
              <SearchBox value={searchQuery} onChange={setSearchQuery} ui={ui} />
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
                  <strong>{figure(lastBoughtMatch.amount)}</strong> on{' '}
                  <strong>{formatEntryDateFull(lastBoughtMatch.entry_date)}</strong> (
                  {lastBoughtMatch.month_key})
                </>
              )}
            </div>
          )}

          {searchQuery.trim() !== '' && (
            <FoundBar
              count={filteredEntries.length}
              total={filteredTotal}
              note={searchAllMonths ? ' (all months)' : ''}
            />
          )}

          {loadedFor !== `${envKey}:${monthKey}` ? (
            <div className="text-center py-12 text-xs text-ui-400">
              {loading ? 'Loading spending...' : 'Spending is not loaded yet. Trying again...'}
            </div>
          ) : entries.length === 0 ? (
            <div className="text-center py-14 px-4 bg-ui-0 rounded-xl border border-dashed border-ui-300">
              <p className="text-sm font-medium text-ui-600">
                Nothing spent in {formatMonthLabel(monthKey)}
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
              <section key={group.key} className="mb-3 pc:last:mb-0">
                {group.label && (
                  <h2 className="flex justify-between px-1.5 mb-1 text-xs font-bold text-ui-600">
                    <span>{group.label}</span>
                    <span className="tabular-nums">{figure(group.total)}</span>
                  </h2>
                )}
                <Rearrange
                  enabled={canAdd && !editingId}
                  canMove={!searchQuery.trim() && !isReordering && group.entries.length > 1}
                  onOrder={arrangeEntries}
                  onHold={(id) => {
                    const held = group.entries.find((entry) => entry.id === id);
                    if (held) repeatEntry(held);
                  }}
                  className="bg-ui-0 rounded-xl border border-ui-200 divide-y divide-ui-100 shadow-sm overflow-hidden pc:rounded-none pc:border-x-0 pc:border-b-0 pc:border-ui-100 pc:shadow-none"
                >
                  {group.entries.map((entry, idx) => {
                    const realIndex = entries.findIndex((e) => e.id === entry.id);
                    const isSearching = searchQuery.trim() !== '';
                    // Outside a search, the heading above gives the date.
                    const formattedShortDate = isSearching ? formatEntryDate(entry.entry_date) : null;

                    return (
                        <li
                          key={entry.id}
                          id={`entry-${entry.id}`}
                          data-row={entry.id}
                          className={`relative overflow-hidden ${dragClass}`}
                        >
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
                              // Picked up to put it in another place.
                              if (e.currentTarget.closest('[data-dragging]')) touchStartRef.current = null;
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
                              touchStartRef.current = null;
                              setSwipingId(null);
                              setSwipeOffset(0);
                            }}
                            onTouchEnd={(e) => {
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
                            className={`relative z-10 pl-3 pr-2.5 flex ${showsCategories ? 'items-center' : 'items-start'} gap-2 ${
                              editingId === entry.id
                                ? `${ui.activeBgSoft} py-2.5`
                                : 'bg-ui-0 py-1.5'
                            } ${addedIds.includes(entry.id) ? `heartbeat ${ui.beat}` : ''}`}
                          >
                          {editingId === entry.id ? (
                            <EditForm
                              name={entry.items}
                              items={editItems}
                              onItems={setEditItems}
                              amount={editAmount}
                              onAmount={setEditAmount}
                              date={editDate}
                              onDate={setEditDate}
                              ui={ui}
                              fields={
                                choicesFor(categories, editCategory).length > 0 ||
                                editCategory ? (
                                  <CategorySelect
                                    optional
                                    categories={categories}
                                    value={editCategory}
                                    focusBorder={ui.focusBorder}
                                    onChange={setEditCategory}
                                  />
                                ) : undefined
                              }
                              busy={isReordering}
                              onSave={() => saveEdit(entry.id)}
                              onAgain={() => repeatEntry(entry)}
                              onClose={() => setEditingId(null)}
                              order={
                                !isSearching && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => stepEntry(group.entries, idx, -1)}
                                      disabled={idx === 0 || isReordering}
                                      className="p-1.5 bg-ui-0 border border-ui-300 disabled:opacity-30 text-ui-600 rounded-md active:scale-95"
                                      title="Move Up"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => stepEntry(group.entries, idx, 1)}
                                      disabled={idx === group.entries.length - 1 || isReordering}
                                      className="p-1.5 bg-ui-0 border border-ui-300 disabled:opacity-30 text-ui-600 rounded-md active:scale-95"
                                      title="Move Down"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )
                              }
                            />
                          ) : (
                            <>
                              {showsCategories && (
                                <span onClick={() => startEdit(entry)} className="cursor-pointer">
                                  <CategoryIcon
                                    named
                                    category={entry.type ? categoryOf(categories, entry.type) : null}
                                  />
                                </span>
                              )}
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
                                {figure(entry.amount)}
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
                                className={rowBinClass}
                                aria-label="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          </div>
                        </li>
                    );
                  })}
                </Rearrange>
              </section>
            ))
          )}
          </div>
          </div>
          {hasAddPanel && (
            <aside className="space-y-3">
              {quickAddSheet(openPaste, true)}
              {trends?.env_key === envKey && trends.month === monthKey && (
                <ByThisDay data={trends} formatMonth={formatMonthLabel} />
              )}
              <ToBuyCard
                key={envKey}
                envKey={envKey}
                refreshCount={homeRefresh}
                apiFetch={apiFetch}
                onOpen={() => setTab('shop')}
              />
            </aside>
          )}
        </main>
      )}

      {homeOpening && (
        <main className="flex-1 px-3 pt-3">
          <p className="py-8 text-center text-sm text-ui-500">Loading...</p>
        </main>
      )}
      {addsOnBudget && warning && <div className="mx-3 mt-3 -mb-2">{warning}</div>}
      {onHome && homeViews.length > 1 && (
        <div
          role="group"
          aria-label={inSeparate ? 'Budget view' : 'Home view'}
          className="mx-3 mt-3 grid grid-cols-2 gap-1 rounded-xl bg-ui-200 p-1 pc:w-80"
        >
          {homeViews.map((view) => (
            <button
              key={view}
              type="button"
              aria-pressed={view === shownView}
              onClick={() => setHomeView(view)}
              className={`rounded-lg py-1.5 text-xs font-semibold whitespace-nowrap ${
                view === shownView ? 'bg-ui-0 text-ui-900 shadow-sm' : 'text-ui-600'
              }`}
            >
              {HOME_VIEW_NAMES[view]}
            </button>
          ))}
        </div>
      )}
      {onHome && inSeparate && shownView === 'budget' && (
        <main className="flex-1 space-y-3 px-3 pt-3 pc:w-full pc:max-w-3xl">
          <SeparateBudget
            key={envKey}
            name={currentList.name}
            owner={currentList.own ? null : (currentList.budget_of ?? null)}
            monthLabel={formatMonthLabel(monthKey)}
            budget={monthlyBudget}
            spent={totalAmount}
            pacing={pacing}
            loading={
              loadedFor !== `${envKey}:${monthKey}` || budgetLoadedFor !== `${envKey}:${monthKey}`
            }
            canEdit={currentList.my_role === 'manager'}
            ui={ui}
            onSave={saveMonthlyBudget}
          />
          {seesBills && renderBills(null)}
        </main>
      )}
      {onHome && shownView === 'list' && (
        <main className="flex-1 px-3 pt-3 pc:w-full pc:max-w-3xl">
          <HomeList
            key={envKey}
            budgetId={inSeparate ? envKey : undefined}
            monthKey={monthKey}
            refreshCount={homeRefresh}
            apiFetch={apiFetch}
          />
        </main>
      )}
      {tab === 'short' && !shownTrip && (
        <main className="flex-1 p-6 text-center text-sm text-ui-500">Loading...</main>
      )}
      {shownTrip && me && trips.data && (
        <ShortTerm
          key={shownTrip.id}
          trip={shownTrip}
          people={trips.data.people}
          trips={trips}
          myId={me.id}
          today={getMaldivesDateKey()}
          themeKey={exportTheme}
          onSelectTheme={handleSelectTheme}
          ui={ui}
          formatMonth={formatMonthLabel}
          formatDay={formatDayHeading}
          onOpenSettings={openBudgetSettings}
        />
      )}
      {onHome && shownView === 'bills' && (
        <main className="flex-1 px-3 pt-3 pc:w-full pc:max-w-3xl">{renderBills(null)}</main>
      )}
      {onHome && shownView === 'budget' && !inSeparate && (
        <HomeDashboard
          monthKey={monthKey}
          monthLabel={formatMonthLabel(monthKey)}
          lists={lists}
          homeName={me?.home_name}
          refreshCount={homeRefresh}
          canEdit={me?.can_record !== false}
          formatMonth={formatMonthLabel}
          onOpenMonth={setMonthKey}
          onChanged={() => fetchBudget(true)}
          apiFetch={apiFetch}
          onOpen={(id) => {
            handleSwitchEnv(id);
            setTab('log');
          }}
          renderBills={seesBills ? renderBills : undefined}
          onChoosePeople={
            me && canSeeHome(me.role) && me.can_record
              ? () => {
                  // The home budget's settings are with their own spending.
                  handleSwitchEnv(me.id);
                  setSettingsStart(null);
                  setSettingsFor(me.id);
                }
              : undefined
          }
        />
      )}

      {tab === 'shop' && shoppingList(canAdd)}

      {tab === 'trends' && (
        <main className="flex-1 px-3 pt-3 space-y-3">
          {seesHome && (
            <Choice
              label="Trends of"
              options={[
                ['home', me?.home_name ?? HOME_NAME],
                ['list', ui.name],
              ]}
              value={trendsHome ? 'home' : 'list'}
              onPick={(value) => setTrendsPick(value === 'home')}
            />
          )}
          {trendsHome ? (
            <HomeTrends
              month={monthKey}
              refreshCount={homeRefresh}
              wide={wide}
              apiFetch={apiFetch}
              formatMonth={formatMonthLabel}
              onOpenMonth={(month) => {
                setMonthKey(month);
                setHomeView('budget');
                setTab('home');
              }}
            />
          ) : (
            <ListTrends
              data={trends}
              failed={trendsFailed}
              spending={entries}
              categories={categories}
              own={me === null || me.id === envKey}
              barColor={ui.bar}
              wide={wide}
              formatMonth={formatMonthLabel}
              formatDate={formatEntryDate}
              onOpenMonth={(month) => {
                setMonthKey(month);
                setTab('log');
              }}
            />
          )}
        </main>
      )}

      {tab === 'export' && (
        <ReportTab
          home={reportsHome}
          homeName={me?.home_name}
          onPickHome={setReportsHome}
          seesHome={seesHome}
          seesBills={seesBills}
          listName={currentList.name}
          listLabel={ui.name}
          envKey={envKey}
          monthKey={monthKey}
          currentMonth={getMaldivesMonthKey()}
          entries={entries}
          categories={categories}
          budget={monthlyBudget}
          forGroceries={budgetManaged}
          refreshCount={homeRefresh}
          apiFetch={apiFetch}
          formatMonth={formatMonthLabel}
          formatDate={formatEntryDate}
          themeKey={exportTheme}
          onSelectTheme={handleSelectTheme}
          ui={ui}
          onError={setErrorBanner}
        />
      )}

      </div>

      {deletedBackup && (
        <UndoBar name={deletedBackup.entry.items} ui={ui} onUndo={handleUndoDelete} />
      )}

      {tab === 'log' && canAdd && !hasAddPanel && !editingId && <AddButton ui={ui} onClick={openQuickAdd} />}

      <PassingNote text={addNote} />
      {showQuickAdd && !hasAddPanel && quickAddSheet(openPaste)}

      {myPart.shown && (
        <MyPartCard
          key={myPart.shown.at}
          mine={myPart.shown}
          ui={ui}
          formatMonth={formatMonthLabel}
          onAnswer={async () => {
            const problem = await myPart.answer();
            if (!problem) setHomeRefresh((count) => count + 1);
            return problem;
          }}
          onClose={myPart.close}
        />
      )}

      {showSettingsModal && !me && (
        <SettingsModal
          ui={{ ...ui, name: currentList.name }}
          envKey={envKey}
          onOpenPeople={() => {
            setShowSettingsModal(false);
            setShowPeople(true);
          }}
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
            openTrash();
          }}
          exportTheme={exportTheme}
          exportThemes={REPORT_THEMES}
          onSelectTheme={handleSelectTheme}
          push={push}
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

      {showSettingsModal && me && (
        <AppSettings
          me={me}
          startOpen={settingsStart}
          part={myPart.latest && formatMonthLabel(myPart.latest.month).split(' ')[0]}
          imageTheme={exportTheme}
          onImageTheme={handleSelectTheme}
          push={push}
          themeTwin={twinOf(null)}
          hidesEmptyBin={autoHideBinIcon}
          onToggleBin={toggleAutoHideBin}
          onSelectTheme={selectAppTheme}
          apiFetch={apiFetch}
          onChangeCode={() => {
            setShowSettingsModal(false);
            setShowChangeCode(true);
          }}
          onSignOut={signOut}
          onOpenSpending={
            noBudgets
              ? () => {
                  setShowSettingsModal(false);
                  setSettingsFor(me.id);
                }
              : null
          }
          onOpenBudgets={() => {
            setShowSettingsModal(false);
            setListsTop(topRowRef.current?.getBoundingClientRect().bottom ?? 0);
          }}
          onOpenPart={() => {
            setShowSettingsModal(false);
            myPart.ask(myPart.latest?.month ?? null);
          }}
          onOpenPeople={() => {
            setShowSettingsModal(false);
            setShowPeople(true);
          }}
          onPractice={() => {
            setShowSettingsModal(false);
            setPracticing(true);
          }}
          onClose={closeSettings}
        />
      )}

      {/* Not before its own settings are in, as another list may have just been open. */}
      {showsListSettings && budgetLoadedFor.startsWith(`${envKey}:`) && me && !shownTrip && (
        <ListSettings
          key={envKey}
          me={me}
          list={currentList}
          look={looks[envKey] ?? listLook}
          twin={twinOf(envKey)}
          budget={budgetManaged ? null : monthlyBudget}
          staples={pinnedStaples}
          categories={categories}
          binCount={trashedEntries.length}
          push={envKey === me.id ? null : listPush}
          onSaveBudget={saveMonthlyBudget}
          onSaveStaples={saveStaples}
          onSaveCategory={(category) => changeCategories({ action: 'save_category', category })}
          onRemoveCategory={(id) => changeCategories({ action: 'remove_category', category_id: id })}
          onSelectTheme={selectAppTheme}
          homePush={envKey === me.id && me.home_list ? homePush : null}
          monthKey={monthKey}
          onOpenHomeBudget={() => {
            closeSettings();
            setHomeView('budget');
            setTab('home');
          }}
          onOpenBin={() => {
            closeSettings();
            openTrash();
          }}
          startOpen={settingsStart}
          onChanged={async () => {
            await checkAccess(envKey, true);
            setHomeRefresh((count) => count + 1);
          }}
          onRestored={() => {
            fetchEntries();
            fetchTrash();
            fetchTrends(monthKey);
          }}
          apiFetch={apiFetch}
          onClose={closeSettings}
        />
      )}

      {me && shownTrip && settingsFor === shownTrip.id && trips.data && (
        <TripSettings
          key={shownTrip.id}
          me={me}
          trip={shownTrip}
          people={trips.data.people}
          today={getMaldivesDateKey()}
          look={looks[shownTrip.id]}
          twin={twinOf(shownTrip.id)}
          onSend={trips.send}
          onSelectTheme={selectAppTheme}
          apiFetch={apiFetch}
          onOpenBin={() => {
            closeSettings();
            openTrash();
          }}
          onRemoved={closeSettings}
          push={listPush}
          onRestored={() => {
            trips.load();
            fetchEntries();
            fetchTrash();
          }}
          onClose={closeSettings}
        />
      )}

      {inboxTop !== null && me && (
        <Inbox
          top={inboxTop}
          data={inbox.data}
          failed={inbox.failed}
          today={getMaldivesDateKey()}
          onOpen={(item) => {
            setInboxTop(null);
            inbox.readOne(item);
            openLinkRef.current(item.url);
          }}
          onRead={inbox.readOne}
          onReadAll={inbox.readAll}
          onClose={closeInbox}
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
            // An admin may have turned something on for themselves, or changed a name or colour.
            if (me) {
              checkAccess(envKey, true);
              setHomeRefresh((count) => count + 1);
              trips.load();
            }
          }}
        />
      )}

      {listsTop !== null && me && (
        <ListPicker
          top={listsTop}
          me={me}
          lists={lists}
          trips={trips}
          looks={looks}
          envKey={envKey}
          apiFetch={apiFetch}
          openShort={shownTrip?.id ?? null}
          startNew={offersNew}
          today={getMaldivesDateKey()}
          onOpenSettings={(id) => {
            setListsTop(null);
            // Its settings open over it, so closing them leaves that budget open.
            if (shortTerm.some((trip) => trip.id === id)) {
              setShortOpen(id);
              setTab('short');
            } else {
              if (shownTrip) setTab('log');
              handleSwitchEnv(id);
            }
            setSettingsFor(id);
          }}
          onOpenShort={(id) => {
            setListsTop(null);
            setShortOpen(id);
            setTab('short');
          }}
          onOpen={(id) => {
            setListsTop(null);
            if (shownTrip) setTab('log');
            handleSwitchEnv(id);
          }}
          onChanged={async (openId) => {
            await checkAccess(envKey, true);
            if (openId) {
              setListsTop(null);
              if (shownTrip) setTab('log');
              applyEnvSwitch(openId);
            }
          }}
          onClose={() => setListsTop(null)}
        />
      )}

      {showChangeCode && me && (
        <div className="above-keyboard fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
          <ChooseCodeForm
            name={me.name}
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
          trashedEntries={binned}
          isTrip={shownTrip !== undefined}
          loadingTrash={!shownTrip && loadingTrash}
          trashFilterMonth={trashFilterMonth}
          setTrashFilterMonth={setTrashFilterMonth}
          confirmDeleteId={confirmDeleteId}
          setConfirmDeleteId={setConfirmDeleteId}
          confirmEmptyTrash={confirmEmptyTrash}
          setConfirmEmptyTrash={setConfirmEmptyTrash}
          formatMonthLabel={formatMonthLabel}
          onRestore={(id) =>
            shownTrip
              ? changeTripBin({ action: 'restore_deleted', deleted_id: id })
              : handleRestoreEntry(id)
          }
          onPermanentDelete={(id) =>
            shownTrip
              ? changeTripBin({ action: 'delete_forever', deleted_id: id })
              : handlePermanentDelete(id)
          }
          onEmptyTrash={() => (shownTrip ? changeTripBin({ action: 'empty_bin' }) : handleEmptyTrash())}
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
