import type { CategoryIconId } from '@/lib/categories';
import type { PartStates } from '@/lib/home-part';

/**
 * Which list. 'mine' is Adam's and 'spouse' Amee's. Anyone added later, and each
 * separate budget, gets a random id.
 */
export type EnvKey = string;

/** Devices sign up for notifications under this, like a list, to hear about the Home list. */
export const HOME_PUSH = 'home';

/** The To Buy list everyone in the home budget shares, and the owner it is stored under. */
export const HOME_TO_BUY = 'home';

export const ROLES = ['admin', 'manager', 'member', 'separate'] as const;
export type Role = (typeof ROLES)[number];

/** What someone may do in one budget. Look-only people change nothing in it. */
export const BUDGET_ROLES = ['manager', 'member', 'viewer'] as const;
export type BudgetRole = (typeof BUDGET_ROLES)[number];
export const isBudgetRole = (value: unknown): value is BudgetRole =>
  BUDGET_ROLES.includes(value as BudgetRole);

/** The people of a budget who are more or less than a member. Whoever made it always manages it. */
export interface BudgetRoles {
  managers?: EnvKey[];
  viewers?: EnvKey[];
}

/** What someone who is in a budget may do there. Admins manage every budget they are in. */
export function roleIn(
  budget: BudgetRoles & { owner: EnvKey },
  person: { id: EnvKey; admin: boolean }
): BudgetRole {
  const { id } = person;
  if (person.admin || budget.owner === id || budget.managers?.includes(id)) return 'manager';
  return budget.viewers?.includes(id) ? 'viewer' : 'member';
}

/** Gives someone a role, or with null, takes away the one they had. */
export function withRole(
  { managers = [], viewers = [] }: BudgetRoles,
  id: EnvKey,
  role: BudgetRole | null
): Required<BudgetRoles> {
  const others = (ids: EnvKey[]) => ids.filter((other) => other !== id);
  return {
    managers: [...others(managers), ...(role === 'manager' ? [id] : [])],
    viewers: [...others(viewers), ...(role === 'viewer' ? [id] : [])],
  };
}

/** What the admin lets someone do with bills. Each one includes those before it. */
export const BILLS_ACCESS = ['none', 'see', 'pay', 'manage'] as const;
export type BillsAccess = (typeof BILLS_ACCESS)[number];

export const COLORS = ['emerald', 'violet', 'pink', 'cyan', 'orange', 'blue'] as const;
export type PersonColor = (typeof COLORS)[number];

/** What people can choose for how the app looks to them. */
export const APP_THEMES = [
  'violet',
  'mint',
  'teal',
  'indigo',
  'coral',
  'royal',
  'slate',
  'terracotta',
] as const;
export type AppTheme = (typeof APP_THEMES)[number];

/** A list this person can open: their own, or one shared with them. */
export interface OpenList {
  id: EnvKey;
  name: string;
  /** What the app calls it, where that isn't its name, as with their own: Home. */
  title?: string;
  color: PersonColor;
  /** Set for a separate budget, with the name of who made it. */
  budget_of?: string;
  /** Whether the person signed in made it. */
  own?: boolean;
  /** What they may do in it. */
  my_role?: BudgetRole;
  /** For a separate budget: what they may do with its bills. */
  bills?: BillsAccess;
  /** For a separate budget: whether its managers left Bill Pay on. */
  bill_pay?: boolean;
  /** For a separate budget: whether its managers left Everyone's Spending on. */
  everyones?: boolean;
  /** For a separate budget: whether anyone else is in it. */
  is_shared?: boolean;
}

export interface Me extends OpenList {
  /** The look they chose for the app, or null for their own colour. */
  theme: AppTheme | null;
  /** The looks they chose for budgets of their own or shared with them, by id. */
  themes: Record<EnvKey, AppTheme>;
  role: Role;
  /** Whether they may add to their own spending, which is the home budget for those in it. */
  can_record: boolean;
  /** Beta: may make separate and short-term budgets. */
  can_create_budgets: boolean;
  /** False for a longer code from before 4-digit PINs. */
  has_pin: boolean;
  /** Whether the shared Home list is on and open to them. */
  home_list: boolean;
  /** What the home budget was named, or null while it is just Home. */
  home_name: string | null;
  bills: BillsAccess;
}

/** The Home dashboard shows everyone's totals, so only these roles see it. */
export function canSeeHome(role: Role): boolean {
  return role === 'admin' || role === 'manager';
}

/** What someone contributes to the home budget in a month. */
export interface HomeShare {
  id: string;
  /** Who pays, which can be a family rather than a person who signs in. */
  name: string;
  amount: number;
  /** Sent on, less what they keep for groceries. */
  paid: boolean;
  /**
   * Sent on top, only that month, to make up what the month before was short.
   * Below 0 when money left from it was forwarded, so they send less.
   */
  extra?: number;
}

