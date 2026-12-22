import { useState, type ReactNode } from 'react'

/** The first few of a long list, plus a "Show all" row to put at the end of a RowGroup. */
export function useCapped<T>(items: T[], cap = 6): { shown: T[]; more: ReactNode } {
  const [all, setAll] = useState(false)
  const more = items.length > cap && (
    <li key="more">
      <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="min-h-12 w-full rounded-full text-base font-bold text-accent">
        {all ? 'Show less' : `Show all ${items.length}`}
      </button>
    </li>
  )
  return { shown: all ? items : items.slice(0, cap), more: more || null }
}
