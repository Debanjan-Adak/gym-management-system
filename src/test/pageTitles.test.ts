import { isValidElement } from 'react'
import { Navigate, type RouteObject } from 'react-router'
import { expect, test, vi } from 'vitest'
import { pageTitles, titleFor } from '@/app/page-titles'
import { router } from '@/app/router'

// Only the route table is needed: no browser, and nothing that would start Supabase.
vi.mock('react-router', async (original) => ({ ...(await original<object>()), createBrowserRouter: (routes: unknown) => ({ routes }) }))
vi.mock('@/components/shared/navTrail', () => ({ followTrailOnBack: () => {} }))
vi.mock('@/components/shared/ErrorPages', () => ({ NotFoundPage: null, RouteError: null }))
vi.mock('@/components/shared/OfflineBanner', () => ({ OfflineBanner: null }))
vi.mock('@/components/shared/Splash', () => ({ Splash: null }))
vi.mock('@/components/shared/ToastHost', () => ({ ToastHost: null }))
vi.mock('@/features/auth/guards', () => ({ PublicHome: null, RedirectIfSignedIn: null, RequireRole: null }))

// Redirects written as a lazy page.
const redirects = ['/owner/members/list']

function pages(routes: RouteObject[], base = ''): string[] {
  return routes.flatMap((r) => {
    const path = r.path === undefined ? base : r.path.startsWith('/') ? r.path : `${base}/${r.path}`
    const redirect = isValidElement(r.element) && r.element.type === Navigate
    const layout = r.path === undefined && !r.index ? true : r.children?.some((c) => c.index)
    const own = redirect || layout || r.path === '*' ? [] : [path]
    return [...own, ...pages(r.children ?? [], path)]
  })
}

const all = pages(router.routes).filter((p) => !redirects.includes(p))

test('every page has a browser tab title', () => {
  expect(all.length).toBeGreaterThan(90)
  expect(all.filter((p) => p !== '/' && !pageTitles[p])).toEqual([])
})

test('two pages of one role never share a title', () => {
  const seen = all.map((p) => `${/^\/(member|trainer|reception|owner)\//.exec(p)?.[1] ?? 'public'}: ${titleFor(p)}`)
  expect(seen.filter((t, i) => seen.indexOf(t) !== i)).toEqual([])
})
