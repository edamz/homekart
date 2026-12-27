import {
  COLORS,
  type AppTheme,
  type Me,
  type OpenList,
  type PersonColor,
} from '@/lib/people-types';
import type { TripWithItems } from '@/lib/trip-types';

/** What colours the app: a chosen theme, or the colour someone or something was given. */
export type Look = PersonColor | AppTheme;

/** Looks that are easily mistaken for each other. */
const FAMILY: Record<Look, string> = {
  emerald: 'green',
  mint: 'green',
  teal: 'cyan',
  cyan: 'cyan',
  blue: 'blue',
  royal: 'blue',
  violet: 'violet',
  indigo: 'violet',
  pink: 'pink',
  coral: 'orange',
  orange: 'orange',
  terracotta: 'orange',
  slate: 'slate',
};

export const mainLook = (me: Me): Look => me.theme ?? me.color;

/** The budgets that can have a look of their own, apart from the main one. */
export function budgetsOf(lists: OpenList[], trips: TripWithItems[]) {
  return [
    ...lists.filter((list) => list.budget_of !== undefined),
    ...trips.filter((trip) => !trip.end),
    ...trips.filter((trip) => trip.end),
  ].map(({ id, name, color }) => ({ id, name, color }));
}

/**
 * How each budget looks to this person: what they chose for it, or a colour that
 * can't be taken for the main one or another budget's.
 */
export function budgetLooks(
  me: Me,
  budgets: Array<{ id: string; color: PersonColor }>
): Record<string, Look> {
  const looks: Record<string, Look> = {};
  const taken = new Set([FAMILY[mainLook(me)]]);
  for (const { id } of budgets) {
    const chosen = me.themes[id];
    if (!chosen) continue;
    looks[id] = chosen;
    taken.add(FAMILY[chosen]);
  }
  for (const { id, color } of budgets) {
    if (looks[id]) continue;
    looks[id] =
      [color, ...COLORS].find((option) => !taken.has(FAMILY[option])) ??
      [color, ...COLORS].find((option) => FAMILY[option] !== FAMILY[mainLook(me)]) ??
      color;
    taken.add(FAMILY[looks[id]]);
  }
  return looks;
}
