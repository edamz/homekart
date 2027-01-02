const at = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Every date in the app reads the same way: "8 Jan", or "8 Jan 2027". */
export function formatDate(iso: string, withYear = false): string {
  return (
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      ...(withYear ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    })
      .format(at(iso))
      // Some browsers write "Sept".
      .replace('Sept', 'Sep')
  );
}

/** With the weekday: "Fri, 8 Jan". */
export function formatWeekdayDate(iso: string): string {
  const weekday = at(iso).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  return `${weekday}, ${formatDate(iso)}`;
}
