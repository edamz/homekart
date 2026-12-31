import { after, NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp, requireList } from '@/lib/access';
import { isPreset, usedBy, withCategory } from '@/lib/categories';
import { categoriesNow, countUses, saveBudgetCategories } from '@/lib/category-store';
import { resetLimitAlerts } from '@/lib/limit-alerts';
import { budgetRole } from '@/lib/people';
import { parseEnvKey } from '@/lib/shortcut-auth';

export const dynamic = 'force-dynamic';

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Adds, changes and deletes the categories of a monthly budget. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) ?? {};
  const envKey = parseEnvKey(body.env_key);
  const denied = (await requireApp(req, true)) ?? (await requireList(req, envKey, true));
  if (denied) return denied;
  try {
    const me = await getPerson(req);
    const people = await getPeople(req);
    const isOwn = me?.id === envKey || (me && budgetRole(me, envKey, people) === 'manager');
    if (people.length > 0 && !isOwn && me?.role !== 'admin') {
      return fail('Only a manager of this budget can change its categories.', 403);
    }
    const list = await categoriesNow(envKey);
    let next: typeof list | string;
    if (body.action === 'save_category') {
      next = withCategory(list, body.category);
    } else if (body.action === 'remove_category' && !isPreset(String(body.category_id))) {
      const uses = await countUses(String(body.category_id));
      next = uses > 0 ? usedBy(uses) : list.filter(({ id }) => id !== body.category_id);
    } else {
      return fail('Nothing to change.');
    }
    if (typeof next === 'string') return fail(next);
    await saveBudgetCategories(envKey, next);
    after(() => resetLimitAlerts(envKey));
    return NextResponse.json({ categories: next });
  } catch (err) {
    console.error('Saving a category failed', err);
    return fail('Could not save. Try again.', 500);
  }
}
