import { CaretDown, Check } from '@phosphor-icons/react'
import {
  Children, isValidElement, useCallback, useEffect, useId, useRef, useState,
  type KeyboardEvent, type ReactNode, type Ref, type SelectHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { useBackLayer } from '@/lib/backStack'
import { usePresence } from '@/lib/usePresence'
import { swallowClick, typeAhead } from './menuKeys'
import { useMenuPosition } from './menuPosition'

// The app's own select: a field-styled button that opens a rounded black menu with the chosen option in orange, in place of the
// browser's white pop-up. It takes the same <option> children as a native select. Used controlled (value + onChange) or
// uncontrolled inside react-hook-form (register): then a hidden native select keeps the form's value and gets a real change event.

type Opt = { value: string; label: ReactNode }
type Props = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & {
  // Bivariant on purpose: a native change handler (from react-hook-form) and a plain { target: { value } } handler both fit.
  onChange?: { bivarianceHack(e: { target: { value: string; name?: string } }): unknown }['bivarianceHack']
  ref?: Ref<HTMLSelectElement>
}

function optionsOf(children: ReactNode): Opt[] {
  const out: Opt[] = []
  Children.forEach(children, (c) => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode }>(c) || c.type !== 'option') return
    const label = c.props.children
    out.push({ value: c.props.value === undefined ? String(label ?? '') : String(c.props.value), label })
  })
  return out
}

export function Select({ children, value, defaultValue, onChange, className = '', id, disabled, name, onBlur, ref, ...rest }: Props) {
  const options = optionsOf(children)
  const controlled = value !== undefined
  const hidden = useRef<HTMLSelectElement | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const { mounted, closing } = usePresence(open, '--dur-menu-out')
  const [inner, setInner] = useState(String(defaultValue ?? ''))

  const setRefs = useCallback((el: HTMLSelectElement | null) => {
    hidden.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) (ref as { current: HTMLSelectElement | null }).current = el
  }, [ref])

  // Uncontrolled: the form library writes the value straight onto the hidden select (also on reset), with no event, so mirror it.
  useEffect(() => {
    if (controlled) return
    const el = hidden.current
    if (!el) return
    const sync = () => setInner((v) => (el.value !== v ? el.value : v))
    queueMicrotask(sync)
    const t = setInterval(sync, 200)
    return () => clearInterval(t)
  }, [controlled])
  const current = controlled ? String(value) : inner
  const chosen = options.find((o) => o.value === current) ?? options[0]

  const commit = (v: string) => {
    setOpen(false)
    trigger.current?.focus()
    if (controlled) {
      onChange?.({ target: { value: v, name } })
    } else if (hidden.current) {
      hidden.current.value = v
      hidden.current.dispatchEvent(new Event('change', { bubbles: true }))
      setInner(v)
    }
  }

  useMenuPosition(open, trigger, list)
  useBackLayer(open, () => setOpen(false))

  const show = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === current)))
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      const t = e.target as Node
      if (!trigger.current?.contains(t) && !list.current?.contains(t)) { swallowClick(e); setOpen(false) }
    }
    const close = () => setOpen(false)
    // The page scrolling moves the trigger away from the menu, so close. The menu scrolling its own options must not.
    const scrolled = (e: Event) => { if (!list.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', away)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', scrolled, true)
    return () => {
      document.removeEventListener('mousedown', away)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', scrolled, true)
    }
  }, [open])

  useEffect(() => {
    if (open) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const onKey = (e: KeyboardEvent) => {
    // Open, Escape closes the list alone, not the window it is in.
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation() }
    if (e.key === 'Escape' || e.key === 'Tab') { setOpen(false); return }
    const found = typeAhead(e, options.map((o) => String(o.label)), open ? active : options.findIndex((o) => o.value === current))
    if (found !== null) { if (!open) setOpen(true); setActive(found); return }
    const move: Record<string, number> = { ArrowDown: active + 1, ArrowUp: active - 1, ...(open && { Home: 0, End: options.length - 1 }) }
    if (e.key in move) {
      e.preventDefault()
      if (!open) { show(); return }
      setActive(Math.min(options.length - 1, Math.max(0, move[e.key])))
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault()
      if (options[active]) commit(options[active].value)
    }
  }

  const placeholder = !!chosen && chosen.value === ''

  return (
    <>
      {!controlled && (
        <select ref={setRefs} name={name} defaultValue={defaultValue} onChange={onChange as SelectHTMLAttributes<HTMLSelectElement>['onChange']} onBlur={onBlur} tabIndex={-1} aria-hidden="true" className="sr-only" disabled={disabled}>
          {children}
        </select>
      )}
      <button
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-invalid={rest['aria-invalid']}
        aria-describedby={rest['aria-describedby']}
        aria-label={rest['aria-label']}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
        onBlur={() => setOpen(false)}
        className={`flex items-center justify-between gap-2 rounded-full border border-[var(--border-strong)] bg-background text-left transition-[border-color,background-color] duration-[var(--dur-fast)] ease-[var(--ease-in-out)] hover:bg-foreground/5 focus:border-foreground disabled:opacity-50 ${className} ${placeholder ? 'text-[var(--text-faint)]' : ''}`}
      >
        <span className="min-w-0 flex-1 truncate">{chosen?.label ?? ''}</span>
        <CaretDown size={18} weight="bold" aria-hidden="true" className={`shrink-0 text-muted-foreground transition-transform duration-[var(--dur-fast)] ease-[var(--ease-in-out)] ${open ? 'rotate-180' : ''}`} />
      </button>
      {mounted &&
        createPortal(
          <ul
            ref={list}
            id={listId}
            role="listbox"
            // A press in the list must not take focus off the button, or the menu would close before the pick.
            onMouseDown={(e) => e.preventDefault()}
            aria-label={rest['aria-label']}
            data-closing={closing || undefined}
            inert={closing}
            className="menu-in fixed z-[80] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-black p-2 shadow-[0_12px_32px_rgb(0_0_0/0.5)]"
          >
            {options.map((o, i) => {
              const on = o.value === current
              return (
                <li
                  key={o.value + i}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={on}
                  data-active={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => commit(o.value)}
                  className={`menu-opt flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-4 py-2 text-sm font-semibold ${on ? 'bg-accent text-black' : i === active ? 'bg-white/15 text-white' : 'text-white'}`}
                >
                  <span className="min-w-0 flex-1 break-words">{o.label}</span>
                  {on && <Check size={16} weight="bold" aria-hidden="true" className="shrink-0" />}
                </li>
              )
            })}
          </ul>,
          document.body,
        )}
    </>
  )
}
