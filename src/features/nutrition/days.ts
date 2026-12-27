import { figureEms } from '@/components/kit/geometry'
import { shift } from '@/components/shared/day-strip'
import type { CSSProperties } from 'react'

export { shift, fmtDay as fmt } from '@/components/shared/day-strip'
export const kc = (n: number) => Math.round(n).toLocaleString('en-IN')

/** The calendar month that holds the day. */
export function monthOf(day: string) {
  const from = `${day.slice(0, 7)}-01`
  const next = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 1))
  return { from, to: shift(next.toISOString().slice(0, 10), -1) }
}

/** A dot size that fits its box, from the longest number that must share it: `spare` is what the unit needs beside it. Never
 *  under 28px, where dots stop reading. The box needs `container-type: inline-size`. */
export const dots = (longest: string, spare: string, most: string): CSSProperties => ({ fontSize: `clamp(1.75rem, calc((100cqi - ${spare}) / ${figureEms(longest)}), ${most})` })
