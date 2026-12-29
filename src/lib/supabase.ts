import { round } from '@/lib/money';
import { createClient } from '@supabase/supabase-js';

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error('Missing Supabase environment variables');
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    // Access checks must never be answered from Next's fetch cache.
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    },
  });
}

export function getMaldivesMonthKey(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Indian/Maldives',
    year: 'numeric',
    month: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  return `${year}-${month}`;
}

export function getMaldivesDateKey(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Indian/Maldives',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

export function parseSmartLine(
  line: string
): { items: string; amount: number } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const cleanNumber = (raw: string): number =>
    round(parseFloat(raw.replace(/,/g, '')));

  const trailingMatch = trimmed.match(
    /^(.*?)(?:[\s:\-–—]+|(?:\s*(?:mvr|rf|usd|\$)))?(\d+(?:,\d{3})*(?:\.\d+)?)(?:\s*(?:mvr|rf|usd|\$)|\s*\/-)?$/i
  );
  if (trailingMatch) {
    const items = trailingMatch[1]
      .replace(/[,\.\s:\-–—]+$/, '')
      .replace(/^(?:mvr|rf|usd|\$)\s*/i, '')
      .trim();
    const amount = cleanNumber(trailingMatch[2]);
    if (items && !isNaN(amount)) return { items, amount };
  }

  const leadingMatch = trimmed.match(
    /^(?:(?:mvr|rf|usd|\$)\s*)?(\d+(?:,\d{3})*(?:\.\d+)?)(?:\s*(?:mvr|rf|usd|\$)|\s*\/-)?[\s:\-–—]+(.+)$/i
  );
  if (leadingMatch) {
    const amount = cleanNumber(leadingMatch[1]);
    const items = leadingMatch[2]
      .replace(/^(?:mvr|rf|usd|\$)\s*/i, '')
      .replace(/[,\.\s]+$/, '')
      .trim();
    if (items && !isNaN(amount)) return { items, amount };
  }

  return null;
}

const PAGE_SIZE = 1000; // Supabase returns at most this many rows per request.

/** Every matching row, however many. The query needs a fixed order. */
export async function fetchAllRows<T>(
  page: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE_SIZE) return rows;
  }
}
