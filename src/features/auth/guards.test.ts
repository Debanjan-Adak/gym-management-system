import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { RequireRole } from './guards'
import { pickHome, type AppRole } from './roles'

const auth = vi.hoisted(() => ({ now: {} as object }))
vi.mock('./AuthProvider', () => ({ useAuth: () => auth.now }))
vi.mock('./NoConnection', () => ({ NoConnection: () => 'no connection' }))
vi.mock('@/components/shared/Splash', () => ({ Splash: () => 'splash' }))
// The server renderer never follows a redirect, so these write down where the guard sends someone.
vi.mock('react-router', () => ({
  Navigate: ({ to }: { to: string }) => `to ${to}`, Outlet: () => 'page', useLocation: () => ({ pathname: '/owner/bills', search: '', hash: '' }), useSearchParams: () => [new URLSearchParams()],
}))

const open = (role: AppRole, roles: AppRole[], session: object | null = {}, loading = false) => {
  auth.now = { loading, session, roles, offline: false }
  return renderToStaticMarkup(createElement(RequireRole, { role }))
}

describe('RequireRole', () => {
  it('shows nothing of the page while the login is loading', () => expect(open('OWNER', ['OWNER'], {}, true)).toBe('splash'))
  it('sends a visitor to login', () => expect(open('OWNER', [], null)).toBe('to /login'))
  it('sends someone with no active role to no-access', () => expect(open('OWNER', [])).toBe('to /no-access'))
  it('sends another role to their own home', () => {
    expect(open('OWNER', ['MEMBER'])).toBe('to /member/dashboard')
    expect(open('OWNER', ['RECEPTIONIST', 'TRAINER'])).toBe('to /reception/desk')
  })
  it('opens the page for any role the person holds', () => expect(open('TRAINER', ['OWNER', 'TRAINER'])).toBe('page'))
})

it('lands on the highest role, whatever order they come in', () => {
  expect(pickHome(['MEMBER', 'RECEPTIONIST', 'OWNER'])).toBe('/owner/dashboard')
  expect(pickHome(['MEMBER', 'TRAINER'])).toBe('/trainer/home')
  expect(pickHome([])).toBeNull()
})
