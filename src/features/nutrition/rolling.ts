import { shift } from './days'

/** For each day from `from` to `to`: the average of the logged days among it and the six before it, and how many there
 *  were. A day with nothing logged is skipped, never counted as zero; seven empty days give no point. */
export function rollingAverage(daily: Map<string, number>, from: string, to: string) {
  const out: { date: string; value: number; days: number }[] = []
  for (let date = from; date <= to; date = shift(date, 1)) {
    const logged: number[] = []
    for (let back = 0; back < 7; back++) {
      const v = daily.get(shift(date, -back))
      if (v !== undefined) logged.push(v)
    }
    if (logged.length) out.push({ date, value: Math.round(logged.reduce((t, v) => t + v, 0) / logged.length), days: logged.length })
  }
  return out
}
