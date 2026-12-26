// Which class day the big card asks about, and which one the half tile does. Pure, so it can be tested.

/** Classes are early, so people answer the day before: the big card never asks about today. Today, on a class day,
 *  is the half tile all day. `days` in date order, `today` as YYYY-MM-DD, both IST. */
export function classCards<T extends { class_date: string; closed: boolean }>(days: T[], today: string) {
  const after = days.filter((d) => d.class_date > today)
  const main: T | undefined = after.find((d) => !d.closed) ?? after[0] ?? days[0]
  const other = days.find((d) => d !== main && d.class_date >= today)
  return { main, other }
}
