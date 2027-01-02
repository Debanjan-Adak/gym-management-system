import { display, rowToValues, SECTIONS, type HealthRow, type SectionId } from './health-questions'

// What a member still has to add, and whether a first fill is half done. Pure, so it can be tested.

export const draftKey = (memberId: string) => `health-draft-${memberId}`

/** Answers waiting in this browser tab, past the first group. */
export function draftStarted(memberId: string) {
  try { return JSON.parse(sessionStorage.getItem(draftKey(memberId)) ?? 'null')?.step > 0 } catch { return false }
}

/** The first thing missing that matters: the whole form, a required answer, then the birthday the calorie goal needs.
 *  Optional answers and what the gym measures are never asked for. */
export function nextHealthStep(row: HealthRow | null, dateOfBirth: string | null): 'form' | 'birthday' | SectionId | null {
  if (!row) return 'form'
  for (const s of SECTIONS) {
    if (s.staffOnly) continue
    const values = rowToValues(row, s.questions)
    if (s.questions.some((q) => q.required && (!q.showIf || q.showIf(values)) && display(q, row) == null)) return s.id
  }
  return dateOfBirth ? null : 'birthday'
}
