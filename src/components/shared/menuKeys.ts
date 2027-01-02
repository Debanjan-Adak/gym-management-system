// What every menu and list here shares: typing a letter, and a click outside that only closes.

let typed = ''
let at = 0

/** Typing goes to the next option that starts with it; the same letter again steps through them. Null: not a letter, or no match. */
export function typeAhead(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }, labels: string[], from: number): number | null {
  if (e.key.length !== 1 || e.key === ' ' || e.ctrlKey || e.metaKey || e.altKey) return null
  const now = Date.now()
  typed = (now - at < 600 ? typed : '') + e.key.toLowerCase()
  at = now
  const same = [...typed].every((c) => c === typed[0])
  const want = same ? typed[0] : typed
  const start = same ? from + 1 : Math.max(0, from)
  for (let i = 0; i < labels.length; i++) {
    const n = (start + i) % labels.length
    if (labels[n].trim().toLowerCase().startsWith(want)) return n
  }
  return null
}

/** With a mouse, a press outside an open menu only closes it: the click that follows never reaches what is under the pointer.
 *  Call it from the mousedown that closes. Touch is left as it was. */
export function swallowClick(e: MouseEvent) {
  if (e.button !== 0 || !window.matchMedia('(pointer: fine)').matches) return
  const stop = (click: Event) => { click.preventDefault(); click.stopPropagation() }
  document.addEventListener('click', stop, { capture: true, once: true })
  // A press that ends in no click (dragged away) must not eat the next one.
  document.addEventListener('mouseup', () => setTimeout(() => document.removeEventListener('click', stop, true)), { once: true })
}
