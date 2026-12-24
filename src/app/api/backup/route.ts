import { NextRequest, NextResponse } from 'next/server';
import { denyApp, denyEnv, safeEqual } from '@/lib/access';
import { parseEnvKey } from '@/lib/shortcut-auth';
import { getMaldivesDateKey, getSupabaseAdmin } from '@/lib/supabase';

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

/** Everything in one list, or in both for the scheduled backup, as CSV. */
export async function GET(req: NextRequest) {
  const givenKey = req.headers.get('x-backup-key');
  const envKey = givenKey === null ? parseEnvKey(req.nextUrl.searchParams.get('env')) : null;

  if (envKey) {
    const denied = denyApp(req) ?? (await denyEnv(req, envKey));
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
  try {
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
      for (const row of data ?? []) {
        lines.push(
          [
            parseEnvKey(row.env_key) === 'spouse' ? 'Amee' : 'Adam',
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
  } catch (err) {
    console.error('Backup failed', err);
    return NextResponse.json({ error: 'Could not create the backup.' }, { status: 500 });
  }

  const name = envKey ? (envKey === 'spouse' ? 'amee-' : 'adam-') : '';
  // The leading mark tells spreadsheet apps the text is UTF-8.
  return new NextResponse(`\uFEFF${lines.join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="homekart-${name}${getMaldivesDateKey()}.csv"`,
      'Cache-Control': 'no-store',
      'X-Entry-Count': String(lines.length - 1),
    },
  });
}
