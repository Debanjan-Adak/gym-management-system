import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()
vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) })

const tabs = [
  { to: '/member', label: 'Home', Icon: () => null },
  { to: '/member/plan', label: 'Plan', Icon: () => null },
  { to: '/member/more', label: 'More', Icon: () => null },
]

vi.stubGlobal('history', { state: null })

// record() is private to useNavTrail, so drive it through a fake location.
async function visit(paths: string[]) {
  vi.resetModules()
  const calls: string[] = []
  vi.doMock('react', () => ({ useEffect: (f: () => void) => f() }))
  let current = ''
  vi.doMock('react-router', () => ({ useLocation: () => ({ pathname: current }) }))
  vi.doMock('@/components/shared/SideNav', () => ({ inPlace: (p: string, to: string) => p === to }))
  const mod = await import('@/components/shared/navTrail')
  for (const p of paths) { current = p; mod.useNavTrail(tabs as never); calls.push(p) }
  return mod
}

describe('back from a page filed under More', () => {
  beforeEach(() => store.clear())
  it('returns to Home when opened from Home', async () => {
    const m = await visit(['/member', '/member/leaderboard'])
    expect(m.backTarget('/member/leaderboard')).toBe('/member')
  })
  it('returns to More when opened from More', async () => {
    const m = await visit(['/member', '/member/more', '/member/leaderboard'])
    expect(m.backTarget('/member/leaderboard')).toBe('/member/more')
  })
  it('forgets Home after a later visit from More', async () => {
    const m = await visit(['/member', '/member/leaderboard', '/member/more', '/member/leaderboard'])
    expect(m.backTarget('/member/leaderboard')).toBe('/member/more')
  })
  it('does not bounce between a page and the one opened from it', async () => {
    const m = await visit(['/member/more', '/member/plan', '/member/plan/bills', '/member/print', '/member/plan/bills'])
    expect(m.backTarget('/member/plan/bills')).not.toBe('/member/print')
  })
})

describe('the phone’s own back', () => {
  beforeEach(() => store.clear())
  it('goes to More, then Home, not to the tabs visited before', async () => {
    const m = await visit(['/member', '/member/plan', '/member/more', '/member/progress'])
    expect(m.phoneBack('/member/progress')).toBe('/member/more')
    expect(m.phoneBack('/member/more')).toBe('/member')
    expect(m.phoneBack('/member')).toBe('/member')
  })
})

describe('the history under the page is the page Back opens', () => {
  // A small browser history: go() lands on the entry and tells the trail, as a phone does.
  let entries: { state: { idx: number }; url: string }[] = []
  let at = 0
  let pop = () => {}
  beforeEach(() => { store.clear(); entries = [{ state: { idx: 0 }, url: '/member' }]; at = 0 })

  async function open() {
    const loc = { get pathname() { return entries[at].url }, search: '', hash: '' }
    vi.stubGlobal('location', loc)
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    vi.stubGlobal('window', { scrollY: 0, addEventListener: (type: string, f: () => void) => { if (type === 'popstate') pop = f } })
    vi.stubGlobal('history', {
      get state() { return entries[at].state },
      replaceState: (state: { idx: number }, _: string, url: string) => { entries[at] = { state, url } },
      go: (n: number) => { at += n; pop() },
    })
    const mod = await visit([])
    mod.followTrailOnBack()
    vi.doMock('react-router', () => ({ useLocation: () => ({ pathname: entries[at].url }) }))
    vi.resetModules()
    vi.doMock('react', () => ({ useEffect: (f: () => void) => f() }))
    const fresh = await import('@/components/shared/navTrail')
    fresh.followTrailOnBack()
    fresh.useNavTrail(tabs as never)
    const go = (url: string, replace = false) => {
      if (!replace) at += 1
      entries = [...entries.slice(0, at), { state: { idx: at }, url }]
      fresh.useNavTrail(tabs as never)
    }
    return { go, mod: fresh, pages: () => entries.slice(0, at + 1).map((e) => e.url) }
  }

  it('keeps every step inside one place', async () => {
    const { go, pages } = await open()
    go('/member/more'); go('/member/progress'); go('/member/records')
    expect(pages()).toEqual(['/member', '/member/more', '/member/progress', '/member/records'])
  })
  it('drops the pages of the tab just left', async () => {
    const { go, pages } = await open()
    go('/member/more'); go('/member/progress'); go('/member/plan')
    expect(pages()).toEqual(['/member', '/member/plan'])
  })
  it('holds nothing under Home', async () => {
    const { go, pages } = await open()
    go('/member/more'); go('/member/progress'); go('/member')
    expect(pages()).toEqual(['/member'])
  })
  it('never goes back to a finished form', async () => {
    const { go, mod } = await open()
    go('/member/more'); go('/member/form'); go('/member/records', true)
    expect(mod.backTarget('/member/records')).toBe('/member/more')
  })
})

describe('swiping along the bottom bar', () => {
  beforeEach(() => store.clear())
  const phone = (wide: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: wide }))

  it('finds the page on either side, and none past the ends', async () => {
    phone(false)
    const m = await visit(['/member'])
    expect(m.tabBeside('/member/plan', 1)).toBe('/member/more')
    expect(m.tabBeside('/member/plan', -1)).toBe('/member')
    expect(m.tabBeside('/member', -1)).toBeUndefined()
    expect(m.tabBeside('/member/more', 1)).toBeUndefined()
  })
  it('leaves pages that are not in the bar alone', async () => {
    phone(false)
    const m = await visit(['/member'])
    expect(m.tabBeside('/member/plan/bills', 1)).toBeUndefined()
    expect(m.tabBeside('/member/leaderboard', -1)).toBeUndefined()
  })
  it('is for phones only', async () => {
    phone(true)
    const m = await visit(['/member'])
    expect(m.tabBeside('/member/plan', 1)).toBeUndefined()
  })
  it('reads a swipe', async () => {
    const m = await visit([])
    const swipe = { x: 200, width: 360, dx: -120, dy: 10, ms: 200 }
    expect(m.swipeStep(swipe, true)).toBe(1)
    expect(m.swipeStep({ ...swipe, dx: 120 }, true)).toBe(-1)
    expect(m.swipeStep({ ...swipe, dx: -60 }, true)).toBe(0) // too short
    expect(m.swipeStep({ ...swipe, dy: 100 }, true)).toBe(0) // mostly up or down
    expect(m.swipeStep({ ...swipe, ms: 900 }, true)).toBe(0) // too slow
  })
  it('leaves the screen edges to the phone on a bar page only', async () => {
    const m = await visit([])
    const at = (x: number, onBar: boolean) => m.swipeStep({ x, width: 360, dx: x < 180 ? 120 : -120, dy: 0, ms: 200 }, onBar)
    expect(at(23, true)).toBe(0)
    expect(at(337, true)).toBe(0)
    expect(at(24, true)).toBe(-1)
    expect(at(336, true)).toBe(1)
    expect(at(340, false)).toBe(1)
  })
})
