'use client';

import React, { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import CategoryIcon from '@/components/CategoryIcon';
import IconGrid from '@/components/IconGrid';
import {
  actionClass,
  noteClass,
  SaveButton,
  SettingError,
  SettingRow,
  SettingsGroup,
  Toggle,
  useRowSave,
} from '@/components/SettingsParts';
import { fieldClass, labelClass } from '@/components/TripForm';
import {
  CATEGORY_COLORS,
  isPreset,
  MAX_CATEGORY_NAME,
  type Category,
  type CategoryColor,
} from '@/lib/categories';
import { figure } from '@/lib/money';

/** Resolves to what went wrong, if anything did. */
export type SaveCategory = (category: Category) => Promise<string | null>;
export type RemoveCategory = (id: string) => Promise<string | null>;

interface Props {
  categories: Category[];
  /** Spending can go without one. Otherwise one always stays on. */
  optional: boolean;
  /** Limits are for each month. Otherwise they are for the whole budget. */
  monthly: boolean;
  onSave: SaveCategory;
  onRemove: RemoveCategory;
}

/** Which categories a budget has, in its settings. */
export default function CategorySettings(props: Props) {
  const on = props.categories.filter((category) => category.on).length;
  return (
    <SettingsGroup title="Categories">
      <SettingRow label="Categories" value={on > 0 ? `${on} on` : 'Off'}>
        <Categories {...props} />
      </SettingRow>
    </SettingsGroup>
  );
}

function Categories({ categories, optional, monthly, onSave, onRemove }: Props) {
  const { busy, error, run } = useRowSave();
  /** The one being changed, or a new one. */
  const [editing, setEditing] = useState<Category | null>(null);
  const isLastOn = (category: Category) =>
    !optional && category.on && categories.filter(({ on }) => on).length === 1;

  if (editing) {
    return (
      <CategoryForm
        category={editing}
        monthly={monthly}
        isNew={!categories.some(({ id }) => id === editing.id)}
        onSave={onSave}
        onRemove={onRemove}
        onClose={() => setEditing(null)}
      />
    );
  }
  return (
    <>
      <p className={noteClass}>
        {optional
          ? 'Switch on the ones this budget needs. They show when you add spending. With all of them off, it works without categories.'
          : 'The ones switched on show when you add spending. Keep at least one on.'}
      </p>
      <ul className="divide-y divide-ui-100">
        {categories.map((category) => (
          <li key={category.id} className="flex items-center gap-3 py-1.5">
            <span className={category.on ? '' : 'opacity-50'}>
              <CategoryIcon category={category} />
            </span>
            <span className="min-w-0 flex-1">
              <span
                className={`block truncate text-sm font-semibold ${
                  category.on ? 'text-ui-900' : 'text-ui-500'
                }`}
              >
                {category.name}
              </span>
              {category.on && (
                <span className="block text-[11px] tabular-nums text-ui-500">
                  {category.limit
                    ? `${figure(category.limit)} ${monthly ? 'a month' : 'limit'}`
                    : 'No limit'}
                </span>
              )}
            </span>
            <button
              type="button"
              aria-label={`Edit ${category.name}`}
              onClick={() => setEditing(category)}
              className="shrink-0 p-2 text-ui-400 hover:text-ui-600"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <Toggle
              label={`Show ${category.name}`}
              on={category.on}
              disabled={busy || isLastOn(category)}
              onToggle={() => run(() => onSave({ ...category, on: !category.on }), true)}
            />
          </li>
        ))}
      </ul>
      <SettingError text={error} />
      <button
        type="button"
        onClick={() =>
          setEditing({
            id: crypto.randomUUID(),
            name: '',
            icon: 'cart',
            color: 'teal',
            on: true,
          })
        }
        className={actionClass}
      >
        <Plus className="h-4 w-4" />
        Add Category
      </button>
      <p className={noteClass}>
        Switching one off only hides it when you add. What already has it stays as it is.
      </p>
    </>
  );
}

function CategoryForm({
  category,
  monthly,
  isNew,
  onSave,
  onRemove,
  onClose,
}: {
  category: Category;
  monthly: boolean;
  isNew: boolean;
  onSave: SaveCategory;
  onRemove: RemoveCategory;
  onClose: () => void;
}) {
  const { busy, error, run } = useRowSave();
  const [name, setName] = useState(category.name);
  const [limit, setLimit] = useState(category.limit ? String(category.limit) : '');
  const [icon, setIcon] = useState(category.icon);
  const [color, setColor] = useState(category.color);
  const [isDeleting, setIsDeleting] = useState(false);
  /** Goes back to the list once it is done. */
  const finish = (work: () => Promise<string | null>) =>
    run(async () => {
      const problem = await work();
      if (!problem) onClose();
      return problem;
    }, true);
  const { soft, text } = CATEGORY_COLORS[color];

  return (
    <form
      aria-label={isNew ? 'Add Category' : `Edit ${category.name}`}
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        finish(() => onSave({ ...category, name, icon, color, limit: Number(limit) || null }));
      }}
    >
      <div className="flex items-center gap-2">
        <CategoryIcon category={{ ...category, icon, color }} />
        <input
          type="text"
          aria-label="Category Name"
          autoFocus={isNew}
          autoCapitalize="words"
          autoComplete="off"
          maxLength={MAX_CATEGORY_NAME}
          placeholder="e.g. School"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={`${fieldClass} flex-1 focus:border-emerald-600`}
        />
        <SaveButton busy={busy} disabled={!name.trim()} />
      </div>
      <label className={labelClass}>
        {monthly ? 'Limit a Month (Optional)' : 'Limit for This Budget (Optional)'}
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="No limit"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
          className={`mt-1 ${fieldClass} focus:border-emerald-600`}
        />
      </label>
      <p className={noteClass}>
        Warns at 80% and again when it goes over. You can still add spending.
      </p>
      <IconGrid value={icon} onClass={`${soft} ${text}`} onPick={setIcon} />
      <div role="group" aria-label="Color" className="flex justify-between">
        {(Object.keys(CATEGORY_COLORS) as CategoryColor[]).map((option) => (
          <button
            key={option}
            type="button"
            aria-label={option}
            aria-pressed={color === option}
            onClick={() => setColor(option)}
            className={`h-6 w-6 rounded-full ${CATEGORY_COLORS[option].bar} ${
              color === option ? 'ring-2 ring-ui-900 ring-offset-2 ring-offset-ui-0' : ''
            }`}
          />
        ))}
      </div>
      <SettingError text={error} />
      <div className="flex gap-2">
        <button type="button" onClick={onClose} className={actionClass}>
          Cancel
        </button>
        {!isNew && !isPreset(category.id) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => (isDeleting ? finish(() => onRemove(category.id)) : setIsDeleting(true))}
            className={`${actionClass} text-rose-600 dark:text-rose-300`}
          >
            {isDeleting ? 'Confirm Delete' : 'Delete'}
          </button>
        )}
      </div>
    </form>
  );
}
