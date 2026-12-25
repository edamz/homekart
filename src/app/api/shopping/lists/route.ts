import { NextRequest, NextResponse } from 'next/server';
import { HOME_TO_BUY, partnerOf } from '@/lib/people-types';
import { parseEnvKey } from '@/lib/shortcut-auth';
import {
  denyShopping,
  getHomeShopper,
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

/** Makes a list, or when given its id, renames it or changes whether it is kept or shared. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = parseEnvKey(body?.env_key);
  const denied = await denyShopping(req, envKey, true);
  if (denied) return denied;

  if (body?.id === HOME_TO_BUY) {
    return NextResponse.json({ error: 'The Home list stays as it is.' }, { status: 403 });
  }
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 30) : '';
  if (!name) return NextResponse.json({ error: 'Type a list name.' }, { status: 400 });

  try {
    const home = await getHomeShopper(req, envKey);
    const { lists } = await readShopping(envKey, home);
    const renaming = body.id !== undefined;
    const target = lists.find((list) => list.id === body.id);
    if (renaming && !target) return NextResponse.json(GONE, { status: 404 });
    const owner = target?.owner ?? envKey;
    if (body.shared === true && !partnerOf(envKey)) {
      return NextResponse.json({ error: 'Only Adam and Amee can share lists.' }, { status: 403 });
    }
    if (typeof body.shared === 'boolean' && (body.id === MAIN_LIST || owner !== envKey)) {
      return NextResponse.json({ error: 'Only the person who made a list can share it.' }, { status: 403 });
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
    const key = listKey(owner, id);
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
        ...(typeof body.shared === 'boolean' ? { shared: body.shared } : {}),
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
    return NextResponse.json({ ...(await readShopping(envKey, home)), saved_id: id });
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
    const home = await getHomeShopper(req, envKey);
    const state = await readShopping(envKey, home);
    const { items } = state;
    const target = state.lists.find((list) => list.id === body.id);
    if (!target) return NextResponse.json(state);
    if (body.if_empty === true && items.some((item) => item.list === body.id)) {
      return NextResponse.json(state);
    }
    const keys = items
      .filter((item) => item.list === body.id)
      .map((item) => item.key);
    const { error } = await getSupabaseAdmin()
      .from('homekart_settings')
      .delete()
      .in('key', [...keys, listKey(target.owner, body.id)]);
    if (error) throw new Error(error.message);
    return NextResponse.json(await readShopping(envKey, home));
  } catch (err) {
    return shoppingFailed(err);
  }
}
