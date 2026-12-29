// The turns of the markr. Intelligence chat: what is kept, what is sent. Pure, so it can be tested.
import type { Table } from './markr-layout'

export type Choice = { id: string; label: string }
export type Page = { to: string; label: string }
/** One question and what came back. `answerId` is what "more" and "where did you find that" refer to. */
export type Turn = {
  id: number; q: string; answer: string; tables: Table[]; state: 'reading' | 'writing' | 'done' | 'failed'; error?: string; guide?: string; answerId?: string; page?: Page; more?: boolean
  /** The question as sent, when `q` also names the choice that was tapped. */
  sent?: string
  pick?: string
  choices?: Choice[]
  /** A guide opened from the chat's buttons: nothing was asked of the server. */
  local?: boolean
}

type Raw = Record<string, unknown>
const obj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => (typeof v === 'string' ? v : undefined)
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** Tables with columns only: one without (a lookup that had only something to say) has nothing to draw. */
export const tablesOf = (v: unknown) => list(v).filter((t): t is Table => obj(t) && typeof t.id === 'string' && typeof t.title === 'string' && typeof t.total === 'number'
  && Array.isArray(t.columns) && t.columns.length > 0 && t.columns.every((c) => typeof c === 'string') && Array.isArray(t.rows) && t.rows.every(Array.isArray))

export const choicesOf = (v: unknown): Choice[] | undefined => {
  const got = list(v).filter((c): c is Choice => obj(c) && typeof c.id === 'string' && !!c.id && typeof c.label === 'string' && !!c.label)
  return got.length ? got : undefined
}

/** Saved turns, older shapes included. Anything that cannot be drawn is left out. */
export function readSaved(json: string | null): Turn[] {
  let v: unknown
  try { v = JSON.parse(json ?? '[]') } catch { return [] }
  return list(v).flatMap((t): Turn[] => {
    if (!obj(t) || typeof t.id !== 'number' || typeof t.q !== 'string' || typeof t.answer !== 'string') return []
    const page = obj(t.page) && typeof t.page.to === 'string' && typeof t.page.label === 'string' ? { to: t.page.to, label: t.page.label } : undefined
    return [{
      id: t.id, q: t.q, answer: t.answer, tables: tablesOf(t.tables), state: t.state === 'done' ? 'done' : 'failed',
      error: str(t.error), guide: str(t.guide), answerId: str(t.answerId), page, more: t.more === true,
      sent: str(t.sent), pick: str(t.pick), choices: choicesOf(t.choices), local: t.local === true,
    }]
  })
}

/** The request. Of the chat so far only earlier questions go: never an answer or a record. */
export function requestBody(question: string, turns: Turn[], pick?: string) {
  const last = turns.at(-1)
  return {
    question,
    period: '30d',
    last: last?.state === 'done' ? last.answerId : undefined,
    earlier: turns.filter((t) => t.state === 'done' && !t.local).slice(-4).map((t) => (t.sent ?? t.q).slice(0, 300)),
    pick,
  }
}
