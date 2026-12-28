import type { Tone } from '@/components/shared/styles'
import { toneOf } from '@/components/shared/StatusTag'
import { daysLeftText, planDaysLeft } from '../owner/ist'
import { hello, planText } from './comms/wa-text'
import { classLabel, type DirectoryRow } from './members-api'

/** The one pill a member's card carries, for the owner and the front desk alike. Nothing for an ordinary active plan. */
export function memberState(m: Pick<DirectoryRow, 'member_class' | 'sub_status' | 'sub_end'>, inside: boolean, today: string): { label: string; tone: Tone } | null {
  if (inside) return { label: 'In gym', tone: 'good' }
  const cls = classLabel(m)
  if (cls !== 'Active') return { label: cls, tone: toneOf(cls) }
  if (!m.sub_end) return null
  const left = Math.round((Date.parse(`${m.sub_end.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
  return left <= 7 ? { label: daysLeftText(left), tone: 'warn' } : null
}

/** What WhatsApp opens with: a renewal reminder when the plan is ending or over, otherwise a plain hello. */
export function memberMessage(m: DirectoryRow, gym: string) {
  const left = m.sub_end ? planDaysLeft(m.sub_end) : null
  return left !== null && left <= 7 ? planText(m.full_name, m.sub_plan, left, gym) : hello(m.full_name, gym)
}
