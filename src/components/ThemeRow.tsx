import React from 'react';
import ColorCircles from '@/components/ColorCircles';
import { postPeople } from '@/components/PeopleModal';
import { noteClass, SettingError, SettingRow, useRowSave } from '@/components/SettingsParts';
import type { Look } from '@/lib/budget-look';
import { APP_THEMES, type AppTheme } from '@/lib/people-types';
import { THEMES, THEME_NAMES } from '@/lib/themes';

const OPTIONS = APP_THEMES.map((key) => ({
  key,
  name: THEME_NAMES[key],
  className: THEMES[key].btnPrimary,
}));

interface ThemeRowProps {
  /** The budget it is for, or null for the app. */
  budget: { id: string; name: string } | null;
  /** Says that the app has it too, where that isn't clear. */
  isHome?: boolean;
  /** What was chosen, or null while it has its original colour. */
  value: AppTheme | null;
  look: Look;
  /** What else has the same colours, by name. */
  twin?: string;
  onChange: (budget: string | null, theme: AppTheme | null) => void;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

/** The colours of the app or of one budget, for the person signed in only. */
export default function ThemeRow(props: ThemeRowProps) {
  const { value, look } = props;
  return (
    <SettingRow
      label="Theme"
      value={value ? THEME_NAMES[value] : 'Original'}
      dot={THEMES[look].bar}
    >
      <Choices {...props} />
    </SettingRow>
  );
}

function Choices({ budget, isHome = false, value, twin, onChange, apiFetch }: ThemeRowProps) {
  const { busy, error, run } = useRowSave();
  const id = budget?.id ?? null;
  const choose = (theme: AppTheme | null) => {
    if (theme === value) return;
    // Shown at once, and put back if it couldn't be saved.
    onChange(id, theme);
    run(async () => {
      const result = await postPeople(apiFetch, {
        action: 'theme',
        theme,
        ...(id === null ? {} : { budget: id }),
      });
      if (result.error) onChange(id, value);
      return result.error ?? null;
    }, true);
  };
  return (
    <>
      <ColorCircles
        label={budget ? `Theme for ${budget.name}` : 'App Theme'}
        options={OPTIONS}
        value={value}
        disabled={busy}
        onChange={choose}
      />
      <p className={noteClass}>
        {budget ? 'Only you see it.' : 'Only you see it, on all your devices.'}
        {isHome && ' The rest of the app has it too.'}
        {value && (
          <>
            {' '}
            <button
              type="button"
              disabled={busy}
              onClick={() => choose(null)}
              className="font-semibold text-ui-700 underline underline-offset-2"
            >
              Use Original Color
            </button>
          </>
        )}
      </p>
      {twin && <p className={noteClass}>{twin} has the same theme.</p>}
      <SettingError text={error} />
    </>
  );
}
