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

/** What the admin lets someone do with bills. Each one includes those before it. */
export const BILLS_ACCESS = ['none', 'see', 'pay', 'manage'] as const;
export type BillsAccess = (typeof BILLS_ACCESS)[number];

export const COLORS = ['emerald', 'violet', 'pink', 'cyan', 'orange', 'blue'] as const;
export type PersonColor = (typeof COLORS)[number];

/** A list this person can open: their own, or one shared with them. */
export interface OpenList {
  id: EnvKey;
  name: string;
  color: PersonColor;
  /** Set for a separate budget, with the name of who made it. */
  budget_of?: string;
  /** Whether the person signed in made it. */
  own?: boolean;
}

export interface Me extends OpenList {
  role: Role;
  can_record: boolean;
  /** Beta: may make separate budgets. */
  can_create_budgets: boolean;
  /** False for a longer code from before 4-digit PINs. */
  has_pin: boolean;
  /** Whether the shared Home list is on and open to them. */
  home_list: boolean;
  bills: BillsAccess;
}

/** The Home dashboard shows everyone's totals, so only these roles see it. */
export function canSeeHome(role: Role): boolean {
  return role === 'admin' || role === 'manager';
}

/** Money someone puts into the home budget each month. */
export interface HomeShare {
  id: string;
  /** Who pays, which can be a family rather than a person who signs in. */
  name: string;
  amount: number;
  paid: boolean;
}

/** Money left over, or overspent when below 0, added from the month before. */
export interface Carry {
  /** The month it came from. */
  from: string;
  amount: number;
}

/** How the month before came out. */
export interface LastMonth {
  month: string;
  /** Below 0 when overspent. */
  left: number;
  /** Shares never marked paid, which `left` leaves out. */
  uncollected: number;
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
  /** Added for one month only, before every bill had to repeat. */
  once?: boolean;
  /** What was really paid, by whom and on which day. */
  paid: { amount: number; by: string; on: string } | null;
}

/** What was paid for a bill in an earlier month. */
export interface PaidMonth {
  month: string;
  amount: number;
}

/** One line of the shared Home list: an entry, or a paid bill. */
export interface HomeListItem {
  id: string;
  /** Whose entry it is. Null for a paid bill. */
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
  /** 0 when they have not set one. */
  budget: number;
}

/** Adam and Amee share To Buy lists with each other. Nobody else has a partner. */
export function partnerOf(envKey: EnvKey): EnvKey | null {
  if (envKey === 'mine') return 'spouse';
  return envKey === 'spouse' ? 'mine' : null;
}
