import { NextResponse } from 'next/server';

interface DatabaseError {
  message: string;
  code?: string;
}

/** Postgres refuses a list the database was never told about. */
const NOT_ALLOWED = '23514';

/** Keeps the technical reason in the log, and tells the person what they can do. */
export function databaseProblem(error: DatabaseError, doing: string): NextResponse {
  console.error(`Could not ${doing}`, error);
  const text =
    error.code === NOT_ALLOWED
      ? `Could not ${doing}. The database isn’t set up for this budget yet. Tell the admin.`
      : /fetch failed|timeout|ECONN|network/i.test(error.message)
        ? `Could not ${doing}. The database isn’t answering. Try again in a minute.`
        : `Could not ${doing}. Try again.`;
  return NextResponse.json({ error: text }, { status: 500 });
}
