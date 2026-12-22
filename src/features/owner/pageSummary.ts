import type { CSSProperties } from 'react'

/** What each owner page is for, keyed by the path after /owner/. `:id` stands for a record's id. */
const SUMMARY: Record<string, string> = {
  bills: 'Make bills and record what has been paid.',
  community: 'Post news and review posts.',
  settings: 'Set how many people the gym can hold.',
  'public-profile': 'What visitors see about your gym.',
  account: 'Change your password.',
  notifications: 'Alerts sent to you.',
  'services/new': 'Create a training plan or service.',
  'services/:id': 'Change this plan or service.',
}

export function pageSummary(pathname: string) {
  const text = SUMMARY[pathname.replace(/^\/owner\/|\/$/g, '').replace(/\/[0-9a-f-]{32,36}(?=\/|$)/i, '/:id')]
  return text ? ({ '--page-summary': JSON.stringify(text) } as CSSProperties) : undefined
}
