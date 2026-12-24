import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { denyApp, denyEnv, grantCookie } from '@/lib/access';
import { parseEnvKey } from '@/lib/shortcut-auth';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: NextRequest) {
  const envKey = parseEnvKey(req.nextUrl.searchParams.get('env'));
  const denied = denyApp(req) ?? (await denyEnv(req, envKey));
  if (denied) return denied;

  const budgetKey = `${envKey}:monthly_budget`;

  const { data, error } = await supabase
    .from('homekart_settings')
    .select('key, value')
    .in('key', [budgetKey, 'mine:is_mine_shared', 'mine:pin']);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const map = new Map<string, string>();
  for (const row of data ?? []) {
    map.set(row.key, row.value);
  }

  const monthlyBudget = Number(map.get(budgetKey) ?? 0);
  const isMineShared = map.get('mine:is_mine_shared') === 'true';
  const minePin = (map.get('mine:pin') ?? '').trim();

  return NextResponse.json({
    env_key: envKey,
    monthly_budget: Number.isFinite(monthlyBudget) ? monthlyBudget : 0,
    is_mine_shared: isMineShared,
    has_mine_pin: minePin.length > 0,
  });
}

export async function POST(req: NextRequest) {
  const denied = denyApp(req, true);
  if (denied) return denied;

  const body = await req.json();
  const envKey = parseEnvKey(body.env_key);
  const changesMineAccess =
    typeof body.is_mine_shared === 'boolean' || typeof body.mine_pin === 'string';
  const envDenied = await denyEnv(req, changesMineAccess ? 'mine' : envKey);
  if (envDenied) return envDenied;

  const newPin = typeof body.mine_pin === 'string' ? body.mine_pin.trim() : null;
  if (newPin && !/^\d{4,6}$/.test(newPin)) {
    return NextResponse.json({ error: 'PIN must be 4 to 6 digits.' }, { status: 400 });
  }

  const budget = Number(body.monthly_budget ?? 0);
  const cleanBudget = Number.isFinite(budget) && budget > 0 ? budget : 0;

  const rows: Array<{ key: string; value: string; updated_at: string }> = [
    {
      key: `${envKey}:monthly_budget`,
      value: String(cleanBudget),
      updated_at: new Date().toISOString(),
    },
  ];

  if (typeof body.is_mine_shared === 'boolean') {
    rows.push({
      key: 'mine:is_mine_shared',
      value: body.is_mine_shared ? 'true' : 'false',
      updated_at: new Date().toISOString(),
    });
  }

  if (newPin !== null) {
    rows.push({
      key: 'mine:pin',
      value: newPin,
      updated_at: new Date().toISOString(),
    });
  }

  const { error } = await supabase
    .from('homekart_settings')
    .upsert(rows, { onConflict: 'key' });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const res = NextResponse.json({
    ok: true,
    env_key: envKey,
    monthly_budget: cleanBudget,
    ...(newPin !== null ? { has_mine_pin: newPin.length > 0 } : {}),
  });
  // Keep the device that set the PIN signed in.
  if (newPin) grantCookie(res, 'mine', newPin);
  return res;
}
