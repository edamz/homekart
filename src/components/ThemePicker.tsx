import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { postPeople } from '@/components/PeopleModal';
import type { Look } from '@/lib/budget-look';
import { APP_THEMES, type AppTheme, type Me } from '@/lib/people-types';
import { THEMES, THEME_NAMES } from '@/lib/themes';

/** What a theme can be chosen for. Without an id it is everything but the separate budgets. */
export interface ThemeTarget {
  id: string | null;
  name: string;
  look: Look;
}

/** The colours the app has for whoever is signed in, saved as soon as one is tapped. */
export default function ThemePicker({
  me,
  targets,
  openId,
  onChange,
  apiFetch,
}: {
  me: Me;
  /** The main one first, then each budget. */
  targets: ThemeTarget[];
  /** The budget that is open, or null. */
  openId: string | null;
  onChange: (budget: string | null, theme: AppTheme | null) => void;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
}) {
  const [picked, setPicked] = useState(openId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = targets.find((other) => other.id === picked) ?? targets[0];
  const hasBudgets = targets.length > 1;
  const value = target.id === null ? me.theme : (me.themes[target.id] ?? null);
  const twin = targets.find((other) => other.id !== target.id && other.look === target.look);

  const choose = async (theme: AppTheme | null) => {
    if (theme === value) return;
    setSaving(true);
    setError(null);
    onChange(target.id, theme);
    const result = await postPeople(apiFetch, {
      action: 'theme',
      theme,
      ...(target.id === null ? {} : { budget: target.id }),
    });
    if (result.error) {
      onChange(target.id, value);
      setError(result.error);
    }
    setSaving(false);
  };

  return (
    <div className="pb-3 border-b border-ui-100">
      <span className="block text-xs font-bold text-ui-700">
        {hasBudgets ? 'Themes' : 'App Theme'}
      </span>
      <p className="text-[11px] leading-snug text-ui-500">
        {hasBudgets
          ? 'Give each budget its own colors, so you always know which one is open. Only you see these.'
          : "Changes the app's colors for you, on all your devices. Names keep their own colors."}
      </p>
      {hasBudgets && (
        <div role="group" aria-label="Theme For" className="mt-2 flex flex-wrap gap-1.5">
          {targets.map((other) => (
            <button
              key={other.id ?? 'main'}
              type="button"
              aria-pressed={other.id === target.id}
              onClick={() => {
                setPicked(other.id);
                setError(null);
              }}
              className={`max-w-full flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                other.id === target.id
                  ? 'border-ui-900 bg-ui-900 text-ui-0'
                  : 'border-ui-300 text-ui-700'
              }`}
            >
              <span className={`shrink-0 h-2.5 w-2.5 rounded-full ${THEMES[other.look].bar}`} />
              <span className="truncate">{other.name}</span>
            </button>
          ))}
        </div>
      )}
      <div
        role="group"
        aria-label={hasBudgets ? `Theme for ${target.name}` : 'App Theme'}
        className="mt-1.5 grid grid-cols-4 gap-y-1"
      >
        {APP_THEMES.map((color) => (
          <button
            key={color}
            type="button"
            aria-pressed={color === value}
            disabled={saving}
            onClick={() => choose(color)}
            className="py-1 flex flex-col items-center gap-1 text-[11px] leading-tight font-medium text-ui-600"
          >
            <span
              className={`h-8 w-8 rounded-full flex items-center justify-center ${THEMES[color].btnPrimary} ${
                color === value ? 'ring-2 ring-ui-500 ring-offset-2 ring-offset-ui-0' : ''
              }`}
            >
              {color === value && <Check className="w-4 h-4" strokeWidth={3} />}
            </span>
            {THEME_NAMES[color]}
          </button>
        ))}
      </div>
      {twin && <p className="mt-1 text-[11px] text-ui-500">{twin.name} has the same theme.</p>}
      {value && (
        <button
          type="button"
          disabled={saving}
          onClick={() => choose(null)}
          className="mt-1 py-1.5 text-xs font-semibold text-ui-600 underline underline-offset-2"
        >
          {target.id === null ? 'Use My Original Color' : 'Use Its Original Color'}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