/**
 * How the month before was settled. Money left is paid back or forwarded, split
 * equally. A shortfall is made up by what people add.
 */
export type SettleHow = 'pay' | 'forward' | 'short';

/** Money that changes hands to settle a month. */
export interface SettleMove {
  id: string;
  name: string;
  /** Above 0 when they send it to whoever pays the bills, below 0 when they get it. */
  amount: number;
  done: boolean;
}

/** The month before, settled. */
export interface Carry {
  /** The month it came from. */
  from: string;
  /** What this month starts with. Below 0 when that month was short, 0 once paid back. */
  amount: number;
  how: SettleHow;
  /** What that month came to in the end. */
  left: number;
  /** Each person's part of what was left. */
  back: Record<string, number>;
  moves: SettleMove[];
}

/** How the month before came out. */
export interface LastMonth {
  month: string;
  /** Left of the bills and other money. */
  pot: number;
  /** What each person had left of their grocery money. Below 0 is paid from their own pocket. */
  groceries: Record<EnvKey, number>;
  /** All of that together. Below 0 when the month was short. */
  left: number;
  /** That month isn't over, so this can still change. */
  so_far: boolean;
  /** Never marked sent, so not part of `pot`. */
  not_sent: number;
  /** Who contributed. Money left and shortfalls are split equally between them. */
  contributed: Array<{ id: string; name: string; amount: number }>;
}

/** What a month was expected to cost, and what was spent on entries and bills. */
export interface YearMonth {
  month: string;
  estimate: number;
  spent: number;
  /** The part of it that went on bills. */
  bills: number;
}

/** The home budget over a year, up to the current month. */
export interface YearData {
  year: string;
  current: string;
  /** The first month of the home budget. */
  starts: string;
  months: YearMonth[];
  people: Array<{
    id: string;
    name: string;
    /** Null for a share that isn't someone in the app. */
    color: PersonColor | null;
    contributed: number;
    groceries: number;
  }>;
  /** What each bill came to, or null for someone who can't see the bills. */
  bills: Array<{ name: string; amount: number }> | null;
}

/** Everything the Home dashboard shows for a month. */
export interface HomeData {
  month: string;
  people: HomePerson[];
  /** The first month of the home budget, when this one is before it. */
  starts: string | null;
  estimate: number | null;
  shares: HomeShare[];
  gives: Record<EnvKey, number>;
  plan_from: string | null;
  /** People in the app who are kept out of the home budget, by name. */
  separate?: string[];
  /** What each person may do in it, for practice mode. */
  roles?: Record<EnvKey, BudgetRole>;
  holder: EnvKey | null;
  carry: Carry | null;
  last_month: LastMonth | null;
  bills: { total: number; paid: number; overdue: number; count: number };
  /** Whether each person was sent their part. Left out in practice mode, which sends nothing. */
  parts?: PartStates;
}

/** A bill paid from the home budget. */
export interface Bill {
  id: string;
  name: string;
  /** What it is expected to cost. Null when it changes each month. */
  amount: number | null;
  /** Day of the month, 1 to 31, or null when it has none. */
  due_day: number | null;
  /** Comes every few months, like gas. Never overdue, and counts only once paid. */
  occasional?: boolean;
  /** The one chosen for it. Without it, its name decides. */
  icon?: CategoryIconId;
  /** Added for one month only, before every bill had to repeat. */
  once?: boolean;
  /** What was really paid, by whom and on which day. */
  paid: {
    amount: number;
    by: string;
    on: string;
    /** The item it is in the spending of a separate budget. */
    entry?: string;
  } | null;
}

/** What was paid for a bill in an earlier month. */
export interface PaidMonth {
  month: string;
  amount: number;
}

/** One line of the shared Home list: an entry, or a paid bill. */
export interface HomeListItem {
  id: string;
  /** Whose entry it is. Null for a paid bill, or when that wasn't kept. */
  person: EnvKey | null;
  items: string;
  amount: number;
  date: string;
  /** For a bill, the name of who paid it. */
  paid_by?: string;
}

/** One person on the Home dashboard. */
export interface HomePerson extends OpenList {
  active: boolean;
  total: number;
  count: number;
  /** What they keep for groceries, or 0 for nothing this month. */
  budget: number;
}

/** Adam and Amee share To Buy lists with each other. Nobody else has a partner. */
export function partnerOf(envKey: EnvKey): EnvKey | null {
  if (envKey === 'mine') return 'spouse';
  return envKey === 'spouse' ? 'mine' : null;
}
