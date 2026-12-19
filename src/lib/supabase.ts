import { createClient } from '@supabase/supabase-js';

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false },
  });
}

export function parseSmartLine(line: string): { items: string; amount: number } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^(.*?)[\s:-]+(\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const items = match[1].replace(/[,\.\s]+$/, '').trim();
  const amount = parseFloat(match[2]);
  if (!items || isNaN(amount)) return null;
  return { items, amount };
}

export function getMaldivesMonthKey(): string {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Indian/Maldives',
    year: 'numeric',
    month: '2-digit',
  });
  return formatter.format(now);
}
