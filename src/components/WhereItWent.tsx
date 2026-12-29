import { figure } from '@/lib/money';
import React from 'react';
import CategoryIcon from '@/components/CategoryIcon';
import { byCategory, CATEGORY_COLORS, type Category } from '@/lib/categories';

/** What was spent on each category, with a bar against the biggest. */
export default function WhereItWent({
  items,
  categories,
}: {
  items: Array<{ type?: string | null; amount: number }>;
  categories: Category[];
}) {
  const totals = byCategory(items, categories);
  const most = Math.max(1, ...totals.map(({ amount }) => amount));
  return (
    <ul className="mt-2 space-y-2.5">
      {totals.map(({ category, amount }) => (
        <li key={category?.id ?? ''} className="flex items-center gap-2.5 text-xs text-ui-700">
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
        </li>
      ))}
    </ul>
  );
}
