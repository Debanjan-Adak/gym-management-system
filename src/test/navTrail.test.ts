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
