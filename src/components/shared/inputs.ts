// Two habits every page should have with a mouse, said once. Importing this file is enough.

if (typeof document !== 'undefined') {
  // Scrolling over a number field that has the cursor would change its value: the field lets go, and the page scrolls.
  document.addEventListener('wheel', (e) => {
    const el = e.target
    if (el instanceof HTMLInputElement && el.type === 'number' && el === document.activeElement) el.blur()
  }, { capture: true, passive: true })

  // Shift-click on a table's tick gives every tick since the last one clicked the same answer.
  let last: HTMLElement | null = null
  // A shift-press would also paint a text selection across the rows.
  document.addEventListener('mousedown', (e) => {
    if (e.shiftKey && e.target instanceof Element && e.target.closest('tbody [role=checkbox]')) e.preventDefault()
  }, true)
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || !(e.target instanceof Element)) return
    const tick = e.target.closest<HTMLElement>('tbody [role=checkbox]')
    if (!tick) return
    const from = last
    last = tick
    if (!e.shiftKey || !from || from === tick) return
    const all = [...(tick.closest('tbody')?.querySelectorAll<HTMLElement>('[role=checkbox]') ?? [])]
    const a = all.indexOf(from)
    if (a < 0) return
    const b = all.indexOf(tick)
    const between = all.slice(Math.min(a, b) + 1, Math.max(a, b))
    // After this click has had its effect, one tick at a time so each sees the one before.
    const next = () => {
      const other = between.shift()
      if (!other) return
      if (other.getAttribute('aria-checked') !== tick.getAttribute('aria-checked')) other.click()
      setTimeout(next)
    }
    setTimeout(next)
  }, true)
}
