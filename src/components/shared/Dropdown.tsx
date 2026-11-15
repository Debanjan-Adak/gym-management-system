import { CaretDown } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

export type Option<T extends string> = { value: T; label: string }

/** A styled dropdown: a quiet button with a caret, and a dark list that opens under it. */
export function Dropdown<T extends string>({
  value, options, onChange, label, align = 'left', compact = false, children,
}: { value: T; options: Option<T>[]; onChange: (v: T) => void; label: string; align?: 'left' | 'right'; compact?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const current = options.find((o) => o.value === value)

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div ref={box} className="relative inline-flex">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current?.label ?? ''}`}
        onClick={() => setOpen((o) => !o)}
        className={`relative inline-flex items-center gap-1.5 rounded-full text-base font-extrabold ${compact ? "h-6 min-h-0 leading-none before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-['']" : 'h-9'}`}
      >
        {children ?? current?.label}
        <CaretDown size={16} weight="bold" aria-hidden="true" className={`transition-transform duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul role="listbox" aria-label={label} className={`menu-in absolute top-full z-30 mt-1 min-w-36 rounded-2xl border border-white/10 bg-black p-1.5 shadow-[0_12px_32px_rgb(0_0_0/0.5)] ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {options.map((o) => {
            const on = o.value === value
            return (
              <li
                key={o.value}
                role="option"
                aria-selected={on}
                onClick={() => { onChange(o.value); setOpen(false) }}
                className={`flex h-12 cursor-pointer items-center whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition-colors duration-200 ${on ? 'bg-accent text-black' : 'text-white hover:bg-white/15'}`}
              >
                {o.label}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
