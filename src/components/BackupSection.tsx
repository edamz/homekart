'use client';

import React, { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';

interface BackupSectionProps {
  envKey: 'mine' | 'spouse';
  name: string;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onRestored: () => void;
}

export default function BackupSection({
  envKey,
  name,
  apiFetch,
  onRestored,
}: BackupSectionProps) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const readyRef = useRef<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [restore, setRestore] = useState<{ csv: string; missing: number } | null>(null);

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
      const skipped =
        json.unreadable > 0 ? ` ${json.unreadable} damaged rows were skipped.` : '';
      if (confirm) {
        setMessage(`Restored ${json.missing} ${json.missing === 1 ? 'entry' : 'entries'}.${skipped}`);
        onRestored();
      } else if (json.in_file === 0) {
        setMessage(`That file has no entries from ${name}'s list.`);
      } else if (json.missing === 0) {
        setMessage(`Nothing is missing from ${name}'s list.${skipped}`);
      } else {
        setRestore({ csv, missing: json.missing });
        setMessage(
          `${json.missing} of ${json.in_file} entries in this file are missing from ${name}'s list. Restoring adds them back and changes nothing else.${skipped}`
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
    <div className="pt-2 border-t border-slate-100">
      <span className="block text-xs font-bold text-slate-700">Backup ({name})</span>
      <p className="text-[11px] text-slate-500 mb-2">
        Every month in one file that opens in Google Sheets or Excel.
      </p>
      <button
        type="button"
        onClick={save}
        disabled={busy}
        className="w-full py-2 px-3 rounded-xl border border-slate-300 disabled:opacity-50 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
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
        className="w-full mt-1.5 py-2 px-3 rounded-xl border border-slate-300 disabled:opacity-50 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
      >
        <Upload className="w-3.5 h-3.5" />
        Restore From Backup
      </button>
      {message && (
        <p role="status" className="mt-1.5 text-xs font-semibold text-slate-700">
          {message}
        </p>
      )}
      {restore && (
        <button
          type="button"
          onClick={() => sendBackup(restore.csv, true)}
          className="w-full mt-1.5 py-2 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold"
        >
          Restore {restore.missing} {restore.missing === 1 ? 'Entry' : 'Entries'}
        </button>
      )}
    </div>
  );
}
