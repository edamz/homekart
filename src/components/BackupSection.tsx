'use client';

import React, { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';

interface BackupSectionProps {
  /** Inside a settings row, which already has a title. */
  inRow?: boolean;
  /** What the file has, when that is more than one budget. */
  about?: string;
  envKey: string;
  name: string;
  /** The admin's own backup also holds the home budget. */
  withHome: boolean;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onRestored: () => void;
}

const entryCount = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;
const tripCount = (count: number) =>
  `${count} short-term budget ${count === 1 ? 'record' : 'records'}`;
const homeCount = (count: number) => `${count} home budget ${count === 1 ? 'record' : 'records'}`;

export default function BackupSection({
  inRow = false,
  about,
  envKey,
  name,
  withHome,
  apiFetch,
  onRestored,
}: BackupSectionProps) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const readyRef = useRef<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [restore, setRestore] = useState<{ csv: string; missing: number; others: number } | null>(
    null
  );

  const sendBackup = async (csv: string, confirm: boolean) => {
    setBusy(true);
    setMessage(null);
    setRestore(null);
    try {
      const res = await apiFetch('/api/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env_key: envKey, csv, confirm }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setMessage(json?.error || 'Could not read that file.');
        return;
      }
      const skipped = json.unreadable > 0 ? ` ${json.unreadable} damaged rows were skipped.` : '';
      const home: number = json.home_missing ?? 0;
      const trips: number = json.trips_missing ?? 0;
      const others = home + trips;
      const found = [
        ...(json.missing > 0 || others === 0 ? [entryCount(json.missing)] : []),
        ...(home > 0
          ? [withHome ? homeCount(home) : `bills of ${home === 1 ? '1 month' : `${home} months`}`]
          : []),
        ...(trips > 0 ? [tripCount(trips)] : []),
      ].join(', ');
      if (confirm) {
        setMessage(`Restored ${found}.${skipped}`);
        onRestored();
      } else if (json.in_file === 0 && !json.home_in_file && !json.trips_in_file) {
        setMessage(`That file has no spending for ${name}.`);
      } else if (json.missing === 0 && others === 0) {
        setMessage(
          `Nothing is missing for ${name}${withHome && json.home_in_file ? ' or the home budget' : ''}.${skipped}`
        );
      } else {
        setRestore({ csv, missing: json.missing, others });
        setMessage(
          others === 0
            ? `${json.missing} of ${json.in_file} items in this file are missing for ${name}. Restoring adds them back and changes nothing else.${skipped}`
            : `Missing from the app: ${found}. Restoring adds them back and changes nothing else.${skipped}`
        );
      }
    } catch {
      setMessage('Could not restore. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setMessage(null);
    setRestore(null);
    try {
      let file = readyRef.current;
      readyRef.current = null;
      if (!file) {
        const res = await apiFetch(`/api/backup?env=${envKey}`, { cache: 'no-store' });
        if (!res.ok) throw new Error('Backup failed');
        const fileName =
          res.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ??
          'homekart-backup.csv';
        file = new File([await res.blob()], fileName, { type: 'text/csv' });
      }

      // Phones get the share sheet, which includes Drive and Files.
      const onPhone = window.matchMedia('(pointer: coarse)').matches;
      if (onPhone && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
        } catch (err) {
          const reason = err instanceof DOMException ? err.name : '';
          if (reason === 'AbortError') return;
          if (reason !== 'NotAllowedError') throw err;
          // The download outlasted the tap, so sharing needs a fresh one.
          readyRef.current = file;
          setMessage('Your backup is ready. Tap again to save it.');
        }
        return;
      }

      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      console.error('Backup failed', err);
      setMessage('Could not create the backup. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={inRow ? '' : 'pt-2 border-t border-ui-100'}>
      {!inRow && <span className="block text-xs font-bold text-ui-700">Backup ({name})</span>}
      <p className="text-[11px] text-ui-500 mb-2">
        {about ??
          `Every month in one file that opens in Google Sheets or Excel${
            withHome ? ', with the home collection, budgets and bills' : ''
          }.`}
      </p>
      <button
        type="button"
        onClick={save}
        disabled={busy}
        className="w-full py-2 px-3 rounded-xl border border-ui-300 disabled:opacity-50 text-xs font-semibold text-ui-700 hover:bg-ui-50 flex items-center justify-center gap-1.5"
      >
        <Download className="w-3.5 h-3.5" />
        {busy ? 'Working...' : 'Back Up Everything'}
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        aria-label="Backup file"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) sendBackup(await file.text(), false);
        }}
      />
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={busy}
        className="w-full mt-1.5 py-2 px-3 rounded-xl border border-ui-300 disabled:opacity-50 text-xs font-semibold text-ui-700 hover:bg-ui-50 flex items-center justify-center gap-1.5"
      >
        <Upload className="w-3.5 h-3.5" />
        Restore From Backup
      </button>
      {message && (
        <p role="status" className="mt-1.5 text-xs font-semibold text-ui-700">
          {message}
        </p>
      )}
      {restore && (
        <button
          type="button"
          onClick={() => sendBackup(restore.csv, true)}
          className="w-full mt-1.5 py-2 px-3 rounded-xl bg-slate-900 dark:bg-slate-600 text-white text-xs font-semibold"
        >
          {restore.others > 0
            ? 'Restore What Is Missing'
            : `Restore ${restore.missing} ${restore.missing === 1 ? 'Item' : 'Items'}`}
        </button>
      )}
    </div>
  );
}
