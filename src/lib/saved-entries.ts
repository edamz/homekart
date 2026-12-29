import type { Category } from '@/lib/categories';
import type { EnvKey } from '@/lib/people-types';

// The last list seen, kept on the device so the app opens straight to it.
// Adam's is deleted whenever his profile locks.

interface SavedEntries<T> {
  month: string;
  entries: T[];
  budget: number;
  /** Left out while the budget has none of its own. */
  categories?: Category[];
}

const storageKey = (envKey: EnvKey) => `homekart_entries_${envKey}`;

export function loadSavedEntries<T>(envKey: EnvKey, month: string): SavedEntries<T> | null {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(envKey)) ?? 'null');
    return saved?.month === month && Array.isArray(saved.entries) ? saved : null;
  } catch {
    return null;
  }
}

export function saveEntries<T>(envKey: EnvKey, saved: SavedEntries<T>) {
  try {
    localStorage.setItem(storageKey(envKey), JSON.stringify(saved));
  } catch {
    // Never leave an older copy behind if this one doesn't fit.
    forgetEntries(envKey);
  }
}

/** Deletes every saved list on this device, except those named. */
export function forgetAllEntries(keep: EnvKey[] = []) {
  try {
    const kept = new Set(keep.map(storageKey));
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(storageKey('')) && !kept.has(key)) localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export function forgetEntries(envKey: EnvKey) {
  try {
    localStorage.removeItem(storageKey(envKey));
  } catch {
    // Ignore storage errors
  }
}
