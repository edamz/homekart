import { figure, round } from '@/lib/money';
import React, { useState } from 'react';
import { ChevronDown, TriangleAlert } from 'lucide-react';
import CategoryIcon from '@/components/CategoryIcon';
import {
  byCategory,
  CATEGORY_COLORS,
  LEVEL_BAR,
  LEVEL_TEXT,
  limitOf,
  type Category,
} from '@/lib/categories';
import { spendLevel } from '@/lib/pacing';

interface SpentItem {
  id: string;
  items: string;
  type?: string | null;
  amount: number;
  date?: string | null;
}

function shortDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/**
 * What was spent on each category. Its bar is against the biggest, or once there
 * are limits, against its own. Tapping one shows its items.
 */
export default function WhereItWent({
  items,
  categories,
}: {
  items: SpentItem[];
  categories: Category[];
}) {
  /** The id of the open category, '' for items without one, or null while all are closed. */
  const [open, setOpen] = useState<string | null>(null);
  const hasLimits = categories.some(limitOf);
  // One with a limit shows what is left of it before anything is spent on it.
  const untouched = categories
    .filter((category) => limitOf(category) && !items.some(({ type }) => type === category.id))
    .map((category) => ({ category, amount: 0 }));
  const totals = [...byCategory(items, categories), ...untouched];
  const most = Math.max(1, ...totals.map(({ amount }) => amount));
  return (
    <ul className="mt-1">
      {totals.map(({ category, amount }) => {
        const id = category?.id ?? '';
        const isOpen = open === id;
        const limit = category ? limitOf(category) : 0;
        const level = spendLevel(amount, limit);
        const isEmpty = !items.some(({ type }) => (type ?? '') === id);
        return (
          <li key={id} className="text-xs text-ui-700">
            <button
              type="button"
              aria-expanded={isEmpty ? undefined : isOpen}
              disabled={isEmpty}
              onClick={() => setOpen(isOpen ? null : id)}
              className="flex w-full items-center gap-2.5 py-1.5 text-left"
            >
              <CategoryIcon category={category} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate">{category?.name ?? 'No Category'}</span>
                  <span className="shrink-0 tabular-nums text-ui-600">
                    <strong className="text-sm text-ui-900">{figure(amount)}</strong>
                    {limit > 0 && ` of ${figure(limit)}`}
                  </span>
                </span>
                {(limit > 0 || !hasLimits) && (
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-ui-100">
                    <span
                      className={`block h-full rounded-full ${
                        limit > 0
                          ? LEVEL_BAR[level]
                          : category
                            ? CATEGORY_COLORS[category.color].bar
                            : 'bg-ui-300'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.max(0, (amount / (limit || most)) * 100))}%`,
                      }}
                    />
                  </span>
                )}
                {hasLimits && category && (
                  <span
                    className={`mt-1 flex items-center gap-1 text-[11px] tabular-nums ${
                      limit > 0 ? `font-semibold ${LEVEL_TEXT[level]}` : 'text-ui-500'
                    }`}
                  >
                    {level > 0 && <TriangleAlert className="h-3 w-3 shrink-0" />}
                    {limit > 0
                      ? `${figure(Math.abs(round(limit - amount)))} ${level === 2 ? 'over' : 'left'}`
                      : 'No limit'}
                  </span>
                )}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-ui-500 ${isOpen ? 'rotate-180' : ''} ${
                  isEmpty ? 'invisible' : ''
                }`}
              />
            </button>
            {isOpen && (
              <ul
                aria-label={category?.name ?? 'No Category'}
                className="mb-2 mt-0.5 divide-y divide-ui-200 rounded-lg bg-ui-100 px-3"
              >
                {items
                  .filter((item) => (item.type ?? '') === id)
                  .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
                  .map((item) => (
                    <li key={item.id} className="flex items-baseline gap-2.5 py-1.5">
                      <span className="w-11 shrink-0 tabular-nums text-ui-600">
                        {item.date ? shortDay(item.date) : ''}
                      </span>
                      <span className="min-w-0 flex-1 break-words text-ui-800">{item.items}</span>
                      <strong className="shrink-0 tabular-nums text-ui-900">
                        {figure(item.amount)}
                      </strong>
                    </li>
                  ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
