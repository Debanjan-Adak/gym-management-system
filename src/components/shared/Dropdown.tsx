import { CaretDown, Check } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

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
  const [side, setSide] = useState(align)
  const current = options.find((o) => o.value === value)

  const show = () => {
    // Open towards the side with room: a right-edge trigger on a 360px phone opens leftwards.
    const r = trigger.current?.getBoundingClientRect()
    if (r) setSide(align === 'left' && r.left + 220 > window.innerWidth ? 'right' : align === 'right' && r.right < 220 ? 'left' : align)
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }
  const pick = (v: T) => { onChange(v); setOpen(false); trigger.current?.focus() }

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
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
        className={`group relative inline-flex items-center gap-2 rounded-full text-base font-extrabold ${compact ? "h-6 min-h-0 leading-none before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-['']" : 'h-9 px-1'}`}
      >
        {children ?? current?.label}
        <CaretDown size={16} weight="bold" aria-hidden="true" className={`transition-transform duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] ${open ? 'rotate-180' : 'group-hover:translate-y-0.5'}`} />
      </button>
      {open && (
        <ul ref={list} role="listbox" aria-label={label} className={`menu-in absolute top-full z-30 mt-1 min-w-44 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/10 bg-black p-2 shadow-[0_12px_32px_rgb(0_0_0/0.5)] ${side === 'right' ? 'right-0' : 'left-0'}`}>
          {options.map((o, i) => {
            const on = o.value === value
            return (
              <li
                key={o.value}
                role="option"
                aria-selected={on}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(o.value)}
                className={`menu-opt flex h-12 cursor-pointer items-center gap-3 whitespace-nowrap rounded-xl px-4 text-sm font-semibold ${on ? 'bg-accent text-black' : i === active ? 'bg-white/15 text-white' : 'text-white'}`}
              >
                <span className="flex-1">{o.label}</span>
                {on && <Check size={16} weight="bold" aria-hidden="true" />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
