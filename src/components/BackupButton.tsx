'use client';

import React, { useRef, useState } from 'react';
import { Download } from 'lucide-react';

interface BackupButtonProps {
  envKey: 'mine' | 'spouse';
  name: string;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

export default function BackupButton({ envKey, name, apiFetch }: BackupButtonProps) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const readyRef = useRef<File | null>(null);

  const save = async () => {
    setBusy(true);
    setMessage(null);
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
        {busy ? 'Preparing...' : 'Back Up Everything'}
      </button>
      {message && (
        <p role="status" className="mt-1.5 text-xs font-semibold text-slate-700">
          {message}
        </p>
      )}
    </div>
  );
}
