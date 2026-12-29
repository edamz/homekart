import { NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp, requireList } from '@/lib/access';
import { CATEGORY_BACKUP_LIST, restoreCategories } from '@/lib/category-store';
import { HOME_BACKUP_LIST, restoreHome } from '@/lib/home-backup';
import { backupNames } from '@/lib/people';
import { parseEnvKey } from '@/lib/shortcut-auth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { restoreTrips, TRIP_BACKUP_LIST } from '@/lib/trips';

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

/**
 * Adds entries that are in a backup but no longer in the list, and for an admin,
 * missing months of the home budget. Changes nothing else.
 */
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

  const people = await getPeople(req);
  const names = backupNames(envKey, people);
  const mine = lines.filter((cells) => names.includes(cells[0]));
  const entries = mine.map(toEntry).filter((entry) => entry !== null);
  const unreadable = mine.length - entries.length;

  try {
    const person = await getPerson(req);
    const homeRows =
      person?.role === 'admin' && person.id === envKey
        ? lines.filter((cells) => cells[0] === HOME_BACKUP_LIST)
        : [];
    const supabase = getSupabaseAdmin();
    let missing = 0;
    const addedIds = new Set<string>();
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
        for (const { id } of data ?? []) addedIds.add(id);
      } else {
        const { data, error } = await supabase
          .from('homekart_entries')
          .select('id')
          .in('id', batch.map((entry) => entry.id));
        if (error) throw new Error(error.message);
        missing += batch.length - (data ?? []).length;
      }
    }
    if (body.confirm === true) {
      const categoryRows = lines.filter((cells) => cells[0] === CATEGORY_BACKUP_LIST);
      await restoreCategories(categoryRows, names, envKey, addedIds);
    }
    const home = await restoreHome(homeRows, people, body.confirm === true);
    const trips = await restoreTrips(
      person?.id === envKey ? lines.filter((cells) => cells[0] === TRIP_BACKUP_LIST) : [],
      people,
      envKey,
      body.confirm === true
    );
    return NextResponse.json({
      in_file: mine.length,
      missing,
      unreadable: unreadable + home.unreadable + trips.unreadable,
      home_in_file: homeRows.length,
      home_missing: home.missing,
      trips_in_file: trips.in_file,
      trips_missing: trips.missing,
    });
  } catch (err) {
    console.error('Restore failed', err);
    return NextResponse.json(
      { error: 'Restore stopped part-way. It is safe to try again.' },
      { status: 500 }
    );
  }
}
