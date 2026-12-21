export type ExportTheme = 'emerald' | 'classic' | 'midnight' | 'receipt';

export interface ThemeStyle {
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

export const THEME_CONFIG: Record<ExportTheme, ThemeStyle> = {
  emerald: {
    label: 'Emerald',
    dot: 'bg-emerald-500',
    frame: 'bg-slate-200 p-2.5 sm:p-3 rounded-2xl',
    wrapper: 'w-full bg-white border-2 border-slate-900 rounded-xl shadow-md overflow-hidden',
    banner:
      'bg-slate-900 text-white px-4 py-3 flex items-center justify-between border-b-2 border-emerald-500',
    brand: 'text-base font-black tracking-widest text-emerald-400',
    month: 'text-xs font-semibold text-slate-200 text-right',
    theadRow: 'bg-emerald-700 text-white font-bold uppercase tracking-wider text-[11px]',
    thCell: 'border-b border-emerald-800',
    rowEven: 'bg-white',
    rowOdd: 'bg-slate-50',
    tdIndex:
      'border-b border-r border-slate-200 py-1.5 px-2 text-center font-semibold text-slate-500 tabular-nums',
    tdItem:
      'border-b border-r border-slate-200 py-1.5 px-2.5 text-slate-900 font-medium leading-snug',
    tdAmount:
      'border-b border-slate-200 py-1.5 px-2.5 text-right font-semibold text-slate-900 tabular-nums',
    footerRow: 'bg-slate-900 text-white font-extrabold text-sm',
    footerLabel: 'py-2.5 px-3 text-left tracking-wide uppercase text-emerald-400',
    footerAmount: 'py-2.5 px-2.5 text-right tabular-nums text-white',
  },
  classic: {
    label: 'Classic',
    dot: 'bg-slate-800',
    frame: 'bg-slate-200 p-2.5 sm:p-3 rounded-2xl',
    wrapper: 'w-full bg-white border-2 border-slate-900 rounded-xl shadow-md overflow-hidden',
    banner:
      'bg-white text-slate-900 px-4 py-3 flex items-center justify-between border-b-2 border-slate-900',
    brand: 'text-base font-black tracking-widest text-slate-900',
    month: 'text-xs font-bold text-slate-600 text-right',
    theadRow:
      'bg-slate-100 text-slate-800 font-bold uppercase tracking-wider text-[11px]',
    thCell: 'border-b-2 border-slate-900',
    rowEven: 'bg-white',
    rowOdd: 'bg-slate-50/70',
    tdIndex:
      'border-b border-r border-slate-300 py-1.5 px-2 text-center font-semibold text-slate-500 tabular-nums',
    tdItem:
      'border-b border-r border-slate-300 py-1.5 px-2.5 text-slate-900 font-medium leading-snug',
    tdAmount:
      'border-b border-slate-300 py-1.5 px-2.5 text-right font-semibold text-slate-900 tabular-nums',
    footerRow: 'bg-slate-100 text-slate-900 font-extrabold text-sm border-t-2 border-slate-900',
    footerLabel: 'py-2.5 px-3 text-left tracking-wide uppercase text-slate-900',
    footerAmount: 'py-2.5 px-2.5 text-right tabular-nums text-slate-900',
  },
  midnight: {
    label: 'Midnight',
    dot: 'bg-indigo-500',
    frame: 'bg-slate-900 p-2.5 sm:p-3 rounded-2xl',
    wrapper: 'w-full bg-slate-950 border border-slate-700 rounded-xl shadow-md overflow-hidden',
    banner:
      'bg-slate-900 text-white px-4 py-3 flex items-center justify-between border-b border-slate-800',
    brand: 'text-base font-black tracking-widest text-emerald-400',
    month: 'text-xs font-semibold text-slate-400 text-right',
    theadRow:
      'bg-slate-900/90 text-slate-400 font-bold uppercase tracking-wider text-[11px]',
    thCell: 'border-b border-slate-800',
    rowEven: 'bg-slate-950',
    rowOdd: 'bg-slate-900/50',
    tdIndex:
      'border-b border-r border-slate-800 py-1.5 px-2 text-center font-semibold text-slate-500 tabular-nums',
    tdItem:
      'border-b border-r border-slate-800 py-1.5 px-2.5 text-slate-200 font-medium leading-snug',
    tdAmount:
      'border-b border-slate-800 py-1.5 px-2.5 text-right font-semibold text-white tabular-nums',
    footerRow: 'bg-emerald-950/90 text-white font-extrabold text-sm border-t border-emerald-700',
    footerLabel: 'py-2.5 px-3 text-left tracking-wide uppercase text-emerald-400',
    footerAmount: 'py-2.5 px-2.5 text-right tabular-nums text-emerald-300',
  },
  receipt: {
    label: 'Receipt',
    dot: 'bg-amber-600',
    frame: 'bg-[#e7e0d2] p-2.5 sm:p-3 rounded-2xl',
    wrapper:
      'w-full bg-[#fdfbf7] border-2 border-stone-800 rounded-xl shadow-md overflow-hidden font-mono',
    banner:
      'bg-[#f5efe4] text-stone-900 px-4 py-3 flex items-center justify-between border-b-2 border-dashed border-stone-400',
    brand: 'text-base font-black tracking-widest text-stone-900',
    month: 'text-xs font-bold text-stone-600 text-right',
    theadRow:
      'bg-[#f5efe4] text-stone-600 font-bold uppercase tracking-wider text-[11px]',
    thCell: 'border-b border-dashed border-stone-400',
    rowEven: 'bg-[#fdfbf7]',
    rowOdd: 'bg-[#f8f4ec]',
    tdIndex:
      'border-b border-r border-dashed border-stone-300 py-1.5 px-2 text-center text-stone-500 tabular-nums',
    tdItem:
      'border-b border-r border-dashed border-stone-300 py-1.5 px-2.5 text-stone-900 leading-snug',
    tdAmount:
      'border-b border-dashed border-stone-300 py-1.5 px-2.5 text-right font-bold text-stone-900 tabular-nums',
    footerRow:
      'bg-[#f5efe4] text-stone-900 font-extrabold text-sm border-t-2 border-dashed border-stone-500',
    footerLabel: 'py-2.5 px-3 text-left tracking-wide uppercase text-stone-900',
    footerAmount: 'py-2.5 px-2.5 text-right tabular-nums text-stone-900',
  },
};

