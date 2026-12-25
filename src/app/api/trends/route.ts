import { NextRequest, NextResponse } from 'next/server';
import { fetchAllRows, getSupabaseAdmin, getMaldivesMonthKey } from '@/lib/supabase';
import { denyApp, denyEnv } from '@/lib/access';
import { parseEnvKey } from '@/lib/shortcut-auth';

function getLastSixMonthKeys(anchorMonthKey: string): string[] {
  const [year, month] = anchorMonthKey.split('-').map(Number);
  const keys: string[] = [];
  for (let offset = -5; offset <= 0; offset += 1) {
    const dt = new Date(Date.UTC(year, month - 1 + offset, 1));
    keys.push(
      `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`
    );
  }
  return keys;
}

export async function GET(req: NextRequest) {
  const envKey = parseEnvKey(req.nextUrl.searchParams.get('env'));
  const denied = denyApp(req) ?? (await denyEnv(req, envKey));
  if (denied) return denied;
  const supabase = getSupabaseAdmin();

  const anchorMonth = req.nextUrl.searchParams.get('month') || getMaldivesMonthKey();
  const keys = getLastSixMonthKeys(anchorMonth);

  const loadAmounts = (env: 'mine' | 'spouse', months: string[]) =>
    fetchAllRows((from, to) =>
      supabase
        .from('homekart_entries')
        .select('month_key, amount')
        .eq('env_key', env)
        .is('deleted_at', null)
        .in('month_key', months)
        .order('id', { ascending: true })
        .range(from, to)
    );

  let rows: { month_key: string; amount: number }[];
  let spouseRows: { month_key: string; amount: number }[] | null;
  try {
    // Amee's total goes only to those who can open Adam's list, for the household total.
    [rows, spouseRows] = await Promise.all([
      loadAmounts(envKey, keys),
      envKey === 'mine' ? loadAmounts('spouse', [anchorMonth]) : null,
    ]);
  } catch (err) {
    console.error('Loading trends failed', err);
    return NextResponse.json({ error: 'Could not load trends.' }, { status: 500 });
  }

  const totals: Record<string, { total: number; count: number }> = {};
  for (const key of keys) {
    totals[key] = { total: 0, count: 0 };
  }

  for (const row of rows) {
    const mk = row.month_key;
    if (!totals[mk]) {
      totals[mk] = { total: 0, count: 0 };
    }
    totals[mk].total += Number(row.amount || 0);
    totals[mk].count += 1;
  }

  return NextResponse.json({
    env_key: envKey,
    keys,
    totals,
    spouse_total: spouseRows?.reduce((sum, row) => sum + Number(row.amount || 0), 0) ?? null,
  });
}
