import { useCallback, useEffect, useState } from 'react';
import type { PersonColor, Role } from '@/lib/people-types';

export interface Account {
  /** Everyone else who can sign in. */
  others: Array<{
    id: string;
    name: string;
    color: PersonColor;
    in_home: boolean;
    /** Only for admins. */
    role?: Role;
  }>;
  /** Who each of their own lists is shared with, by list. */
  sharedWith: Record<string, string[]>;
  /** Everyone in each separate budget they can open. */
  inBudget: Record<string, string[]>;
  removedBudgets: Array<{ id: string; name: string }>;
  hasKey: boolean;
  /** Budgets they have an iPhone Shortcut link for. */
  budgetKeys: string[];
  hasPasskey: boolean;
}

/** What is known about the person signed in, or null until it is loaded. */
export function useAccount(
  myId: string,
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>
) {
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    try {
      const res = await apiFetch('/api/people', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setAccount({
        others: json.people.filter(
          (person: { id: string; active?: boolean }) =>
            person.id !== myId && person.active !== false
        ),
        sharedWith: json.shared_with ?? {},
        inBudget: json.in_budget ?? {},
        removedBudgets: json.removed_budgets ?? [],
        hasKey: json.has_shortcut_key === true,
        budgetKeys: json.budget_keys ?? [],
        hasPasskey: json.has_passkey === true,
      });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [apiFetch, myId]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { account, failed, reload };
}
