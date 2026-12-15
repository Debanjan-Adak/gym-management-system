import type { CSSProperties } from 'react'

/** What each owner page is for, keyed by the path after /owner/. `:id` stands for a record's id. */
const SUMMARY: Record<string, string> = {
  dashboard: 'Today at a glance: who is in, collections, plans ending and busy hours.',
  members: 'Find a member, open their record or add a new one.',
  'members/:id': 'This member’s details, plan, payments and visits.',
  'members/deleted': 'Members you have deleted.',
  groups: 'Put members into named groups.',
  invitations: 'Send registration links to new members and staff.',
  registrations: 'Check and approve new sign-ups.',
  'registrations/:id': 'Check this sign-up, then approve or reject it.',
  payments: 'Money in, money out and expenses for a period.',
  bills: 'Make bills and record what has been paid.',
  dues: 'Who owes money and which plans are due for renewal.',
  reports: 'View and download collection and dues reports.',
  plans: 'Membership plans and their prices.',
  services: 'Personal training plans and services, with prices.',
  complaints: 'Read and answer complaints from members.',
  'complaints/:id': 'Reply to this complaint and update its status.',
  team: 'Staff, their timings and their pay.',
  'team/:id': 'This person’s timings, attendance and pay.',
  trainers: 'Trainers and the members they train.',
  receptionists: 'Front desk staff and their pay.',
  attendance: 'See who visited and when.',
  devices: 'Set up fingerprint readers and link fingerprints.',
  messages: 'Send a message to members.',
  templates: 'Save messages you send often.',
  community: 'Post news and review posts.',
  settings: 'Set how many people the gym can hold.',
  'public-profile': 'What visitors see about your gym.',
  closures: 'Mark the days the gym is shut.',
  equipment: 'Your machines, their repairs and costs.',
  'equipment/:id': 'This machine’s details, issues and costs.',
  billing: 'What prints on your bills.',
  account: 'Change your password.',
  more: 'Every other page, grouped by job.',
  notifications: 'Alerts sent to you.',
  'plans/new': 'Create a membership plan and set its price.',
  'plans/:id': 'Change this plan or its price.',
  'services/new': 'Create a training plan or service.',
  'services/:id': 'Change this plan or service.',
  'equipment/new': 'Add a machine to your list.',
  'equipment/:id/edit': 'Change this machine’s details.',
}

export function pageSummary(pathname: string) {
  const text = SUMMARY[pathname.replace(/^\/owner\/|\/$/g, '').replace(/\/[0-9a-f-]{32,36}(?=\/|$)/i, '/:id')]
  return text ? ({ '--page-summary': JSON.stringify(text) } as CSSProperties) : undefined
}
