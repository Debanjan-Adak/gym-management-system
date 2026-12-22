import { useLayoutEffect, type RefObject } from 'react'

// Where a dropdown list goes, one rule for Select and Dropdown: at least as wide as its trigger, as wide as its content,
// never wider than the screen less a 1rem margin each side, and as tall as the free space allows (it scrolls past that).

const EDGE = 16 // the 1rem margin kept to every screen edge
const GAP = 4 // between the trigger and its list

type Box = { left: number; right: number; top: number; bottom: number; width: number }
type Size = { width: number; height: number }

/** `size` is the list's natural size. It opens upward only when it does not fit below and there is more room above. */
export function menuPosition(anchor: Box, size: Size, view: Size, align: 'left' | 'right' = 'left') {
  const maxWidth = view.width - 2 * EDGE
  const width = Math.min(Math.max(size.width, anchor.width), maxWidth)
  const wanted = align === 'right' ? anchor.right - width : anchor.left
  const left = Math.max(EDGE, Math.min(wanted, view.width - EDGE - width))
  const below = view.height - anchor.bottom - GAP - EDGE
  const room = anchor.top - GAP - EDGE
  const above = size.height > below && room > below
  return {
    left,
    minWidth: Math.min(anchor.width, maxWidth),
    maxWidth,
    maxHeight: Math.max(0, above ? room : below),
    above,
    top: above ? undefined : anchor.bottom + GAP,
    bottom: above ? view.height - anchor.top + GAP : undefined,
  }
}

/** Places the open (fixed, page-level) list against its trigger before it is painted. `floor` is a least width in px. */
export function useMenuPosition(open: boolean, trigger: RefObject<HTMLElement | null>, list: RefObject<HTMLElement | null>, align: 'left' | 'right' = 'left', floor = 0) {
  useLayoutEffect(() => {
    const el = list.current
    const r = trigger.current?.getBoundingClientRect()
    if (!open || !el || !r) return
    const view = { width: document.documentElement.clientWidth, height: window.innerHeight }
    const max = view.width - 2 * EDGE
    Object.assign(el.style, { width: 'max-content', minWidth: `${Math.min(Math.max(r.width, floor), max)}px`, maxWidth: `${max}px`, maxHeight: 'none' })
    const height = el.offsetHeight
    Object.assign(el.style, { maxHeight: `${menuPosition(r, { width: el.offsetWidth, height }, view, align).maxHeight}px` })
    // Measured again: a list that now scrolls is wider by its scrollbar.
    const width = el.offsetWidth
    const p = menuPosition(r, { width, height }, view, align)
    const rightward = p.left + width / 2 >= r.left + r.width / 2
    Object.assign(el.style, {
      left: `${p.left}px`,
      top: p.top === undefined ? 'auto' : `${p.top}px`,
      bottom: p.bottom === undefined ? 'auto' : `${p.bottom}px`,
      transformOrigin: `${p.above ? 'bottom' : 'top'} ${rightward ? 'left' : 'right'}`,
    })
  }, [open, trigger, list, align, floor])
}
