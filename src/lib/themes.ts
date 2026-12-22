export type ThemeId = 'emerald' | 'classic' | 'midnight' | 'receipt';

export interface ExportTheme {
  id: ThemeId;
  name: string;
  description: string;
  containerClass: string;
  headerClass: string;
  cardClass: string;
  textClass: string;
  mutedTextClass: string;
  accentClass: string;
  borderClass: string;
  badgeClass: string;
  footerClass: string;
}

export const EXPORT_THEMES: Record<ThemeId, ExportTheme> = {
  emerald: {
    id: 'emerald',
    name: 'Emerald',
    description: 'Fresh green framed summary',
    containerClass: 'bg-emerald-50 border-2 border-emerald-200 text-emerald-950 rounded-2xl p-6',
    headerClass: 'border-b border-emerald-200 pb-4 mb-4',
    cardClass: 'bg-white border border-emerald-100 rounded-xl p-4 shadow-sm',
    textClass: 'text-emerald-950',
    mutedTextClass: 'text-emerald-700',
    accentClass: 'text-emerald-600',
    borderClass: 'border-emerald-200',
    badgeClass: 'bg-emerald-100 text-emerald-800',
    footerClass: 'border-t border-emerald-200 pt-3 mt-4 text-emerald-700 text-xs',
  },
  classic: {
    id: 'classic',
    name: 'Classic',
    description: 'Clean minimal neutral card',
    containerClass: 'bg-white border-2 border-slate-200 text-slate-900 rounded-2xl p-6',
    headerClass: 'border-b border-slate-200 pb-4 mb-4',
    cardClass: 'bg-slate-50 border border-slate-200 rounded-xl p-4',
    textClass: 'text-slate-900',
    mutedTextClass: 'text-slate-500',
    accentClass: 'text-slate-800',
    borderClass: 'border-slate-200',
    badgeClass: 'bg-slate-200 text-slate-800',
    footerClass: 'border-t border-slate-200 pt-3 mt-4 text-slate-500 text-xs',
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight',
    description: 'Sleek dark slate export frame',
    containerClass: 'bg-slate-950 border-2 border-slate-800 text-slate-100 rounded-2xl p-6',
    headerClass: 'border-b border-slate-800 pb-4 mb-4',
    cardClass: 'bg-slate-900 border border-slate-800 rounded-xl p-4',
    textClass: 'text-slate-100',
    mutedTextClass: 'text-slate-400',
    accentClass: 'text-indigo-400',
    borderClass: 'border-slate-800',
    badgeClass: 'bg-indigo-500/20 text-indigo-300',
    footerClass: 'border-t border-slate-800 pt-3 mt-4 text-slate-400 text-xs',
  },
  receipt: {
    id: 'receipt',
    name: 'Receipt',
    description: 'Thermal paper monospace style',
    containerClass: 'bg-stone-50 border-2 border-dashed border-stone-400 text-stone-900 rounded-none p-6 font-mono',
    headerClass: 'border-b border-dashed border-stone-400 pb-4 mb-4 text-center',
    cardClass: 'bg-transparent border-b border-dotted border-stone-300 py-2',
    textClass: 'text-stone-900',
    mutedTextClass: 'text-stone-600',
    accentClass: 'text-stone-950 font-bold',
    borderClass: 'border-stone-400',
    badgeClass: 'bg-stone-200 text-stone-800',
    footerClass: 'border-t border-dashed border-stone-400 pt-3 mt-4 text-stone-600 text-xs text-center',
  },
};

export const THEME_LIST: ExportTheme[] = Object.values(EXPORT_THEMES);
