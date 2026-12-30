import { useCallback, useEffect, useState } from 'react';
import type { BillsAccess, BudgetRole, PersonColor } from '@/lib/people-types';

export interface Account {
  /** Everyone who can sign in. */
  people: Array<{
    id: string;
    name: string;
    color: PersonColor;
    admin: boolean;
    /** What they may do in the home budget, or null when they or you aren't in it. */
    home_role: BudgetRole | null;
    /** Only for those who manage the home budget. */
    bills?: BillsAccess;
  }>;
  /** Who each of their own lists is shared with, by list. */
  sharedWith: Record<string, string[]>;
  /** Everyone in each separate budget they can open, and what they may do there. */
  budgetRoles: Record<string, Record<string, BudgetRole>>;
  /** For those who manage a separate budget, what each person may do with its bills. */
  budgetBills: Record<string, Record<string, BillsAccess>>;
  removedBudgets: Array<{ id: string; name: string }>;
  hasKey: boolean;
  /** Budgets they have an iPhone Shortcut link for. */
  budgetKeys: string[];
  hasPasskey: boolean;
}

/** What is known about the person signed in, or null until it is loaded. */
export function useAccount(apiFetch: (url: string, init?: RequestInit) => Promise<Response>) {
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    try {
      const res = await apiFetch('/api/people', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setAccount({
        people: json.people.filter((person: { active?: boolean }) => person.active !== false),
        sharedWith: json.shared_with ?? {},
        budgetRoles: json.budget_roles ?? {},
        budgetBills: json.budget_bills ?? {},
        removedBudgets: json.removed_budgets ?? [],
        hasKey: json.has_shortcut_key === true,
        budgetKeys: json.budget_keys ?? [],
        hasPasskey: json.has_passkey === true,
      });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [apiFetch]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { account, failed, reload };
}
