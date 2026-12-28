/** Marks practice mode's lists, which are kept in memory and never on the device. */
export const PRACTICE_SHOP = 'practice:';
const memory = new Map<string, string>();

// Kept on the device so the list and ticks survive a shop with no signal.
export const storageKeys = (envKey: string) => ({
  items: `homekart_shop_items_${envKey}`,
  lists: `homekart_shop_lists_${envKey}`,
  selected: `homekart_shop_selected_${envKey}`,
  /** Ticks not yet sent, as [id, ticked]. */
  pendingTicks: `homekart_shop_pending_ticks_${envKey}`,
  /** Where ticks were kept when they stayed on one device. */
  oldTicks: `homekart_shop_ticked_${envKey}`,
  removed: `homekart_shop_removed_${envKey}`,
  /** Removed or unticked because they were bought, still to be sent. */
  bought: `homekart_shop_bought_${envKey}`,
  /** Finished lists still to be deleted on the server. */
  finished: `homekart_shop_finished_${envKey}`,
  /** When each list became fully ticked, as [id, time]. */
  tickedAt: `homekart_shop_ticked_at_${envKey}`,
});

export function load<T>(key: string): T[] {
  try {
    const text = key.includes(PRACTICE_SHOP) ? memory.get(key) : localStorage.getItem(key);
    const value = JSON.parse(text ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function store(key: string, value: unknown[]) {
  if (key.includes(PRACTICE_SHOP)) {
    memory.set(key, JSON.stringify(value));
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

/** Once practice mode closes or starts again. */
export const forgetPracticeShop = () => memory.clear();
