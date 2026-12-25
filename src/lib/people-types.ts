/** Whose list. 'mine' is Adam's and 'spouse' Amee's; anyone added later gets a random id. */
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
}

export interface Me extends OpenList {
  role: Role;
  can_record: boolean;
}

/** Adam and Amee share To Buy lists with each other. Nobody else has a partner. */
export function partnerOf(envKey: EnvKey): EnvKey | null {
  if (envKey === 'mine') return 'spouse';
  return envKey === 'spouse' ? 'mine' : null;
}
