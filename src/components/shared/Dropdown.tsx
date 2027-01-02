import { CaretDown, Check } from '@phosphor-icons/react'
import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useBackLayer } from '@/lib/backStack'
import { usePresence } from '@/lib/usePresence'
import { swallowClick, typeAhead } from './menuKeys'
import { useMenuPosition } from './menuPosition'

export type Option<T extends string> = { value: T; label: string; /** Heading above it; options of one group come one after another. */ group?: string }

/** A styled dropdown: a quiet button with a caret, and a dark list that opens under it. The chosen option is orange
 *  with a tick (not colour alone). Arrow keys, Home/End, Enter and Escape work; the list never runs off a phone screen.
 *  `align` is the trigger edge the list lines up with, where there is room. */
export function Dropdown<T extends string>({
  value, options, onChange, label, align = 'left', compact = false, children,
}: { value: T; options: Option<T>[]; onChange: (v: T) => void; label: string; align?: 'left' | 'right'; compact?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  // The row the arrow keys are on is marked only while the keys are in use; otherwise the chosen row is the only filled one.
  const [byKey, setByKey] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const listId = useId()
  // The list is drawn at page level (portal, fixed position) so a tile's own layer (hover scale, z-index) can never
  // put a neighbouring tile on top of it.
  const { mounted, closing } = usePresence(open, '--dur-menu-out')
  const current = options.find((o) => o.value === value)

  // 176px: the list's least width (the old min-w-44), so short options under a tiny trigger do not make a sliver.
  useMenuPosition(open, trigger, list, align, 176)
  useBackLayer(open, () => setOpen(false))

  const show = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    setByKey(false)
    setOpen(true)
  }
  const pick = (v: T) => { onChange(v); setOpen(false); trigger.current?.focus() }

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      if (box.current?.contains(e.target as Node) || list.current?.contains(e.target as Node)) return
      swallowClick(e)
      setOpen(false)
    }
    const shut = () => setOpen(false)
    // The page scrolling moves the trigger away, so close. The list scrolling its own options must not.
    const scrolled = (e: Event) => { if (!list.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); trigger.current?.focus() } }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc, true) // before a window under it hears the same Escape
    // A fixed list would drift from its trigger on scroll or resize, so it closes instead.
    window.addEventListener('scroll', scrolled, true)
    window.addEventListener('resize', shut)
    return () => {
      window.removeEventListener('scroll', scrolled, true)
      window.removeEventListener('resize', shut)
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc, true)
    }
  }, [open])

  useEffect(() => {
    if (open) list.current?.querySelectorAll('[role=option]')[active]?.scrollIntoView?.({ block: 'nearest' })
  }, [open, active])

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Tab') { setOpen(false); return }
    const found = typeAhead(e, options.map((o) => o.label), open ? active : options.findIndex((o) => o.value === value))
    if (found !== null) { if (!open) setOpen(true); setByKey(true); setActive(found); return }
    const last = options.length - 1
    const move: Record<string, number> = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: last }
    if (e.key in move) {
      e.preventDefault()
      if (!open) { show(); return }
      setByKey(true)
      setActive(Math.min(last, Math.max(0, move[e.key])))
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault()
      pick(options[active].value)
    }
  }

  return (
    <div ref={box} className="relative inline-flex">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-label={`${label}: ${current?.label ?? ''}`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
        onBlur={() => setOpen(false)}
        // Text-only trigger: no shaded box under the pointer (it reads as a stain on a colour tile); the label dims and the caret dips.
        className={`group relative inline-flex items-center gap-2 rounded-full text-base font-extrabold hover:bg-transparent hover:opacity-80 hover:filter-none ${compact ? "h-6 min-h-0 leading-none before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-['']" : 'h-11 px-1'}`}
      >
        {children ?? current?.label}
        <CaretDown size={16} weight="bold" aria-hidden="true" className={`transition-transform duration-[var(--dur-fast)] ease-[var(--ease-in-out)] ${open ? 'rotate-180' : 'caret-nudge'}`} />
      </button>
      {mounted && createPortal(
        <ul ref={list} id={listId} onMouseDown={(e) => e.preventDefault()} role="listbox" aria-label={label} data-closing={closing || undefined} inert={closing} className="menu-in fixed z-[80] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-black p-2 shadow-[0_12px_32px_rgb(0_0_0/0.5)]">
          {options.map((o, i) => {
            const on = o.value === value
            return (
              <Fragment key={o.value}>
              {o.group && o.group !== options[i - 1]?.group && <li role="presentation" className="px-4 pb-1 pt-3 text-sm font-semibold text-white/70 first:pt-1">{o.group}</li>}
              <li
                id={`${listId}-${i}`}
                role="option"
                aria-selected={on}
                onClick={() => pick(o.value)}
                className={`menu-opt flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-4 py-2 text-base font-semibold ${on ? 'bg-accent text-black' : byKey && i === active ? 'bg-white/15 text-white' : 'text-white hover:text-accent'}`}
              >
                <span className="min-w-0 flex-1 break-words">{o.label}</span>
                {on && <Check size={16} weight="bold" aria-hidden="true" className="shrink-0" />}
              </li>
              </Fragment>
            )
          })}
        </ul>,
        document.body,
      )}
    </div>
  )
}
