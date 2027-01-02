import { ArrowsClockwise } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'
import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { loadPage } from '@/app/tab-pages'
import { buzz, calm, GLIDE } from '@/lib/motion'
import { goBack, settleAt, swipeStep, tabBeside } from './navTrail'
import { setAim } from './pager'

// Product rule: on a page of the bottom bar, swipe LEFT opens the next one and RIGHT the one before. The two stand side by side
// and follow the finger, like the Home cards. On any other page swipe LEFT
// goes back. Pull DOWN refreshes, and the page stretches under the finger at both ends. (Back is the opposite of the iOS edge-swipe
// convention; flip BACK_DIRECTION if that ever changes.)
const BACK_DIRECTION: 'left' | 'right' = 'left'
const PULL_TRIGGER_PX = 64
const PULL_MAX_PX = 110
/** How far the page gives for a pull of `d` px: easy at first, then harder. */
const stretch = (d: number, max = PULL_MAX_PX) => (max * d) / (d + 100)
/** The same sideways, past the bottom bar's first or last page. */
const END_MAX_PX = 16
const unstretch = (x: number) => (100 * x) / (END_MAX_PX - x)

const page = () => document.querySelector<HTMLElement>('[data-page]')

/** How far back the finger's speed is read, and how long it may rest before letting go counts as no speed. */
const SPEED_MS = 80
/** A glide's position stops short of the strip's end by less than this many px: it counts as arrived. */
const NEAR_PX = 1

/** The strip of bar pages while a swipe is on: the page on screen at 0, its neighbours a width and a gap to either side. */
type Strip = {
  /** The page in [data-page], which the others are counted from. */
  path: string
  /** Where the strip stands, px. */
  x: number
  /** One page and the gap. */
  width: number
  /** The glide on its way: where to, and the timer that ends it. */
  heading?: number
  timer?: number
}

/** Animations a page plays when it opens are skipped to their end: a neighbour stands still while it moves, and the page a swipe
 *  arrives on has already been seen. One that follows a scroll (the Home card's pages) has no end to skip to: finished, it
 *  would stay at its last size, small. */
function finishEntrances(el: Element) {
  for (const a of el.getAnimations({ subtree: true })) if (a.timeline === document.timeline && a.effect?.getComputedTiming().endTime !== Infinity) a.finish()
}

/** A neighbour's page, drawn again only when the app around it changes. */
const Neighbour = memo(({ path, draw }: { path: string; draw: (path: string) => ReactNode }) => draw(path))

/** Moves the page under the finger, or springs it back. The bars around it stay put. */
function shift(y: number, spring = false, x = 0) {
  const el = page()
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.style.transition = spring ? 'translate var(--dur-sheet) var(--ease-out)' : 'none'
  el.style.translate = x || y ? `${x}px ${y}px` : ''
}

/** While a refresh runs the circle's room is real space above the page, not a `translate`: a scroll closes it under the finger
 *  and the sticky title row still reaches its own place. Swapped in where the finger left the page, then it springs to rest. */
function openGap(from: number) {
  const el = page()
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  shift(from - PULL_TRIGGER_PX)
  el.style.marginTop = `${PULL_TRIGGER_PX}px`
  void el.offsetHeight
  shift(0, true)
}

/** Takes that room away without moving what is on screen: what had scrolled past comes off the scroll, the rest springs closed. */
function closeGap() {
  const el = page()
  if (!el?.style.marginTop) return
  const y = window.scrollY
  el.style.marginTop = ''
  window.scrollTo({ top: Math.max(0, y - PULL_TRIGGER_PX), behavior: 'instant' })
  if (y >= PULL_TRIGGER_PX) return
  shift(PULL_TRIGGER_PX - y)
  void el.offsetHeight
  shift(0, true)
}

/** While a refresh runs, a scroll carries the circle up into the middle of the stuck title row, over the distance the gap
 *  closes. Without a title row it ends as high as that row's middle would be. */
