import { CaretDown, Check } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { usePresence } from '@/lib/usePresence'

export type Option<T extends string> = { value: T; label: string }

/** A styled dropdown: a quiet button with a caret, and a dark list that opens under it. The chosen option is orange
 *  with a tick (not colour alone). Arrow keys, Home/End, Enter and Escape work; the list never runs off a phone screen. */
export function Dropdown<T extends string>({
  value, options, onChange, label, align = 'left', compact = false, children,
}: { value: T; options: Option<T>[]; onChange: (v: T) => void; label: string; align?: 'left' | 'right'; compact?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  // The list is drawn at page level (portal, fixed position) so a tile's own layer (hover scale, z-index) can never
  // put a neighbouring tile on top of it.
  const [pos, setPos] = useState<CSSProperties>({})
  const { mounted, closing } = usePresence(open, '--dur-menu-out')
  const current = options.find((o) => o.value === value)

  const show = () => {
    // Open towards the side with room: a right-edge trigger on a 360px phone opens leftwards.
    const r = trigger.current?.getBoundingClientRect()
    if (r) {
      const side = align === 'left' && r.left + 220 > window.innerWidth ? 'right' : align === 'right' && r.right < 220 ? 'left' : align
      setPos(side === 'right' ? { top: r.bottom + 4, right: window.innerWidth - r.right } : { top: r.bottom + 4, left: r.left })
    }
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }
  const pick = (v: T) => { onChange(v); setOpen(false); trigger.current?.focus() }

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && !list.current?.contains(e.target as Node) && setOpen(false)
    const shut = () => setOpen(false)
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    // A fixed list would drift from its trigger on scroll or resize, so it closes instead.
    window.addEventListener('scroll', shut, true)
    window.addEventListener('resize', shut)
    return () => {
      window.removeEventListener('scroll', shut, true)
      window.removeEventListener('resize', shut)
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const onKey = (e: KeyboardEvent) => {
    const last = options.length - 1
    const move: Record<string, number> = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: last }
    if (e.key in move) {
      e.preventDefault()
      if (!open) { show(); return }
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
        aria-label={`${label}: ${current?.label ?? ''}`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
        // Text-only trigger: no shaded box under the pointer (it reads as a stain on a colour tile); the label dims and the caret dips.
        className={`group relative inline-flex items-center gap-2 rounded-full text-base font-extrabold hover:bg-transparent hover:opacity-80 hover:filter-none ${compact ? "h-6 min-h-0 leading-none before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-['']" : 'h-11 px-1'}`}
      >
        {children ?? current?.label}
        <CaretDown size={16} weight="bold" aria-hidden="true" className={`transition-transform duration-[var(--dur-fast)] ease-[var(--ease-in-out)] ${open ? 'rotate-180' : 'group-hover:translate-y-0.5'}`} />
      </button>
      {mounted && createPortal(
        <ul ref={list} role="listbox" aria-label={label} data-closing={closing || undefined} inert={closing} style={{ ...pos, transformOrigin: pos.right !== undefined ? 'top right' : 'top left' }} className="menu-in fixed z-[80] min-w-44 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/10 bg-black p-2 shadow-[0_12px_32px_rgb(0_0_0/0.5)]">
          {options.map((o, i) => {
            const on = o.value === value
            return (
              <li
                key={o.value}
                role="option"
                aria-selected={on}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(o.value)}
                className={`menu-opt flex h-12 cursor-pointer items-center gap-3 whitespace-nowrap rounded-lg px-4 text-base font-semibold ${on ? 'bg-accent text-black' : i === active ? 'bg-white/15 text-white' : 'text-white'}`}
              >
                <span className="flex-1">{o.label}</span>
                {on && <Check size={16} weight="bold" aria-hidden="true" />}
              </li>
            )
          })}
        </ul>,
        document.body,
      )}
    </div>
  )
}
