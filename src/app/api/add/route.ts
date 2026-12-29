import { figure } from '@/lib/money';
import { capitalizeItems } from '@/lib/item-name';
import { after, NextResponse } from 'next/server';
import { alertIfNearBudget } from '@/lib/budget';
import { addByLink, isBudgetKey, readLinkEntry } from '@/lib/budget-link';
import { notifyEnv, notifyHomeEntries } from '@/lib/push';
import { databaseProblem } from '@/lib/problems';
import { resolveShortcut } from '@/lib/shortcut-auth';
import {
  getMaldivesDateKey,
  getMaldivesMonthKey,
  getSupabaseAdmin,
  parseSmartLine,
} from '@/lib/supabase';

async function saveEntry(
  origin: string,
  rawEntry: string | null,
  secret: string | null,
  monthKeyParam?: string | null,
  env?: string | null
) {
  const access = await resolveShortcut(secret, env);
  if ('denied' in access) return access.denied;
  const { envKey, name } = access;

  if (!rawEntry || typeof rawEntry !== 'string') {
    return NextResponse.json({ error: 'Say what was bought and how much.' }, { status: 400 });
  }

  const parsed = parseSmartLine(rawEntry);
  if (!parsed) {
    return NextResponse.json(
      { error: 'Format must end with price, e.g. "Eggs, chicken 210"' },
      { status: 400 }
    );
  }

  parsed.items = capitalizeItems(parsed.items);
  const monthKey = monthKeyParam || getMaldivesMonthKey();
  const today = getMaldivesDateKey();
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('homekart_entries')
    .insert([
      {
        env_key: envKey,
        month_key: monthKey,
        items: parsed.items,
        amount: parsed.amount,
        // The day isn't known when adding to another month.
        entry_date: today.startsWith(monthKey) ? today : null,
      },
    ])
    .select()
    .single();

  if (error) {
    return databaseProblem(error, 'add this');
  }

  // Amee's list never sent these, so it stays quiet.
  if (envKey !== 'spouse') {
    await notifyEnv(
      envKey,
      {
        title: `Added to ${name}'s spending`,
        body: `${parsed.items} — ${figure(parsed.amount)}`,
      },
      origin
    );
  }
  after(() => alertIfNearBudget(envKey, origin));
  after(() =>
    notifyHomeEntries({
      by: envKey,
      envKey,
      monthKey,
      entries: [parsed],
      origin,
      alreadyTold: envKey !== 'spouse',
    })
  );

  return NextResponse.json({
    ok: true,
    message: `Added: ${parsed.items} (${parsed.amount})`,
    entry: data,
  });
}

// Supports reliable GET requests for iPhone Shortcuts on 4G
export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  const entry = searchParams.get('entry');
  const key = searchParams.get('key') || request.headers.get('x-api-key');
  if (isBudgetKey(key)) {
    // Plain words, because the Shortcut shows the answer as it is.
    const { text, status } = await addByLink(key, readLinkEntry(request.url), after, origin).catch(
      (err) => {
        console.error('Adding by a budget link failed', err);
        return { text: 'Not added. Something went wrong, so try again.', status: 500 };
      }
    );
    return new NextResponse(text, {
      status,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  const month = searchParams.get('month');
  return saveEntry(origin, entry, key, month, searchParams.get('env'));
}

// Still supports POST requests as well
export async function POST(request: Request) {
  try {
    const apiKey = request.headers.get('x-api-key');
    const body = await request.json();
    const { origin } = new URL(request.url);
    return saveEntry(origin, body?.entry, apiKey, body?.month_key, body?.env_key ?? body?.env);
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
