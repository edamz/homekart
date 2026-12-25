import { NextRequest, NextResponse } from 'next/server';
import { parseEnvKey } from '@/lib/shortcut-auth';
import {
  denyShopping,
  itemKeys,
  listKey,
  MAIN_LIST,
  readShopping,
  shoppingFailed,
  UUID,
} from '@/lib/shopping';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const MAX_LISTS = 20;
const GONE = { error: 'That list was already deleted.' };

/** Makes a list, or when given its id, renames it or changes whether it is kept. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = parseEnvKey(body?.env_key);
  const denied = await denyShopping(req, envKey, true);
  if (denied) return denied;

  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 30) : '';
  if (!name) return NextResponse.json({ error: 'Type a list name.' }, { status: 400 });

  try {
    const { lists } = await readShopping(envKey);
    const renaming = body.id !== undefined;
    if (renaming && !lists.some((list) => list.id === body.id)) {
      return NextResponse.json(GONE, { status: 404 });
    }
    if (lists.some((l) => l.id !== body.id && l.name.toLowerCase() === name.toLowerCase())) {
      return NextResponse.json({ error: `There is already a list called ${name}.` }, { status: 409 });
    }
    if (!renaming && lists.length >= MAX_LISTS) {
      return NextResponse.json({ error: 'You have too many lists.' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const now = new Date().toISOString();
    const id: string = renaming ? body.id : crypto.randomUUID();
    const key = listKey(envKey, id);
    if (renaming) {
      const { data, error } = await supabase
        .from('homekart_settings')
        .select('value')
        .eq('key', key)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data && id !== MAIN_LIST) return NextResponse.json(GONE, { status: 404 });
      const value = JSON.stringify({
        added: now,
        ...(data ? JSON.parse(data.value) : {}),
        name,
        ...(typeof body.keep === 'boolean' ? { keep: body.keep } : {}),
      });
      const table = supabase.from('homekart_settings');
      const { error: saveError } = data
        ? await table.update({ value, updated_at: now }).eq('key', key)
        : await table.upsert({ key, value, updated_at: now }, { onConflict: 'key' });
      if (saveError) throw new Error(saveError.message);
    } else {
      const { error } = await supabase
        .from('homekart_settings')
        .insert({ key, value: JSON.stringify({ name, added: now }), updated_at: now });
      if (error) throw new Error(error.message);
    }
    return NextResponse.json({ ...(await readShopping(envKey)), saved_id: id });
  } catch (err) {
    return shoppingFailed(err);
  }
}

/** Deletes a list and everything on it, or with `if_empty`, only a list with nothing left. */
export async function DELETE(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = parseEnvKey(body?.env_key);
  const denied = await denyShopping(req, envKey, true);
  if (denied) return denied;
  if (typeof body?.id !== 'string' || !UUID.test(body.id)) {
    return NextResponse.json({ error: 'That list cannot be deleted.' }, { status: 400 });
  }

  try {
    const state = await readShopping(envKey);
    const { items } = state;
    if (body.if_empty === true && items.some((item) => item.list === body.id)) {
      return NextResponse.json(state);
    }
    const keys = items
      .filter((item) => item.list === body.id)
      .flatMap((item) => itemKeys(envKey, item.id));
    const { error } = await getSupabaseAdmin()
      .from('homekart_settings')
      .delete()
      .in('key', [...keys, listKey(envKey, body.id)]);
    if (error) throw new Error(error.message);
    return NextResponse.json(await readShopping(envKey));
  } catch (err) {
    return shoppingFailed(err);
  }
}
