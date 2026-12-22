import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface EntryRecord {
  id: string;
  title: string;
  amount: number;
  category: string;
  created_at: string;
  deleted_at: string | null;
}

// Replace with your Supabase client query in production
const memoryStore: EntryRecord[] = [];

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const includeDeleted = searchParams.get('includeDeleted') === 'true';

  const items = includeDeleted
    ? [...memoryStore]
    : memoryStore.filter((item) => item.deleted_at === null);

  items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return NextResponse.json({ entries: items }, { headers: NO_STORE_HEADERS });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const baseTime = Date.now();

  // Support both single item and bulk insert with staggered timestamps
  const incoming: Array<{ title: string; amount: number; category?: string }> = Array.isArray(body.items)
    ? body.items
    : [body];

  const created: EntryRecord[] = incoming.map((item, idx) => ({
    id: crypto.randomUUID(),
    title: String(item.title || '').trim(),
    amount: Number(item.amount || 0),
    category: String(item.category || 'General'),
    // Stagger by 1000ms per item to preserve original paste order
    created_at: new Date(baseTime - idx * 1000).toISOString(),
    deleted_at: null,
  }));

  memoryStore.unshift(...created);

  return NextResponse.json(
    { created, entries: memoryStore.filter((e) => e.deleted_at === null) },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const { id, action } = body as { id: string; action: 'restore' | 'update'; title?: string; amount?: number };

  const target = memoryStore.find((item) => item.id === id);
  if (!target) {
    return NextResponse.json({ error: 'Entry not found' }, { status: 404, headers: NO_STORE_HEADERS });
  }

  if (action === 'restore') {
    target.deleted_at = null;
  } else if (action === 'update') {
    if (typeof body.title === 'string') target.title = body.title.trim();
    if (typeof body.amount === 'number') target.amount = body.amount;
  }

  return NextResponse.json({ entry: target }, { headers: NO_STORE_HEADERS });
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');

  if (!id) {
    return NextResponse.json({ error: 'Missing entry id' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const target = memoryStore.find((item) => item.id === id);
  if (!target) {
    return NextResponse.json({ error: 'Entry not found' }, { status: 404, headers: NO_STORE_HEADERS });
  }

  // Soft-delete by setting deleted_at timestamp
  target.deleted_at = new Date().toISOString();

  return NextResponse.json({ deleted: target }, { headers: NO_STORE_HEADERS });
}
