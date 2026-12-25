import { NextRequest, NextResponse } from 'next/server';
import { getPeople, requireApp, requireList } from '@/lib/access';
import { backupNames } from '@/lib/people';
import { parseEnvKey } from '@/lib/shortcut-auth';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const HEADER = 'List,Month,Date,Items,Amount,Added,Deleted,ID';
const BATCH = 200;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      rows.push([...row, cell]);
      row = [];
      cell = '';
    } else if (char !== '\r') cell += char;
  }
  if (cell || row.length > 0) rows.push([...row, cell]);
  return rows;
}

function parseTime(value: string): string | null | undefined {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : value;
}

function toEntry(cells: string[]) {
  const [, month_key, date, rawItems = '', rawAmount = '', added = '', deleted = '', id = ''] =
    cells;
  // Undo the mark the backup adds to stop text running as a formula.
  const items = rawItems.replace(/^'(?=[=+\-@\t\r])/, '').trim();
  const amount = Number(rawAmount);
  const created_at = parseTime(added);
  const deleted_at = parseTime(deleted);
  const valid =
    UUID.test(id) &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(month_key ?? '') &&
    (!date || (/^\d{4}-\d{2}-\d{2}$/.test(date) && parseTime(date) !== undefined)) &&
    items !== '' &&
    rawAmount.trim() !== '' &&
    Number.isFinite(amount) &&
    created_at &&
    deleted_at !== undefined;
  return valid
    ? { id: id.toLowerCase(), month_key, entry_date: date || null, items, amount, created_at, deleted_at }
    : null;
}

/** Adds entries that are in a backup but no longer in the list. Changes nothing else. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = parseEnvKey(body?.env_key);
  const denied = (await requireApp(req, true)) ?? (await requireList(req, envKey, true));
  if (denied) return denied;

  const text = typeof body?.csv === 'string' ? body.csv.replace(/^\uFEFF/, '') : '';
  const [header, ...lines] = parseCsv(text);
  if (header?.join(',') !== HEADER) {
    return NextResponse.json({ error: "This isn't a HomeKart backup file." }, { status: 400 });
  }

  const names = backupNames(envKey, await getPeople(req));
  const mine = lines.filter((cells) => names.includes(cells[0]));
  const entries = mine.map(toEntry).filter((entry) => entry !== null);
  const unreadable = mine.length - entries.length;

  try {
    const supabase = getSupabaseAdmin();
    let missing = 0;
    for (let i = 0; i < entries.length; i += BATCH) {
      const batch = entries.slice(i, i + BATCH);
      if (body.confirm === true) {
        const { data, error } = await supabase
          .from('homekart_entries')
          .upsert(
            batch.map((entry) => ({ ...entry, env_key: envKey })),
            { onConflict: 'id', ignoreDuplicates: true }
          )
          .select('id');
        if (error) throw new Error(error.message);
        missing += (data ?? []).length;
      } else {
        const { data, error } = await supabase
          .from('homekart_entries')
          .select('id')
          .in('id', batch.map((entry) => entry.id));
        if (error) throw new Error(error.message);
        missing += batch.length - (data ?? []).length;
      }
    }
    return NextResponse.json({ in_file: mine.length, missing, unreadable });
  } catch (err) {
    console.error('Restore failed', err);
    return NextResponse.json(
      { error: 'Restore stopped part-way. It is safe to try again.' },
      { status: 500 }
    );
  }
}
