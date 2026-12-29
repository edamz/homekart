import { NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp, requireList, safeEqual } from '@/lib/access';
import { categoryBackupRows } from '@/lib/category-store';
import { homeBackupRows } from '@/lib/home-backup';
import { backupNames } from '@/lib/people';
import { parseEnvKey } from '@/lib/shortcut-auth';
import { getMaldivesDateKey, getSupabaseAdmin } from '@/lib/supabase';
import { tripBackupRows } from '@/lib/trips';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 1000; // Supabase returns at most this many rows per request.
const MIN_KEY_LENGTH = 20;
const COLUMNS = ['List', 'Month', 'Date', 'Items', 'Amount', 'Added', 'Deleted', 'ID'];

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  // Stop spreadsheets from running typed text as a formula.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Every entry in one list, or in all of them for the scheduled backup, as CSV. */
export async function GET(req: NextRequest) {
  const givenKey = req.headers.get('x-backup-key');
  const envKey = givenKey === null ? parseEnvKey(req.nextUrl.searchParams.get('env')) : null;

  if (envKey) {
    const denied = (await requireApp(req)) ?? (await requireList(req, envKey));
    if (denied) return denied;
  } else {
    const expected = (process.env.BACKUP_API_SECRET ?? '').trim();
    if (expected.length < MIN_KEY_LENGTH) {
      return NextResponse.json(
        { error: `Set BACKUP_API_SECRET to at least ${MIN_KEY_LENGTH} characters, then redeploy.` },
        { status: 503 }
      );
    }
    if (!safeEqual((givenKey ?? '').trim(), expected)) {
      return NextResponse.json({ error: 'Wrong backup key.' }, { status: 401 });
    }
  }

  const lines = [COLUMNS.join(',')];
  let name = '';
  let entryCount = 0;
  const ids = new Map<string, string[]>();
  try {
    const people = await getPeople(req);
    if (envKey) name = `${backupNames(envKey, people)[0].toLowerCase().replace(/[^a-z0-9]+/g, '-')}-`;
    const supabase = getSupabaseAdmin();
    for (let from = 0; ; from += PAGE_SIZE) {
      let query = supabase
        .from('homekart_entries')
        .select('id, env_key, month_key, items, amount, entry_date, deleted_at, created_at')
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);
      if (envKey) query = query.eq('env_key', envKey);

      const { data, error } = await query;
      if (error) throw new Error(error.message);
      entryCount += (data ?? []).length;
      for (const row of data ?? []) {
        const listed = ids.get(row.env_key);
        if (listed) listed.push(row.id);
        else ids.set(row.env_key, [row.id]);
        lines.push(
          [
            backupNames(row.env_key, people)[0],
            row.month_key,
            row.entry_date,
            row.items,
            Number(row.amount),
            row.created_at,
            row.deleted_at,
            row.id,
          ]
            .map(csvCell)
            .join(',')
        );
      }
      if ((data ?? []).length < PAGE_SIZE) break;
    }
    const lists = envKey
      ? [envKey]
      : [
          ...new Set([
            ...ids.keys(),
            ...people.flatMap(({ id, budgets }) => [id, ...(budgets ?? []).map((one) => one.id)]),
          ]),
        ];
    for (const row of await categoryBackupRows(ids, lists, people)) {
      lines.push(row.map(csvCell).join(','));
    }
    // The home budget goes with the scheduled backup, and with an admin's own.
    const person = envKey ? await getPerson(req) : null;
    if (!envKey || (person?.role === 'admin' && person.id === envKey)) {
      for (const row of await homeBackupRows(people)) lines.push(row.map(csvCell).join(','));
    }
    // Short-term budgets go with the backup of each person who is in them.
    if (!envKey || person?.id === envKey) {
      for (const row of await tripBackupRows(people, envKey)) {
        lines.push(row.map(csvCell).join(','));
      }
    }
  } catch (err) {
    console.error('Backup failed', err);
    return NextResponse.json({ error: 'Could not create the backup.' }, { status: 500 });
  }

  // The leading mark tells spreadsheet apps the text is UTF-8.
  return new NextResponse(`\uFEFF${lines.join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="homekart-${name}${getMaldivesDateKey()}.csv"`,
      'Cache-Control': 'no-store',
      'X-Entry-Count': String(entryCount),
    },
  });
}
