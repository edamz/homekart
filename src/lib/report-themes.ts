import type { CategoryColor } from '@/lib/categories';
import type { PersonColor } from '@/lib/people-types';

export type ReportThemeKey = 'emerald' | 'classic' | 'midnight' | 'receipt';

/**
 * How a report looks. The colours don't follow the phone's dark mode, so the
 * picture is the same for everyone.
 */
export interface ReportTheme {
  name: string;
  dot: string;
  outerCanvas: string;
  card: string;
  banner: string;
  brand: string;
  month: string;
  text: string;
  muted: string;
  line: string;
  /** Behind a bar, and the bar itself. */
  track: string;
  bar: string;
  bills: string;
  over: string;
  good: string;
  bad: string;
  note: string;
  pills: 'light' | 'dark';
}

export const REPORT_THEMES: Record<ReportThemeKey, ReportTheme> = {
  emerald: {
    name: 'Emerald',
    dot: 'bg-emerald-500',
    outerCanvas: 'bg-slate-200 p-2.5 sm:p-3',
    card: 'w-full bg-white rounded-xl border-2 border-slate-900 shadow-md overflow-hidden',
    banner: 'bg-slate-900 text-white border-b-2 border-emerald-500',
    brand: 'text-emerald-400',
    month: 'text-slate-200',
    text: 'text-slate-900',
    muted: 'text-slate-600',
    line: 'border-slate-200',
    track: 'bg-slate-200',
    bar: 'bg-emerald-500',
    bills: 'bg-violet-500',
    over: 'bg-rose-500',
    good: 'text-emerald-700',
    bad: 'text-rose-700',
    note: 'bg-emerald-50 text-emerald-900',
    pills: 'light',
  },
  classic: {
    name: 'Classic',
    dot: 'bg-slate-800',
    outerCanvas: 'bg-slate-200 p-2.5 sm:p-3',
    card: 'w-full bg-white rounded-xl border-2 border-slate-900 shadow-md overflow-hidden',
    banner: 'bg-white text-slate-900 border-b-2 border-slate-900',
    brand: 'text-slate-900',
    month: 'text-slate-600',
    text: 'text-slate-900',
    muted: 'text-slate-600',
    line: 'border-slate-300',
    track: 'bg-slate-200',
    bar: 'bg-slate-800',
    bills: 'bg-slate-400',
    over: 'bg-rose-600',
    good: 'text-slate-900',
    bad: 'text-rose-700',
    note: 'bg-slate-100 text-slate-800',
    pills: 'light',
  },
  midnight: {
    name: 'Midnight',
    dot: 'bg-indigo-500',
    outerCanvas: 'bg-slate-900 p-2.5 sm:p-3',
    card: 'w-full bg-slate-950 rounded-xl border border-slate-700 shadow-xl overflow-hidden',
    banner: 'bg-slate-950 text-white border-b border-emerald-500/60',
    brand: 'text-emerald-400',
    month: 'text-slate-300',
    text: 'text-slate-100',
    muted: 'text-slate-400',
    line: 'border-slate-800',
    track: 'bg-slate-800',
    bar: 'bg-emerald-500',
    bills: 'bg-violet-400',
    over: 'bg-rose-500',
    good: 'text-emerald-400',
    bad: 'text-rose-400',
    note: 'bg-slate-900 text-emerald-300',
    pills: 'dark',
  },
  receipt: {
    name: 'Receipt',
    dot: 'bg-amber-600',
    outerCanvas: 'bg-[#e7e0d2] p-2.5 sm:p-3',
    card: 'w-full bg-[#faf6ee] rounded-xl border border-stone-400 shadow-md overflow-hidden font-mono',
    banner: 'bg-[#f3ece0] text-stone-900 border-b border-dashed border-stone-400',
    brand: 'text-stone-900',
    month: 'text-stone-600',
    text: 'text-stone-900',
    muted: 'text-stone-600',
    line: 'border-dashed border-stone-400',
    track: 'bg-[#e7e0d2]',
    bar: 'bg-stone-700',
    bills: 'bg-amber-600',
    over: 'bg-rose-600',
    good: 'text-stone-900',
    bad: 'text-rose-700',
    note: 'bg-[#f3ece0] text-stone-800',
    pills: 'light',
  },
};

/** Names on their owner's colour. */
export const REPORT_PILLS: Record<ReportTheme['pills'], Record<PersonColor, string>> = {
  light: {
    emerald: 'bg-emerald-100 text-emerald-800',
    violet: 'bg-violet-100 text-violet-800',
    pink: 'bg-pink-100 text-pink-800',
    cyan: 'bg-cyan-100 text-cyan-800',
    orange: 'bg-orange-100 text-orange-800',
    blue: 'bg-blue-100 text-blue-800',
  },
  dark: {
    emerald: 'bg-emerald-900 text-emerald-200',
    violet: 'bg-violet-900 text-violet-200',
    pink: 'bg-pink-900 text-pink-200',
    cyan: 'bg-cyan-900 text-cyan-200',
    orange: 'bg-orange-900 text-orange-200',
    blue: 'bg-blue-900 text-blue-200',
  },
};

/** Behind a category's icon, the same in the phone's dark mode. */
export const REPORT_ICONS: Record<ReportTheme['pills'], Record<CategoryColor, string>> = {
  light: {
    sky: 'bg-sky-100 text-sky-700',
    violet: 'bg-violet-100 text-violet-700',
    emerald: 'bg-emerald-100 text-emerald-700',
    pink: 'bg-pink-100 text-pink-700',
    amber: 'bg-amber-100 text-amber-700',
    red: 'bg-red-100 text-red-700',
    slate: 'bg-slate-200 text-slate-600',
    indigo: 'bg-indigo-100 text-indigo-700',
    orange: 'bg-orange-100 text-orange-700',
    teal: 'bg-teal-100 text-teal-700',
  },
  dark: {
    sky: 'bg-sky-900 text-sky-300',
    violet: 'bg-violet-900 text-violet-300',
    emerald: 'bg-emerald-900 text-emerald-300',
    pink: 'bg-pink-900 text-pink-300',
    amber: 'bg-amber-900 text-amber-300',
    red: 'bg-red-900 text-red-300',
    slate: 'bg-slate-700 text-slate-300',
    indigo: 'bg-indigo-900 text-indigo-300',
    orange: 'bg-orange-900 text-orange-300',
    teal: 'bg-teal-900 text-teal-300',
  },
};
