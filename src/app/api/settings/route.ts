import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('homekart_settings')
      .select('value')
      .eq('key', 'monthly_budget')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const budget = data ? Number(data.value) : 0;
    return NextResponse.json({ monthly_budget: isNaN(budget) ? 0 : budget });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawBudget = Number(body?.monthly_budget);
    const cleanBudget = !isNaN(rawBudget) && rawBudget > 0 ? rawBudget : 0;

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from('homekart_settings')
      .upsert(
        {
          key: 'monthly_budget',
          value: String(cleanBudget),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, monthly_budget: cleanBudget });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid request';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

