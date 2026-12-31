import type { OpenList, Role } from '@/lib/people-types';

/** The home budget, until whoever runs it gives it another name. */
export const HOME_NAME = 'Home';

/**
 * What the app calls someone's own list. Everyone in the home budget has it under
 * the same name, so the header says which budget is open and not who is signed in.
 * Outside it, it is only what they spend and not a budget.
 */
export function ownTitle(role: Role, homeName: string | null): string {
  return role === 'separate' ? 'My Spending' : (homeName ?? HOME_NAME);
}

/** Whose entries these are, or the separate budget they belong to. */
export function entriesName(list: OpenList): string {
  if (list.budget_of) return list.name;
  return list.own ? 'My Spending' : `${list.name}’s Spending`;
}

/** What to call an open budget, in the header and wherever it is opened. */
export const titleOf = (list: OpenList): string => list.title ?? list.name;
