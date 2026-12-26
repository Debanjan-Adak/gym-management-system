import { useLayoutEffect, useRef } from 'react'
import { EASE_OUT, calm, gsap } from '@/lib/motion'

/** A number of days that counts up when it first shows, and rolls to the new value when it changes. */
export function Score({ value, delay = 0, tail = '' }: { value: number; delay?: number; tail?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const last = useRef(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}${tail}`
    const from = last.current
    last.current = value
    if (calm() || from === value) {
      el.textContent = days(value)
      return
    }
    const at = { n: from }
    el.textContent = days(from)
    const tween = gsap.to(at, { n: value, duration: 0.5, delay, ease: EASE_OUT, onUpdate: () => { el.textContent = days(Math.round(at.n)) } })
    return () => {
      last.current = Math.round(at.n)
      tween.kill()
    }
  }, [value, delay, tail])
  return <span ref={ref} className="tabular-nums" />
}
