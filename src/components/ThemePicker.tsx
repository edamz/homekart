import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { postPeople } from '@/components/PeopleModal';
import { APP_THEMES, type AppTheme } from '@/lib/people-types';
import { THEMES, THEME_NAMES } from '@/lib/themes';

/** The colours the app has for whoever is signed in, saved as soon as one is tapped. */
export default function ThemePicker({
  value,
  onChange,
  apiFetch,
}: {
  value: AppTheme | null;
  onChange: (theme: AppTheme | null) => void;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async (theme: AppTheme | null) => {
    if (theme === value) return;
    setSaving(true);
    setError(null);
    onChange(theme);
    const result = await postPeople(apiFetch, { action: 'theme', theme });
    if (result.error) {
      onChange(value);
      setError(result.error);
    }
    setSaving(false);
  };

  return (
    <div className="pb-3 border-b border-ui-100">
      <span className="block text-xs font-bold text-ui-700">App Theme</span>
      <p className="text-[11px] leading-snug text-ui-500">
        Changes the app&apos;s colors for you, on all your devices. Names keep their own colors.
      </p>
      <div role="group" aria-label="App Theme" className="mt-1.5 grid grid-cols-4 gap-y-1">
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
      {value && (
        <button
          type="button"
          disabled={saving}
          onClick={() => choose(null)}
          className="mt-1 py-1.5 text-xs font-semibold text-ui-600 underline underline-offset-2"
        >
          Use My Original Color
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
