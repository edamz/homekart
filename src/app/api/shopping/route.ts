import { NextRequest, NextResponse } from 'next/server';
import { denyApp, denyEnv } from '@/lib/access';
import { parseEnvKey } from '@/lib/shortcut-auth';
import { getSupabaseAdmin } from '@/lib/supabase';

// One list each for Adam and Amee, one row per item so two devices can edit at once.
export const dynamic = 'force-dynamic';

const PREFIX = 'shop:';
const MAX_ITEMS = 200;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

type EnvKey = 'mine' | 'spouse';

/**
 * Where an item may be stored. Items from when the list was shared have no name
 * in their key, and show in both lists until removed.
 */
function itemKeys(envKey: EnvKey, id: string): string[] {
  return [`${PREFIX}${envKey}:${id}`, PREFIX + id];
}

async function denyList(req: NextRequest, envKey: EnvKey, write = false) {
  return denyApp(req, write) ?? (await denyEnv(req, envKey));
}

interface ShoppingItem {
  id: string;
  text: string;
  added: string;
}

async function readItems(envKey: EnvKey): Promise<ShoppingItem[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('key, value')
    .like('key', `${PREFIX}%`);
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((row) => ({ key: row.key, id: row.key.split(':').pop() ?? '', value: row.value }))
    .filter(({ key, id }) => itemKeys(envKey, id).includes(key))
    .map(({ id, value }) => ({ id, ...JSON.parse(value) }))
    .sort((a, b) => a.added.localeCompare(b.added) || a.id.localeCompare(b.id));
}

function failed(err: unknown) {
  console.error('Shopping list failed', err);
  return NextResponse.json({ error: 'Could not update the shopping list.' }, { status: 500 });
}

export async function GET(req: NextRequest) {
  const envKey = parseEnvKey(req.nextUrl.searchParams.get('env'));
  const denied = await denyList(req, envKey);
  if (denied) return denied;
  try {
    return NextResponse.json({ items: await readItems(envKey) });
  } catch (err) {
    return failed(err);
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = parseEnvKey(body?.env_key);
  const denied = await denyList(req, envKey, true);
  if (denied) return denied;
  const texts: string[] = (Array.isArray(body?.items) ? body.items : [])
    .filter((item: unknown): item is string => typeof item === 'string')
    .map((item: string) => item.trim().slice(0, 80))
    .filter(Boolean);
  if (texts.length === 0) {
    return NextResponse.json({ error: 'Nothing to add.' }, { status: 400 });
  }

  try {
    const existing = await readItems(envKey);
    const known = new Set(existing.map((item) => item.text.toLowerCase()));
    const now = Date.now();
    const rows: Array<{ key: string; value: string; updated_at: string }> = [];
    for (const text of texts) {
      if (known.has(text.toLowerCase())) continue;
      known.add(text.toLowerCase());
      const added = new Date(now + rows.length).toISOString();
      rows.push({
        key: `${PREFIX}${envKey}:${crypto.randomUUID()}`,
        value: JSON.stringify({ text, added }),
        updated_at: added,
      });
    }
    if (existing.length + rows.length > MAX_ITEMS) {
      return NextResponse.json({ error: 'The shopping list is full.' }, { status: 400 });
    }
    if (rows.length > 0) {
      const { error } = await getSupabaseAdmin().from('homekart_settings').insert(rows);
      if (error) throw new Error(error.message);
    }
    return NextResponse.json({ items: await readItems(envKey) });
  } catch (err) {
    return failed(err);
  }
}

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = parseEnvKey(body?.env_key);
  const denied = await denyList(req, envKey, true);
  if (denied) return denied;
  const id = typeof body?.id === 'string' && UUID.test(body.id) ? body.id : null;
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 80) : '';
  if (!id || !text) return NextResponse.json({ error: 'Type an item name.' }, { status: 400 });

  try {
    const items = await readItems(envKey);
    const item = items.find((other) => other.id === id);
    if (!item) {
      return NextResponse.json({ error: 'That item was already removed.' }, { status: 404 });
    }
    if (items.some((other) => other.id !== id && other.text.toLowerCase() === text.toLowerCase())) {
      return NextResponse.json({ error: `${text} is already on the list.` }, { status: 409 });
    }
    const { error } = await getSupabaseAdmin()
      .from('homekart_settings')
      .update({
        value: JSON.stringify({ text, added: item.added }),
        updated_at: new Date().toISOString(),
      })
      .in('key', itemKeys(envKey, id));
    if (error) throw new Error(error.message);
    return NextResponse.json({ items: await readItems(envKey) });
  } catch (err) {
    return failed(err);
  }
}

export async function DELETE(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = parseEnvKey(body?.env_key);
  const denied = await denyList(req, envKey, true);
  if (denied) return denied;
  const ids: string[] = (Array.isArray(body?.ids) ? body.ids : []).filter(
    (id: unknown) => typeof id === 'string' && UUID.test(id)
  );
  if (ids.length === 0) return NextResponse.json({ error: 'Nothing to remove.' }, { status: 400 });

  try {
    const { error } = await getSupabaseAdmin()
      .from('homekart_settings')
      .delete()
      .in('key', ids.slice(0, MAX_ITEMS).flatMap((id) => itemKeys(envKey, id)));
    if (error) throw new Error(error.message);
    return NextResponse.json({ items: await readItems(envKey) });
  } catch (err) {
    return failed(err);
  }
}
