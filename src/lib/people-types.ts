/**
 * Which list. 'mine' is Adam's and 'spouse' Amee's. Anyone added later, and each
 * separate budget, gets a random id.
 */
export type EnvKey = string;

export const ROLES = ['admin', 'manager', 'member', 'separate'] as const;
export type Role = (typeof ROLES)[number];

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
