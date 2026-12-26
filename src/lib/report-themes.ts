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
    banner:
      'bg-slate-900 text-white px-4 py-2 flex items-center justify-between border-b-2 border-emerald-500',
    brand: 'text-base font-black tracking-widest text-emerald-400',
    month: 'text-xs font-semibold text-slate-200 text-right',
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
    banner:
      'bg-white text-slate-900 px-4 py-2 flex items-center justify-between border-b-2 border-slate-900',
    brand: 'text-base font-black tracking-widest text-slate-900',
    month: 'text-xs font-bold text-slate-600 text-right',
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
    banner:
      'bg-slate-950 text-white px-4 py-2 flex items-center justify-between border-b border-emerald-500/60',
    brand: 'text-base font-black tracking-widest text-emerald-400',
    month: 'text-xs font-semibold text-slate-300 text-right',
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
    banner:
      'bg-[#f3ece0] text-stone-900 px-4 py-2 flex items-center justify-between border-b border-dashed border-stone-400',
    brand: 'text-base font-black tracking-widest text-stone-900',
    month: 'text-xs font-bold text-stone-600 text-right',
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
