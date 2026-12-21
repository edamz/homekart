'use client';

import React, { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Share, Palette } from 'lucide-react';
import { ExportTheme, THEME_CONFIG } from '@/lib/themes';

interface Entry {
  id: string;
  items: string;
  amount: number;
}

interface ExportTabProps {
  entries: Entry[];
  monthKey: string;
  totalAmount: number;
  exportTheme: ExportTheme;
  onSelectTheme: (theme: ExportTheme) => void;
  formatMonthLabel: (key: string) => string;
}

export default function ExportTab({
  entries,
  monthKey,
  totalAmount,
  exportTheme,
  onSelectTheme,
  formatMonthLabel,
}: ExportTabProps) {
  const [isExporting, setIsExporting] = useState(false);
  const exportCardRef = useRef<HTMLDivElement>(null);
  const t = THEME_CONFIG[exportTheme];

  const handleShareOrDownloadImage = async () => {
    if (!exportCardRef.current) return;
    setIsExporting(true);

    try {
      const dataUrl = await toPng(exportCardRef.current, { pixelRatio: 3 });
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const fileName = `HomeKart-${monthKey}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `HomeKart — ${formatMonthLabel(monthKey)}`,
        });
      } else {
        const link = document.createElement('a');
        link.download = fileName;
        link.href = dataUrl;
        link.click();
      }
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <main className="flex-1 px-2.5 pt-3">
      <div className="mb-3 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5 px-1">
          <Palette className="w-3.5 h-3.5 text-emerald-600" />
          Export Theme
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {(Object.keys(THEME_CONFIG) as ExportTheme[]).map((themeKey) => {
            const active = exportTheme === themeKey;
            const cfg = THEME_CONFIG[themeKey];
            return (
              <button
                key={themeKey}
                type="button"
                onClick={() => onSelectTheme(themeKey)}
                className={`flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-lg text-xs font-semibold border transition ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${cfg.dot}`} />
                <span className="truncate">{cfg.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <button
        onClick={handleShareOrDownloadImage}
        disabled={isExporting || entries.length === 0}
        className="w-full mb-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold py-3 px-4 rounded-xl shadow-md flex items-center justify-center gap-2 active:scale-[0.99] transition"
      >
        <Share className="w-4 h-4" />
        {isExporting ? 'Generating Image...' : 'Save to iPhone Photos / Share'}
      </button>

      <div ref={exportCardRef} className={`w-full ${t.frame}`}>
        <div className={t.wrapper}>
          <div className={t.banner}>
            <div className={t.brand}>HOMEKART</div>
            <div className={`${t.month} uppercase tracking-wide`}>
              {formatMonthLabel(monthKey)}
            </div>
          </div>

          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className={t.theadRow}>
                <th className={`${t.thCell} py-2 px-2 text-center w-9`}>#</th>
                <th className={`${t.thCell} py-2 px-2.5 text-left`}>Items</th>
                <th className={`${t.thCell} py-2 px-2.5 text-right w-20`}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => (
                <tr
                  key={entry.id}
                  className={index % 2 === 0 ? t.rowEven : t.rowOdd}
                >
                  <td className={t.tdIndex}>{index + 1}</td>
                  <td className={t.tdItem}>{entry.items}</td>
                  <td className={t.tdAmount}>{entry.amount.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={t.footerRow}>
                <td colSpan={2} className={t.footerLabel}>
                  Total
                </td>
                <td className={t.footerAmount}>{totalAmount.toLocaleString()}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </main>
  );
}
