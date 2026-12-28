import { describe, expect, it } from 'vitest'
import { titleFor } from '@/app/page-titles'
import { cameFrom, placesFor, placeValue, ROLES, roleOf, SOMEWHERE } from './places'
import { feedbackPayload, MAX_DETAILS } from './payload'

describe('places', () => {
  it('lists only real screens of that role, in groups of seven at most, then somewhere else', () => {
    for (const role of ROLES) {
      const list = placesFor(role)
      expect(list[list.length - 1].value).toBe(SOMEWHERE)
      const screens = list.slice(0, -1)
      expect(screens.every((p) => p.value.startsWith(`/${role}/`) && !titleFor(p.value).startsWith('Page not found'))).toBe(true)
      expect(new Set(screens.map((p) => p.value)).size).toBe(screens.length)
      for (const g of new Set(list.map((p) => p.group))) expect(list.filter((p) => p.group === g).length).toBeLessThanOrEqual(7)
    }
  })
  it('knows the role and picks the screen a page belongs to', () => {
    expect(roleOf('/reception/more')).toBe('reception')
    expect(placeValue('member', '/member/progress')).toBe('/member/progress')
    expect(placeValue('owner', '/owner/members/deleted')).toBe('/owner/members')
    expect(placeValue('trainer', '/trainer/clients/abc')).toBe('/trainer/clients')
    expect(placeValue('member', '/member/card')).toBe(SOMEWHERE)
  })
  it('takes the page the person came from, when it is one of theirs', () => {
    expect(cameFrom('member', '{"last":"/member/records"}', '/member/more')).toBe('/member/records')
    expect(cameFrom('member', '{"last":"/owner/bills"}', '/member/more')).toBe('/member/more')
    expect(cameFrom('member', 'junk', '/member/more')).toBe('/member/more')
    expect(cameFrom('member', null, '/member/more')).toBe('/member/more')
  })
})

describe('feedbackPayload', () => {
  const base = { role: 'member' as const, place: '/member/records', own: '', details: '  It froze  ', pathname: '/member/more', screenshot: null }
  it('sends the place by name, the words, the page and the app version, and nothing else', () => {
    expect(feedbackPayload(base)).toEqual({ place: 'Records', details: 'It froze', page: '/member/more', app_version: expect.any(String) })
  })
  it('adds the screenshot only when there is one', () => {
    expect(feedbackPayload({ ...base, screenshot: 'data:image/jpeg;base64,AA==' })?.screenshot).toBe('data:image/jpeg;base64,AA==')
  })
  it('uses their own words for somewhere else', () => {
    expect(feedbackPayload({ ...base, place: SOMEWHERE, own: ' The door ' })?.place).toBe('The door')
  })
  it('needs a place and what happened', () => {
    expect(feedbackPayload({ ...base, details: '   ' })).toBeNull()
    expect(feedbackPayload({ ...base, place: SOMEWHERE })).toBeNull()
  })
  it('never puts an id in the page, and stays inside the limits', () => {
    const p = feedbackPayload({ ...base, pathname: '/owner/members/57a07d2b-3ccc-4254-baef-8ead5408bb56', details: 'x'.repeat(3000) })!
    expect(p.page).toBe('/owner/members/:id')
    expect(p.details.length).toBe(MAX_DETAILS)
  })
})
