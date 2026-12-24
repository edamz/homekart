import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getMaldivesMonthKey } from '@/lib/supabase';
import { denyApp, denyEnv } from '@/lib/access';
import { parseEnvKey } from '@/lib/shortcut-auth';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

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

  const anchorMonth = req.nextUrl.searchParams.get('month') || getMaldivesMonthKey();
  const keys = getLastSixMonthKeys(anchorMonth);

  const { data, error } = await supabase
    .from('homekart_entries')
    .select('month_key, amount')
    .eq('env_key', envKey)
    .is('deleted_at', null)
    .in('month_key', keys);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const totals: Record<string, { total: number; count: number }> = {};
  for (const key of keys) {
    totals[key] = { total: 0, count: 0 };
  }

  for (const row of data ?? []) {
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
  });
}