function liftCircle(circle: HTMLElement) {
  const box = circle.parentElement!
  const bar = [...document.querySelectorAll<HTMLElement>('[data-title-bar]')].find((e) => e.offsetHeight)
  const to = bar ? parseFloat(getComputedStyle(bar).top) + bar.offsetHeight / 2 : box.offsetTop + 24
  const from = box.offsetTop + PULL_TRIGGER_PX - 48 + circle.offsetTop + circle.offsetHeight / 2
  circle.style.translate = `0 ${Math.min(window.scrollY / PULL_TRIGGER_PX, 1) * (to - from)}px`
}

/** True if the touch started where horizontal movement or typing has its own meaning. */
function isGestureSafe(target: EventTarget | null): boolean {
  let el = target instanceof Element ? target : null
  while (el && el !== document.body) {
    if (el.matches('input, textarea, select, [contenteditable], [data-no-swipe], [data-swipe-tabs], [data-swipe-row], [role=dialog]')) return false
    const style = getComputedStyle(el)
    if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return false
    el = el.parentElement
  }
  return true
}

/** A pull may start anywhere on the page but in a dialog, a drum or a box that scrolls on its own. */
function canPull(target: EventTarget | null): boolean {
  let el = target instanceof Element ? target : null
  while (el && el !== document.body) {
    if (el.matches('textarea, select, [contenteditable], [role=dialog], [role=spinbutton], [role=menu]')) return false
    const style = getComputedStyle(el)
    if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight) return false
    el = el.parentElement
  }
  return true
}

