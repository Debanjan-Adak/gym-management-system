import { useState } from 'react'
import { Link } from 'react-router'

const input = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color] duration-200 focus:border-foreground'

/** Jobs in the owner's words. `words` are extra search terms. The first five show before anything is typed. */
const JOBS = [
  { job: 'Add a member or trainer', where: 'Sign-ups: send a registration link', to: '/owner/invitations?add=1', words: 'join register invite new admission' },
  { job: 'Take a membership fee', where: 'Open the member, then Record payment', to: '/owner/members', words: 'pay money collect renew' },
  { job: 'See who owes money', where: 'Dues', to: '/owner/dues', words: 'pending unpaid balance' },
  { job: 'Approve new sign-ups', where: 'Sign-ups, To review', to: '/owner/registrations', words: 'pending registration accept' },
  { job: 'Add a plan or change a price', where: 'Plans', to: '/owner/plans', words: 'fee membership package' },
  { job: 'Add an expense', where: 'Money, Expenses', to: '/owner/payments?tab=expenses', words: 'spend cost rent bill' },
  { job: 'Send a message to members', where: 'Messages', to: '/owner/messages', words: 'whatsapp reminder sms' },
  { job: 'Post news to members', where: 'Community', to: '/owner/community', words: 'announcement notice' },
  { job: 'Answer a complaint', where: 'Complaints', to: '/owner/complaints', words: 'problem issue reply' },
  { job: 'Pay staff', where: 'Team and pay', to: '/owner/team', words: 'salary trainer receptionist' },
  { job: 'See who visited', where: 'Attendance', to: '/owner/attendance', words: 'check in present' },
  { job: 'Set up a fingerprint reader', where: 'Attendance, Fingerprint readers', to: '/owner/devices', words: 'device biometric' },
  { job: 'Download a report', where: 'Reports', to: '/owner/reports', words: 'export csv collection' },
  { job: 'Mark a holiday', where: 'Holidays and closed days', to: '/owner/closures', words: 'closed shut' },
  { job: 'Add equipment or log a repair', where: 'Equipment', to: '/owner/equipment', words: 'machine broken maintenance' },
  { job: 'Set the gym capacity', where: 'Gym settings', to: '/owner/settings', words: 'limit people' },
  { job: 'Change the gym address or photos', where: 'Public profile', to: '/owner/public-profile', words: 'logo name' },
  { job: 'Change what prints on bills', where: 'Bill settings', to: '/owner/billing', words: 'invoice gst' },
  { job: 'Change your password', where: 'Account and password', to: '/owner/account', words: 'login' },
]

/** "How do I…?": type the job, open the place that does it. */
export function HowDoI() {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const found = JOBS.filter((j) => needle.every((w) => `${j.job} ${j.where} ${j.words}`.toLowerCase().includes(w))).slice(0, 5)

  return (
    <section aria-label="How do I" className="mt-4">
      <input type="search" aria-label="How do I" placeholder="How do I…?" value={q} onChange={(e) => setQ(e.target.value)} className={input} />
      <ul className="mt-2 rounded-[var(--radius-lg)] border bg-card">
        {found.map((j) => (
          <li key={j.job} className="border-b last:border-b-0">
            <Link to={j.to} className="flex min-h-14 flex-col justify-center px-4 py-2 transition-colors duration-200 hover:bg-foreground/5">
              <span className="font-semibold">{j.job}</span>
              <span className="text-sm text-muted-foreground">{j.where}</span>
            </Link>
          </li>
        ))}
        {found.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Nothing found</li>}
      </ul>
    </section>
  )
}
