export type ExportTheme = 'emerald' | 'classic' | 'midnight' | 'receipt';
export type ThemeId = ExportTheme;

export interface ThemeConfig {
  label: string;
  dot: string;
  frame: string;
  wrapper: string;
  banner: string;
  brand: string;
  month: string;
  theadRow: string;
  thCell: string;
  rowEven: string;
  rowOdd: string;
  tdIndex: string;
  tdItem: string;
  tdAmount: string;
  footerRow: string;
  footerLabel: string;
  footerAmount: string;
}

export const THEME_CONFIG: Record<ExportTheme, ThemeConfig> = {
  emerald: {
    label: 'Emerald',
    dot: 'bg-emerald-500',
    frame: 'bg-emerald-950 p-3 rounded-2xl',
    wrapper: 'bg-white rounded-xl overflow-hidden border border-emerald-200 shadow-lg',
    banner: 'bg-gradient-to-r from-emerald-700 to-emerald-600 text-white px-4 py-3.5 flex items-center justify-between',
    brand: 'text-base font-extrabold tracking-widest',
    month: 'text-xs font-semibold text-emerald-100',
    theadRow: 'bg-emerald-50 text-emerald-900 border-b border-emerald-200',
    thCell: 'font-bold text-[11px] uppercase tracking-wider',
    rowEven: 'bg-white border-b border-emerald-50',
    rowOdd: 'bg-emerald-50/40 border-b border-emerald-50',
    tdIndex: 'py-2 px-2 text-center text-emerald-600 font-semibold tabular-nums',
    tdItem: 'py-2 px-2.5 text-slate-800 font-medium',
    tdAmount: 'py-2 px-2.5 text-right text-slate-900 font-bold tabular-nums',
    footerRow: 'bg-emerald-900 text-white',
    footerLabel: 'py-2.5 px-3 text-left font-bold uppercase tracking-wider text-xs',
    footerAmount: 'py-2.5 px-2.5 text-right font-extrabold text-sm tabular-nums',
  },
  classic: {
    label: 'Classic',
    dot: 'bg-slate-600',
    frame: 'bg-slate-200 p-3 rounded-2xl',
    wrapper: 'bg-white rounded-xl overflow-hidden border border-slate-300 shadow-md',
    banner: 'bg-slate-900 text-white px-4 py-3.5 flex items-center justify-between',
    brand: 'text-base font-extrabold tracking-widest',
    month: 'text-xs font-semibold text-slate-300',
    theadRow: 'bg-slate-100 text-slate-700 border-b border-slate-300',
    thCell: 'font-bold text-[11px] uppercase tracking-wider',
    rowEven: 'bg-white border-b border-slate-100',
    rowOdd: 'bg-slate-50 border-b border-slate-100',
    tdIndex: 'py-2 px-2 text-center text-slate-400 font-semibold tabular-nums',
    tdItem: 'py-2 px-2.5 text-slate-800 font-medium',
    tdAmount: 'py-2 px-2.5 text-right text-slate-900 font-bold tabular-nums',
    footerRow: 'bg-slate-100 text-slate-900 border-t-2 border-slate-900',
    footerLabel: 'py-2.5 px-3 text-left font-bold uppercase tracking-wider text-xs',
    footerAmount: 'py-2.5 px-2.5 text-right font-extrabold text-sm tabular-nums',
  },
  midnight: {
    label: 'Midnight',
    dot: 'bg-indigo-500',
    frame: 'bg-slate-950 p-3 rounded-2xl',
    wrapper: 'bg-slate-900 rounded-xl overflow-hidden border border-slate-700 shadow-xl',
    banner: 'bg-gradient-to-r from-indigo-950 to-slate-900 text-white px-4 py-3.5 border-b border-indigo-500/40 flex items-center justify-between',
    brand: 'text-base font-extrabold tracking-widest text-indigo-300',
    month: 'text-xs font-semibold text-slate-400',
    theadRow: 'bg-slate-800/80 text-indigo-200 border-b border-slate-700',
    thCell: 'font-bold text-[11px] uppercase tracking-wider',
    rowEven: 'bg-slate-900 border-b border-slate-800',
    rowOdd: 'bg-slate-800/40 border-b border-slate-800',
    tdIndex: 'py-2 px-2 text-center text-slate-500 font-semibold tabular-nums',
    tdItem: 'py-2 px-2.5 text-slate-100 font-medium',
    tdAmount: 'py-2 px-2.5 text-right text-indigo-300 font-bold tabular-nums',
    footerRow: 'bg-indigo-950 text-white border-t border-indigo-500/50',
    footerLabel: 'py-2.5 px-3 text-left font-bold uppercase tracking-wider text-xs',
    footerAmount: 'py-2.5 px-2.5 text-right font-extrabold text-sm text-indigo-200 tabular-nums',
  },
  receipt: {
    label: 'Receipt',
    dot: 'bg-stone-500',
    frame: 'bg-stone-200 p-3 rounded-none',
    wrapper: 'bg-stone-50 font-mono border-2 border-dashed border-stone-400 overflow-hidden',
    banner: 'bg-stone-50 text-stone-900 px-4 py-3.5 border-b border-dashed border-stone-400 flex items-center justify-between',
    brand: 'text-base font-black tracking-widest',
    month: 'text-xs font-semibold text-stone-600',
    theadRow: 'bg-stone-100 text-stone-700 border-b border-dashed border-stone-400',
    thCell: 'font-bold text-[11px] uppercase tracking-wider',
    rowEven: 'bg-stone-50 border-b border-dotted border-stone-300',
    rowOdd: 'bg-stone-100/60 border-b border-dotted border-stone-300',
    tdIndex: 'py-2 px-2 text-center text-stone-500 tabular-nums',
    tdItem: 'py-2 px-2.5 text-stone-900',
    tdAmount: 'py-2 px-2.5 text-right text-stone-950 font-bold tabular-nums',
    footerRow: 'bg-stone-100 text-stone-950 border-t-2 border-dashed border-stone-500',
    footerLabel: 'py-2.5 px-3 text-left font-bold uppercase tracking-wider text-xs',
    footerAmount: 'py-2.5 px-2.5 text-right font-black text-sm tabular-nums',
  },
};

