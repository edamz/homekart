import { after, NextRequest, NextResponse } from 'next/server';
import { resetBudgetAlert } from '@/lib/budget';
import { getSupabaseAdmin } from '@/lib/supabase';
import { getPeople, requireApp, requireList, grantCookie } from '@/lib/access';
import { parseEnvKey } from '@/lib/shortcut-auth';

function cleanStaples(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 30);
}

function parseStaples(value: string | undefined): string[] | null {
  if (value === undefined) return null;
  try {
    return cleanStaples(JSON.parse(value));
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const envKey = parseEnvKey(req.nextUrl.searchParams.get('env'));
  const denied = (await requireApp(req)) ?? (await requireList(req, envKey));
  if (denied) return denied;
  const supabase = getSupabaseAdmin();

  const budgetKey = `${envKey}:monthly_budget`;
  const staplesKey = `${envKey}:pinned_staples`;

  const { data, error } = await supabase
    .from('homekart_settings')
    .select('key, value')
    .in('key', [budgetKey, staplesKey, 'mine:is_mine_shared', 'mine:pin']);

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
    // null means never saved, which is different from an emptied list.
    pinned_staples: parseStaples(map.get(staplesKey)),
    is_mine_shared: isMineShared,
    has_mine_pin: minePin.length > 0,
  });
}

export async function POST(req: NextRequest) {
  const denied = await requireApp(req, true);
  if (denied) return denied;
  const supabase = getSupabaseAdmin();

  const body = await req.json();
  const envKey = parseEnvKey(body.env_key);
  if ((await getPeople(req)).length > 0) {
    // Replaced by personal sign-ins.
    delete body.is_mine_shared;
    delete body.mine_pin;
  }
  const changesMineAccess =
    typeof body.is_mine_shared === 'boolean' || typeof body.mine_pin === 'string';
  const envDenied = await requireList(req, changesMineAccess ? 'mine' : envKey, true);
  if (envDenied) return envDenied;

  const newPin = typeof body.mine_pin === 'string' ? body.mine_pin.trim() : null;
  if (newPin && !/^\d{4,6}$/.test(newPin)) {
    return NextResponse.json({ error: 'PIN must be 4 to 6 digits.' }, { status: 400 });
  }

  const budget = Number(body.monthly_budget ?? 0);
  const cleanBudget = Number.isFinite(budget) && budget > 0 ? budget : 0;

  const rows: Array<{ key: string; value: string; updated_at: string }> = [];

  if (body.monthly_budget !== undefined) {
    rows.push({
      key: `${envKey}:monthly_budget`,
      value: String(cleanBudget),
      updated_at: new Date().toISOString(),
    });
  }

  const staples = cleanStaples(body.pinned_staples);
  if (staples) {
    rows.push({
      key: `${envKey}:pinned_staples`,
      value: JSON.stringify(staples),
      updated_at: new Date().toISOString(),
    });
  }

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

  if (rows.length === 0) {
    return NextResponse.json({ error: 'Nothing to save.' }, { status: 400 });
  }

  const { error } = await supabase
    .from('homekart_settings')
    .upsert(rows, { onConflict: 'key' });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (body.monthly_budget !== undefined) after(() => resetBudgetAlert(envKey));

  const res = NextResponse.json({
    ok: true,
    env_key: envKey,
    ...(body.monthly_budget !== undefined ? { monthly_budget: cleanBudget } : {}),
    ...(newPin !== null ? { has_mine_pin: newPin.length > 0 } : {}),
  });
  // Keep the device that set the PIN signed in.
  if (newPin) grantCookie(res, 'mine', newPin);
  return res;
}
