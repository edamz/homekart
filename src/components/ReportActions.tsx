'use client';

import React, { useState } from 'react';
import { Copy, Download, MoreHorizontal, Share, Sheet } from 'lucide-react';
import { toPng } from 'html-to-image';
import ColorCircles from '@/components/ColorCircles';
import { reportAsText, type Report } from '@/lib/report';
import { REPORT_THEMES, type ReportThemeKey } from '@/lib/report-themes';
import { saveFile, shareFile } from '@/lib/save-file';
import { useTouch } from '@/lib/use-wide';

const optionRow =
  'w-full min-h-11 flex items-center justify-between gap-3 text-xs font-semibold text-ui-700 disabled:opacity-40';

/** The most dots an iPhone can put in one picture, with some to spare. */
const MAX_PIXELS = 16_000_000;

/** A sharp picture, or a little less so when it is a very long one. */
function pictureOf(card: HTMLElement): Promise<string> {
  const { width, height } = card.getBoundingClientRect();
  const pixelRatio = Math.min(3, Math.sqrt(MAX_PIXELS / Math.max(1, width * height)));
  return toPng(card, { pixelRatio });
}

/** What can be done with a report: its style, a picture, the text and a spreadsheet. */
export default function ReportActions({
  report,
  canShare,
  fileName,
  cardRef,
  makeCsv,
  switches,
  themeKey,
  onSelectTheme,
  ui,
  onError,
}: {
  report: Report | null;
  canShare: boolean;
  /** Without what it ends in. */
  fileName: string;
  /** What the picture is made from. */
  cardRef: React.RefObject<HTMLElement | null>;
  makeCsv: () => string;
  /** What to show in it. */
  switches: Array<{ name: string; on: boolean; onChange: () => void }>;
  themeKey: ReportThemeKey;
  onSelectTheme: (key: ReportThemeKey) => void;
  ui: { btnPrimary: string; toggleOn: string };
  onError: (message: string | null) => void;
}) {
  const [showOptions, setShowOptions] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const onPhone = useTouch();
  const ImageIcon = onPhone ? Share : Download;

  const copy = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(reportAsText(report));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onError('Could not copy to clipboard.');
    }
  };
  const send = async (makeFile: () => Promise<File>, direct: boolean, problem: string) => {
    if (!report) return;
    setBusy(true);
    onError(null);
    try {
      const file = await makeFile();
      if (direct) saveFile(file);
      else await shareFile(file);
    } catch (err) {
      // Closing the share sheet isn't a problem.
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        console.error('Sharing the report failed', err);
        onError(problem);
      }
    } finally {
      setBusy(false);
    }
  };
  const sendImage = (direct: boolean) =>
    send(
      async () => {
        if (!cardRef.current) throw new Error('No report');
        const image = await fetch(await pictureOf(cardRef.current));
        return new File([await image.blob()], `${fileName}.png`, { type: 'image/png' });
      },
      direct,
      'Could not make the picture.'
    );
  const sendSheet = () =>
    send(
      // The mark at the start tells Excel how to read names with accents.
      async () =>
        new File([`\uFEFF${makeCsv()}`], `${fileName}.csv`, {
          type: 'text/csv',
        }),
      !onPhone,
      'Could not make the spreadsheet.'
    );

  return (
    <>
      <div className="flex items-center gap-1.5">
        <ColorCircles
          compact
          label="Style"
          options={(Object.keys(REPORT_THEMES) as ReportThemeKey[]).map((key) => ({
            key,
            name: REPORT_THEMES[key].name,
            className: `${REPORT_THEMES[key].dot} text-white`,
          }))}
          value={themeKey}
          onChange={onSelectTheme}
        />
        <button
          type="button"
          aria-label="Report Options"
          aria-expanded={showOptions}
          onClick={() => setShowOptions((shown) => !shown)}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-ui-300 text-ui-700 hover:bg-ui-100 ${
            showOptions ? 'bg-ui-200' : 'bg-ui-0'
          }`}
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
        {/* On the right, where a thumb reaches. */}
        <button
          type="button"
          onClick={() => sendImage(!onPhone)}
          disabled={busy || !canShare}
          className={`h-11 shrink-0 px-3 rounded-xl ${ui.btnPrimary} disabled:opacity-50 text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-1.5`}
        >
          <ImageIcon className="shrink-0 w-3.5 h-3.5 max-[359px]:hidden" />
          {onPhone ? 'Share Image' : 'Save Image'}
        </button>
      </div>
      {showOptions && (
        <section
          aria-label="Report Options"
          className="divide-y divide-ui-100 rounded-xl border border-ui-200 bg-ui-0 px-3 shadow-sm"
        >
          <button type="button" onClick={copy} disabled={!canShare} className={optionRow}>
            {copied ? 'Copied' : 'Copy Text'}
            <Copy className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={sendSheet}
            disabled={busy || !canShare}
            className={optionRow}
          >
            Spreadsheet
            <Sheet className="w-4 h-4" />
          </button>
          {onPhone && /Android/.test(navigator.userAgent) && (
            <button
              type="button"
              onClick={() => sendImage(true)}
              disabled={busy || !canShare}
              className={optionRow}
            >
              Save Image to Phone
              <Download className="w-4 h-4" />
            </button>
          )}
          {switches.map(({ name, on, onChange }) => (
            <button
              key={name}
              type="button"
              role="switch"
              aria-checked={on}
              onClick={onChange}
              className={optionRow}
            >
              {name}
              <span
                className={`relative w-10 h-6 rounded-full transition ${
                  on ? ui.toggleOn : 'bg-ui-300'
                }`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
                    on ? 'left-5' : 'left-1'
                  }`}
                />
              </span>
            </button>
          ))}
        </section>
      )}
    </>
  );
}