export interface ExportThemeSummary {
  id: ExportTheme;
  name: string;
  label: string;
  dot: string;
  containerClass: string;
  headerClass: string;
  cardClass: string;
  textClass: string;
  mutedTextClass: string;
  accentClass: string;
  footerClass: string;
}

export const EXPORT_THEMES: Record<ExportTheme, ExportThemeSummary> = {
  emerald: {
    id: 'emerald',
    name: 'Emerald',
    label: THEME_CONFIG.emerald.label,
    dot: THEME_CONFIG.emerald.dot,
    containerClass: 'bg-emerald-50 border-2 border-emerald-200 text-emerald-950 rounded-2xl p-6',
    headerClass: 'border-b border-emerald-200 pb-4 mb-4',
    cardClass: 'bg-white border border-emerald-100 rounded-xl p-4 shadow-sm',
    textClass: 'text-emerald-950',
    mutedTextClass: 'text-emerald-700',
    accentClass: 'text-emerald-600',
    footerClass: 'border-t border-emerald-200 pt-3 mt-4 text-emerald-700 text-xs',
  },
  classic: {
    id: 'classic',
    name: 'Classic',
    label: THEME_CONFIG.classic.label,
    dot: THEME_CONFIG.classic.dot,
    containerClass: 'bg-white border-2 border-slate-200 text-slate-900 rounded-2xl p-6',
    headerClass: 'border-b border-slate-200 pb-4 mb-4',
    cardClass: 'bg-slate-50 border border-slate-200 rounded-xl p-4',
    textClass: 'text-slate-900',
    mutedTextClass: 'text-slate-500',
    accentClass: 'text-slate-800',
    footerClass: 'border-t border-slate-200 pt-3 mt-4 text-slate-500 text-xs',
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight',
    label: THEME_CONFIG.midnight.label,
    dot: THEME_CONFIG.midnight.dot,
    containerClass: 'bg-slate-950 border-2 border-slate-800 text-slate-100 rounded-2xl p-6',
    headerClass: 'border-b border-slate-800 pb-4 mb-4',
    cardClass: 'bg-slate-900 border border-slate-800 rounded-xl p-4',
    textClass: 'text-slate-100',
    mutedTextClass: 'text-slate-400',
    accentClass: 'text-indigo-400',
    footerClass: 'border-t border-slate-800 pt-3 mt-4 text-slate-400 text-xs',
  },
  receipt: {
    id: 'receipt',
    name: 'Receipt',
    label: THEME_CONFIG.receipt.label,
    dot: THEME_CONFIG.receipt.dot,
    containerClass: 'bg-stone-50 border-2 border-dashed border-stone-400 text-stone-900 rounded-none p-6 font-mono',
    headerClass: 'border-b border-dashed border-stone-400 pb-4 mb-4 text-center',
    cardClass: 'bg-transparent border-b border-dotted border-stone-300 py-2',
    textClass: 'text-stone-900',
    mutedTextClass: 'text-stone-600',
    accentClass: 'text-stone-950 font-bold',
    footerClass: 'border-t border-dashed border-stone-400 pt-3 mt-4 text-stone-600 text-xs text-center',
  },
};

export const THEME_LIST: ExportThemeSummary[] = Object.values(EXPORT_THEMES);