export function GestureShell({ children, peek }: { children: ReactNode; /** Draws the page of a bar address beside this one. */ peek?: (path: string) => ReactNode }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const start = useRef<{ x: number; y: number; t: number; atTop: boolean; atEnd: boolean; safe: boolean; vertical: boolean; moved?: boolean; /** This touch may change page along the bottom bar. */ bar: boolean; lock?: 'x' | 'y'
    /** Where the finger and the strip (without its end resistance) were when the swipe was settled, and where it was lately. */
    from: number; base: number; seen: [number, number][]
    /** It took hold of a glide. */
    caught: boolean } | null>(null)
  const strip = useRef<Strip | null>(null)
  /** The neighbours drawn, by their place from the page on screen. */
  const [beside, setBeside] = useState<{ at: number; path: string }[]>([])
  /** The same, as last asked for: a move within the same pages draws nothing. */
  const drawn = useRef('')
  const track = useRef<HTMLDivElement>(null)
  /** The page a swipe is opening. */
  const arriving = useRef<string | null>(null)
  const location = useLocation()
  const { pathname } = location
  const path = useRef(pathname)
  const pullRef = useRef(0)
  const busy = useRef(false)
  const circle = useRef<HTMLSpanElement>(null)

  /** Puts the strip at x; with a transition it glides there. Only `translate`, and nothing React has to draw. */
  const place = (x: number, transition = 'none') => {
    const s = strip.current
    const el = page()
    if (!s || !el) return
    s.x = x
    const move = (node: HTMLElement | null, by: number) => {
      if (!node) return
      node.style.transition = transition
      node.style.translate = `${by}px 0`
    }
    move(el, x)
    move(track.current, x)
    // The bell and picture are the same on every tab: while each page in sight has them they stand still.
    const pages = [...(track.current?.children ?? [])] as HTMLElement[]
    const still = !!el.querySelector('[data-corner]') && pages.every((p) => p.querySelector('[data-corner]'))
    move(el.querySelector('[data-corner]'), still ? -x : 0)
    for (const p of pages) p.querySelector<HTMLElement>('[data-corner]')?.style.setProperty('visibility', still ? 'hidden' : '')
  }

  /** Makes sure the pages in sight between two places of the strip are there. */
  const show = (places: number[], now = true) => {
    const s = strip.current
    if (!s) return
    const lo = Math.floor(Math.min(...places))
    const hi = Math.ceil(Math.max(...places))
    const next: { at: number; path: string }[] = []
    for (let at = lo; at <= hi; at++) {
      const path = at ? tabBeside(s.path, at) : undefined
      if (path) next.push({ at, path })
    }
    const key = next.map((n) => n.at + n.path).join()
    if (key === drawn.current) return
    drawn.current = key
    // `now`: on screen before this returns. An effect cannot ask for that and does not need to.
    if (now) flushSync(() => setBeside(next))
    else setBeside(next)
  }

  const begin = () => {
    const el = page()
    if (strip.current || !el) return
    // A button that floats over the page would drop to its foot once the page is moved: hold it where it is.
    const floating = [...el.querySelectorAll<HTMLElement>('[data-floating]')].map((node) => ({ node, top: node.getBoundingClientRect().top }))
    strip.current = { path: path.current, x: 0, width: el.offsetWidth + GLIDE.gap }
    el.style.willChange = 'translate'
    el.style.zIndex = '1'
    el.parentElement!.style.overflowX = 'clip'
    place(0)
    for (const f of floating) f.node.style.translate = `0 ${f.top - f.node.getBoundingClientRect().top}px`
  }

  /** Takes the strip away: the page on screen is on its own again. */
  const clear = () => {
    const s = strip.current
    const el = page()
    strip.current = null
    if (!s) return
    clearTimeout(s.timer)
    if (el) {
      for (const node of [el, ...el.querySelectorAll<HTMLElement>('[data-corner], [data-floating]')]) node.style.transition = node.style.translate = ''
      el.style.willChange = el.style.zIndex = el.parentElement!.style.overflowX = ''
    }
    drawn.current = ''
    setBeside([])
    setAim(null)
  }

  /** Lets the strip go to the page `to` places along, starting at the finger's speed (px/ms). */
  const glide = (to: number, speed: number) => {
    const s = strip.current
    if (!s) return
    const end = -to * s.width
    const far = Math.abs(end - s.x)
    const toward = Math.max(0, speed * Math.sign(end - s.x))
    const done = () => {
      s.timer = undefined
      const next = to ? tabBeside(s.path, to) ?? s.path : s.path
      if (next === s.path) {
        // A finger took the strip back while a page was still on its way: stay here.
        if (arriving.current) void navigate(s.path, { replace: true })
        arriving.current = null
        return clear()
      }
      // The strip stays as it is until the page is there; a finger can still take hold of it.
      arriving.current = next
      void navigate(next)
    }
    const aim = to ? tabBeside(s.path, to) ?? null : null
    if (far < NEAR_PX) {
      setAim(aim)
      return done()
    }
    show([-s.x / s.width, to])
    place(s.x)
    void page()?.offsetWidth
    const ms = toward ? Math.min(GLIDE.max, Math.max(GLIDE.min, (GLIDE.lead * far) / toward)) : GLIDE.rest
    // The curve's first slope is the finger's speed; it ends flat, so there is no bounce. A glide with speed starts one frame in,
    // or its first frame would stand still where the finger left it.
    const [x1, x2] = GLIDE.handles
    const slope = Math.min((toward * ms) / far, 1 / x1)
    s.heading = to
    s.timer = window.setTimeout(done, ms)
    place(end, `translate ${ms}ms cubic-bezier(${x1}, ${(x1 * slope).toFixed(3)}, ${x2}, 1)${toward ? ' -16ms' : ''}`)
    // After the glide is set going: the bar drawing itself does not hold up its first frame.
    setAim(aim)
  }

  /** Stops a glide where it is. */
  const hold = () => {
    const s = strip.current
    const el = page()
    if (!s || !el) return
    clearTimeout(s.timer)
    s.timer = undefined
    place(parseFloat(getComputedStyle(el).translate) || 0)
  }

  const drag = useRef({ place, show, begin, clear, glide, hold })
  drag.current = { place, show, begin, clear, glide, hold }

  useEffect(() => {
    /** The strip's x for where the finger wants it: one to one between pages, harder past the first and last. */
    const bounds = () => {
      const s = strip.current!
      let lo = 0
      let hi = 0
      while (tabBeside(s.path, lo - 1)) lo--
      while (tabBeside(s.path, hi + 1)) hi++
      return { min: -hi * s.width, max: -lo * s.width }
    }
    const resist = (raw: number) => {
      const { min, max } = bounds()
      return raw > max ? max + stretch(raw - max, END_MAX_PX) : raw < min ? min - stretch(min - raw, END_MAX_PX) : raw
    }
    const unresist = (x: number) => {
      const { min, max } = bounds()
      return x > max ? max + unstretch(x - max) : x < min ? min - unstretch(min - x) : x
    }
    /** Goes back to the nearest page, or on to where it was going. */
    const settle = () => {
      const s = strip.current
      if (s) drag.current.glide(s.heading ?? settleAt(-s.x / s.width, 0), 0)
    }

    /** Lets go without refreshing. A refresh already running is left as it is. */
    const release = () => {
      pullRef.current = 0
      if (busy.current) return
      setPull(0)
      shift(0, true)
    }
    const onStart = (e: TouchEvent) => {
      // With a window open the page behind takes no gesture, wherever the finger lands.
      if (e.touches.length !== 1 || document.getElementById('root')?.inert) {
        settle()
        return (start.current = null)
      }
      // A page that arrives under the finger takes the touched element with it, and its events stop reaching the document:
      // they are heard on the element too, and only passed on once it is gone. The same function is only ever added once.
      e.target?.addEventListener('touchmove', orphanMove, { passive: true })
      e.target?.addEventListener('touchend', orphanEnd)
      e.target?.addEventListener('touchcancel', orphanCancel)
      const t = e.touches[0]
      // A finger on a moving strip takes hold of it, wherever on the page it lands. The bar still takes its taps.
      const caught = !!strip.current && !(e.target as Element).closest?.('[data-tabs]')
      if (caught) drag.current.hold()
      const safe = caught || isGestureSafe(e.target)
      // Only on a page of the bar, away from the screen's edges, and not while a refresh runs.
      const bar = safe && !busy.current && t.clientX >= 24 && t.clientX <= window.innerWidth - 24 && !!(tabBeside(path.current, 1) ?? tabBeside(path.current, -1))
      start.current = { x: t.clientX, y: t.clientY, t: Date.now(), atTop: window.scrollY <= 0, atEnd: window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1, safe, bar, vertical: !caught && canPull(e.target), caught, from: t.clientX, base: 0, seen: [[e.timeStamp, t.clientX]] }
    }

    const onMove = (e: TouchEvent) => {
      const s = start.current
      if (!s) return
      const t = e.touches[0]
      const dy = t.clientY - s.y
      const dx = t.clientX - s.x
      // The first 10px settle whether this is a swipe along the bar or a scroll; a pull already under way stays a pull.
      if (s.bar && !s.lock && !s.moved && Math.max(Math.abs(dx), Math.abs(dy)) >= 10) {
        s.lock = Math.abs(dx) > Math.abs(dy) * 1.5 ? 'x' : 'y'
        // The strip moves from here, not from where the finger landed, so settling it shows no jump.
        if (s.lock === 'x') {
          s.from = t.clientX
          if (!calm()) drag.current.begin()
          if (strip.current) s.base = unresist(strip.current.x)
        }
      }
      if (s.lock === 'x') {
        // The last 80ms, and one before them: a busy phone hands moves over far apart.
        s.seen = [...s.seen.filter(([at], i) => e.timeStamp - at < SPEED_MS || i === s.seen.length - 1), [e.timeStamp, t.clientX]]
        if (!strip.current) return
        const x = resist(s.base + t.clientX - s.from)
        const at = -x / strip.current.width
        const { min, max } = bounds()
        drag.current.show([Math.min(Math.max(at, -max / strip.current.width), -min / strip.current.width)])
        return drag.current.place(x)
      }
      if (!s.vertical || !(s.atTop || s.atEnd) || busy.current) return
      // A tap wobbles a few px. Moving the page for that takes the button out from under the finger, so a pull starts at 10px.
      if (!s.moved && (Math.abs(dy) < 10 || Math.abs(dx) >= Math.abs(dy))) return
      s.moved = true
      if (s.atEnd && dy < 0) return shift(-stretch(-dy))
      const before = pullRef.current
      pullRef.current = s.atTop && dy > 0 ? stretch(dy) : 0
      // Felt once at the point where letting go refreshes.
      if (before < PULL_TRIGGER_PX && pullRef.current >= PULL_TRIGGER_PX) buzz()
      setPull(pullRef.current)
      shift(pullRef.current)
    }

    const onEnd = async (e: TouchEvent) => {
      const s = start.current
      start.current = null
      if (!s) return
      const t = e.changedTouches[0]
      const dx = t.clientX - s.x
      const dy = t.clientY - s.y

      // Pull to refresh
      if (pullRef.current >= PULL_TRIGGER_PX && !busy.current) {
        busy.current = true
        setRefreshing(true)
        setPull(PULL_TRIGGER_PX)
        openGap(pullRef.current)
        const lift = () => { if (circle.current) liftCircle(circle.current) }
        window.addEventListener('scroll', lift, { passive: true })
        pullRef.current = 0
        const minVisible = new Promise((r) => setTimeout(r, 500))
        await Promise.allSettled([queryClient.invalidateQueries(), minVisible])
        setRefreshing(false)
        window.removeEventListener('scroll', lift)
        setPull(0)
        if (circle.current) circle.current.style.translate = ''
        closeGap()
        busy.current = false
        return
      }
      if (s.lock !== 'x') release()

      // Along the bottom bar: the finger's speed at the end, and none when it had stopped.
      if (s.lock === 'x') {
        const last = s.seen[s.seen.length - 1]
        const ref = s.seen.find(([at]) => e.timeStamp - at < SPEED_MS && at < last[0]) ?? s.seen[s.seen.length - 2]
        const speed = ref && e.timeStamp - last[0] < SPEED_MS ? (t.clientX - ref[1]) / Math.max(e.timeStamp - ref[0], 16) : 0
        const flick = Math.abs(speed) >= GLIDE.flick ? (speed < 0 ? 1 : -1) : 0
        const held = strip.current
        if (!held) {
          // Less motion asked for: the same rule, and the page changes at once.
          const to = tabBeside(path.current, settleAt(-(t.clientX - s.from) / window.innerWidth, flick) || 0)
          if (to && to !== path.current && calm()) void navigate(to)
          return
        }
        const { min, max } = bounds()
        const to = settleAt(-held.x / held.width, flick, s.caught ? held.heading : undefined)
        return drag.current.glide(Math.min(Math.max(to, -max / held.width), -min / held.width) || 0, speed)
      }
      // A tap or a scroll that stopped a glide: it carries on. A tap does nothing else, as on a moving carousel.
      if (s.caught) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) e.preventDefault()
        return settle()
      }
      if (s.bar) return

      const step = swipeStep({ dx, dy, ms: Date.now() - s.t })
      // Swipe back. Same target as the Back button (see navTrail.ts); null on tab pages, so the swipe never leaves the app.
      if (step === (BACK_DIRECTION === 'left' ? 1 : -1) && s.safe) goBack(path.current, (to) => navigate(to as string))
    }

    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchmove', onMove, { passive: true })
    document.addEventListener('touchend', onEnd)
    const onCancel = () => {
      start.current = null
      if (!strip.current) release()
      settle()
    }
    document.addEventListener('touchcancel', onCancel)
    const gone = (e: Event) => !(e.target as Node).isConnected
    const orphanMove = (e: Event) => { if (gone(e)) onMove(e as TouchEvent) }
    const orphanEnd = (e: Event) => { if (gone(e)) void onEnd(e as TouchEvent) }
    const orphanCancel = (e: Event) => { if (gone(e)) onCancel() }
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', onCancel)
    }
  }, [navigate, queryClient])

  // A moment after a page opens, navTrail may tidy the phone's history. Going back there cancels a swipe's next page that is
  // still on its way, and the strip would stand half across for ever: ask for it again.
  useEffect(() => {
    const to = arriving.current
    if (to && to !== location.pathname && strip.current && !strip.current.timer) void navigate(to)
  }, [location, navigate])

  // The address changed. After a swipe the neighbour hands over to the page the router draws, in the same frame.
  useLayoutEffect(() => {
    const landed = arriving.current === pathname
    const s = strip.current
    const held = start.current
    arriving.current = null
    path.current = pathname
    const el = page()
    if (el) el.style.touchAction = tabBeside(pathname, 1) ?? tabBeside(pathname, -1) ? 'pan-y pinch-zoom' : ''
    if (landed && el) {
      // Its top row was drawn while the old scroll place still held.
      el.removeAttribute('data-stuck')
      el.dataset.seen = ''
      const done = () => finishEntrances(el)
      done()
      requestAnimationFrame(done)
    }
    if (!s) return
    // A finger took hold again before the page had arrived: the strip is counted from the new page and carries on.
    const places = s.path === pathname ? 0 : [-4, -3, -2, -1, 1, 2, 3, 4].find((n) => tabBeside(s.path, n) === pathname)
    if (!landed || !(held?.caught || s.timer) || places === undefined) return drag.current.clear()
    s.path = pathname
    if (held) held.base += places * s.width
    if (s.heading !== undefined) s.heading -= places
    const gliding = !!s.timer
    const x = (gliding && el ? parseFloat(getComputedStyle(el).translate) || 0 : s.x) + places * s.width
    clearTimeout(s.timer)
    s.timer = undefined
    drag.current.place(x)
    drag.current.show([-x / s.width, gliding ? s.heading ?? 0 : -x / s.width], false)
    if (gliding) drag.current.glide(s.heading ?? 0, 0)
  }, [pathname])

  // A neighbour just drawn takes its place on the strip before it is painted, with nothing playing.
  useLayoutEffect(() => {
    if (!strip.current || !track.current) return
    finishEntrances(track.current)
    drag.current.place(strip.current.x, track.current.style.transition || 'none')
  }, [beside])

  // The neighbours' code is fetched ahead, so the first swipe is not empty.
  useEffect(() => {
    const t = setTimeout(() => {
      for (const step of [1, -1]) {
        const to = tabBeside(pathname, step)
        if (to) void loadPage(to).catch(() => {})
      }
    }, 600)
    return () => clearTimeout(t)
  }, [pathname])

  // Another page during a refresh takes neither the circle nor its room with it; the refresh carries on.
  useLayoutEffect(() => {
    if (!busy.current) return
    const el = page()
    if (el) el.style.marginTop = ''
    setPull(0)
  }, [pathname])

  return (
    <>
      <div
        aria-hidden={!refreshing}
        role="status"
        className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-50 flex justify-center"
        style={{ transform: `translateY(${pull - 48}px)`, opacity: Math.min(pull / PULL_TRIGGER_PX, 1) }}
      >
        <span ref={circle} className="mt-2 flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <ArrowsClockwise size={20} className={refreshing ? 'motion-safe:animate-spin motion-reduce:animate-pulse' : ''} style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }} aria-hidden="true" />
        </span>
        {refreshing && <span className="sr-only">Refreshing</span>}
      </div>
      {children}
      {peek && beside.length > 0 && (
        // Beside the page, each at its own top, whatever the page on screen is scrolled to. Looked at only until it becomes the page.
        <div ref={track} data-peek aria-hidden="true" inert className="pointer-events-none fixed inset-0 z-0 will-change-[translate] lg:hidden">
          {beside.map((b) => (
            <div key={b.path} className="absolute inset-y-0 w-full translate-x-0 overflow-hidden" style={{ left: b.at * (strip.current?.width ?? 0), paddingTop: (page()?.getBoundingClientRect().top ?? 0) + window.scrollY }}>
              <Neighbour path={b.path} draw={peek} />
            </div>
          ))}
        </div>
      )}
    </>
  )
}
