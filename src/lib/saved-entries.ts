// The last list seen, kept on the device so the app opens straight to it.
// Adam's is deleted whenever his profile locks.
type EnvKey = 'mine' | 'spouse';

interface SavedEntries<T> {
  month: string;
  entries: T[];
  budget: number;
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

export function forgetEntries(envKey: EnvKey) {
  try {
    localStorage.removeItem(storageKey(envKey));
  } catch {
    // Ignore storage errors
  }
}
