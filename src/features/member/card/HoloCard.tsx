import { useEffect, useRef } from 'react'
import { CARD_H, CARD_W } from './drawCard'
import { level, tiltAt, tipAt, type Held } from './tilt'
import { ARCS } from './welcomeCard'

/** An iPhone hands out its motion only after a yes, which it asks for on a tap. */
type AskFirst = { requestPermission?: () => Promise<string> }

/** The card picture with its holographic layers: it turns towards the mouse or finger, and as the phone is tipped, and springs back.
 *  Moves write CSS variables from one animation frame loop; React does not re-render. */
export function HoloCard({ draw, label }: { draw: (canvas: HTMLCanvasElement) => void; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (canvas.current) draw(canvas.current)
  }, [draw])

  useEffect(() => {
    const el = box.current
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const now = { nx: 0, ny: 0, on: 0 }
    const speed = { nx: 0, ny: 0, on: 0 }
    const to = { nx: 0, ny: 0, on: 0 }
    let frame = 0

    const step = () => {
      let moving = false
      for (const k of ['nx', 'ny', 'on'] as const) {
        speed[k] = (speed[k] + (to[k] - now[k]) * 0.12) * 0.72 // a lightly damped spring
        now[k] += speed[k]
        if (Math.abs(speed[k]) > 0.001 || Math.abs(to[k] - now[k]) > 0.001) moving = true
        else now[k] = to[k]
      }
      const angle = tiltAt(now.nx + 1, now.ny + 1, 2, 2)
      el.style.setProperty('--nx', String(now.nx))
      el.style.setProperty('--ny', String(now.ny))
      el.style.setProperty('--rx', `${angle.rx}deg`)
      el.style.setProperty('--ry', `${angle.ry}deg`)
      el.style.setProperty('--on', String(Math.min(1, Math.max(0, now.on))))
      frame = moving ? requestAnimationFrame(step) : 0
    }
    const run = () => {
      frame ||= requestAnimationFrame(step)
    }
    let touched = false
    const point = (x: number, y: number) => {
      const r = el.getBoundingClientRect() // the outer box never turns, so this is stable
      const t = tiltAt(x - r.left, y - r.top, r.width, r.height)
      Object.assign(to, { nx: t.nx, ny: t.ny, on: 1 })
      run()
    }
    const rest = () => {
      Object.assign(to, { nx: 0, ny: 0, on: 0 })
      run()
    }
    const mouse = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') point(e.clientX, e.clientY)
    }
    const leave = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') rest()
    }
    // Touch events, passive: they keep coming while the page scrolls, and never block the scroll.
    const touch = (e: TouchEvent) => {
      touched = true
      point(e.touches[0].clientX, e.touches[0].clientY)
    }
    const lift = () => {
      touched = false
      rest()
    }
    // Tipping the phone. A finger on the card wins; small shakes of the hand are left out, so the loop can rest.
    let flat: Held | null = null
    const tip = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return // a PC without the sensor sends one empty reading
      const held = { beta: e.beta, gamma: e.gamma }
      flat = level(flat, held)
      if (touched) return
      const t = tipAt(flat, held)
      if (Math.abs(t.nx - to.nx) < 0.02 && Math.abs(t.ny - to.ny) < 0.02) return
      Object.assign(to, { ...t, on: Math.min(1, Math.hypot(t.nx, t.ny) * 2) })
      run()
    }
    const ask = typeof DeviceOrientationEvent === 'undefined' ? undefined : (DeviceOrientationEvent as AskFirst).requestPermission
    const allow = () => void ask?.call(DeviceOrientationEvent).then((said) => said === 'granted' && window.addEventListener('deviceorientation', tip), () => undefined)
    if (ask) el.addEventListener('click', allow, { once: true })
    else window.addEventListener('deviceorientation', tip)

    el.addEventListener('pointermove', mouse)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('touchstart', touch, { passive: true })
    el.addEventListener('touchmove', touch, { passive: true })
    el.addEventListener('touchend', lift)
    el.addEventListener('touchcancel', lift)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('pointermove', mouse)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('touchstart', touch)
      el.removeEventListener('touchmove', touch)
      el.removeEventListener('touchend', lift)
      el.removeEventListener('touchcancel', lift)
      el.removeEventListener('click', allow)
      window.removeEventListener('deviceorientation', tip)
    }
  }, [])

  return (
    <div ref={box} className="holo">
      <div className="holo-card">
        <canvas ref={canvas} role="img" aria-label={label} />
        {/* The pearl light sits inside the arcs, each a step later than the one around it. */}
        {ARCS.radii.map((r, i) => (
          <div key={r} aria-hidden="true" className="holo-arc" style={{
            left: `${((ARCS.cx - r) / CARD_W) * 100}%`, top: `${((ARCS.cy - r) / CARD_H) * 100}%`, width: `${((2 * r) / CARD_W) * 100}%`,
            '--phase': `${(i - 1) * 30}%`,
          } as React.CSSProperties} />
        ))}
        <div aria-hidden="true" className="holo-layer holo-sweep" />
      </div>
    </div>
  )
}
