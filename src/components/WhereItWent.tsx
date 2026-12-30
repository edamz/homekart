import { figure } from '@/lib/money';
import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import CategoryIcon from '@/components/CategoryIcon';
import { byCategory, CATEGORY_COLORS, type Category } from '@/lib/categories';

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

/** What was spent on each category, with a bar against the biggest. Tapping one shows its items. */
export default function WhereItWent({
  items,
  categories,
}: {
  items: SpentItem[];
  categories: Category[];
}) {
  /** The id of the open category, '' for items without one, or null while all are closed. */
  const [open, setOpen] = useState<string | null>(null);
  const totals = byCategory(items, categories);
  const most = Math.max(1, ...totals.map(({ amount }) => amount));
  return (
    <ul className="mt-1">
      {totals.map(({ category, amount }) => {
        const id = category?.id ?? '';
        const isOpen = open === id;
        return (
          <li key={id} className="text-xs text-ui-700">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : id)}
              className="flex w-full items-center gap-2.5 py-1.5 text-left"
            >
              <CategoryIcon category={category} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate">{category?.name ?? 'No Category'}</span>
                  <strong className="shrink-0 text-sm tabular-nums text-ui-900">
                    {figure(amount)}
                  </strong>
                </span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-ui-100">
                  <span
                    className={`block h-full rounded-full ${
                      category ? CATEGORY_COLORS[category.color].bar : 'bg-ui-300'
                    }`}
                    style={{ width: `${Math.max(0, (amount / most) * 100)}%` }}
                  />
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-ui-500 ${isOpen ? 'rotate-180' : ''}`}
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
