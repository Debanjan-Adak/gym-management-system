import { useSyncExternalStore } from 'react'
import { useUserId } from '@/features/member/api'
import type { ExerciseRow } from './workout-form'

// Workout drafts that are not for anyone yet. The database keeps a workout only together with its client, so these stay on
// this device, under the trainer's own id, until they are sent.

export type LocalDraft = { id: string; title: string; notes: string; exercises: ExerciseRow[]; /** Clients picked so far. */ to: string[] }

const NONE: LocalDraft[] = []
const cache = new Map<string, LocalDraft[]>()
const listeners = new Set<() => void>()
const keyOf = (userId: string) => `workout-drafts:${userId}`

function read(userId: string): LocalDraft[] {
  if (!userId) return NONE
  const known = cache.get(userId)
  if (known) return known
  let rows = NONE
  try { rows = (JSON.parse(localStorage.getItem(keyOf(userId)) ?? '[]') as LocalDraft[]) } catch { /* storage is blocked or unreadable: no drafts */ }
  cache.set(userId, rows)
  return rows
}

/** False when the device would not keep it. */
function write(userId: string, rows: LocalDraft[]) {
  try { localStorage.setItem(keyOf(userId), JSON.stringify(rows)) } catch { return false }
  cache.set(userId, rows)
  listeners.forEach((f) => f())
  return true
}

const watch = (onChange: () => void) => { listeners.add(onChange); return () => { listeners.delete(onChange) } }

export function useLocalDrafts() {
  const userId = useUserId() ?? ''
  const drafts = useSyncExternalStore(watch, () => read(userId))
  return {
    drafts,
    /** Newest first; saving one again replaces it. */
    keep: (d: LocalDraft) => !!userId && write(userId, [d, ...read(userId).filter((x) => x.id !== d.id)]),
    remove: (id: string) => write(userId, read(userId).filter((x) => x.id !== id)),
  }
}
