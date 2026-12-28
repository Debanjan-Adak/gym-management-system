// Keyboard moves inside one control (a menu, a radio group, a tab strip): one tab stop, arrows move within it.

const BACK = ['ArrowUp', 'ArrowLeft']
const ALL = [...BACK, 'ArrowDown', 'ArrowRight', 'Home', 'End']

/** Where a key moves to from `at` (-1: nowhere yet), wrapping at the ends. Null when the key is not one of `keys`. */
export function stepIndex(key: string, at: number, count: number, keys: string[] = ALL): number | null {
  if (!count || !keys.includes(key)) return null
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  if (at < 0) return BACK.includes(key) ? count - 1 : 0
  return (at + (BACK.includes(key) ? -1 : 1) + count) % count
}

/** The one value of a group that Tab stops on: the picked one, else the first. */
export const tabStop = <T,>(values: readonly T[], picked: unknown): T | undefined => values.find((v) => v === picked) ?? values[0]

/** onKeyDown of a radio group or tab strip: an arrow moves to the next one and picks it. */
export function pickByKey(e: { key: string; currentTarget: HTMLElement; preventDefault: () => void }) {
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=radio], [role=tab]')]
  // A tab strip is one row: up and down stay with the page.
  const keys = e.currentTarget.getAttribute('role') === 'tablist' ? ['ArrowLeft', 'ArrowRight', 'Home', 'End'] : undefined
  const to = stepIndex(e.key, items.indexOf(document.activeElement as HTMLElement), items.length, keys)
  if (to === null) return
  e.preventDefault()
  items[to].focus()
  items[to].click()
}
