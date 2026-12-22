import type { CSSProperties } from 'react'

/** What each owner page is for, keyed by the path after /owner/. `:id` stands for a record's id. */
const SUMMARY: Record<string, string> = {
  bills: 'Bills and what is left to pay.',
  community: 'Post news and review posts.',
  settings: 'Set how many people the gym can hold.',
  'public-profile': 'What visitors see about your gym.',
  account: 'Change your password.',
  notifications: 'What needs you, newest first.',
  'services/new': 'Create a training plan or service.',
  'services/:id': 'Change this plan or service.',
}

export function pageSummary(pathname: string) {
  const text = SUMMARY[pathname.replace(/^\/owner\/|\/$/g, '').replace(/\/[0-9a-f-]{32,36}(?=\/|$)/i, '/:id')]
  return text ? ({ '--page-summary': JSON.stringify(text) } as CSSProperties) : undefined
}
