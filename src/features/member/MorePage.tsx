import { btn, segItem, segPill, segTrack } from '@/components/shared/styles'
import { useMode } from '@/lib/mode'
import { waHref } from '@/lib/contact'
import { useGymProfile } from '@/features/public/api'
import { AppleLogo, Barbell, BowlFood, Bell, ChartLineUp, ChatCircle, ChatCircleText, ChatTeardropText, DownloadSimple, Gauge, Hourglass, Medal, Ranking, PersonSimpleRun, ShieldCheck, SignOut, UserCircle, UsersThree, WhatsappLogo } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { PageHead } from '@/components/kit/PageHead'
import { dangerBtn } from '@/components/shared/Field'
import { Row, RowGroup } from '@/components/kit/RowGroup'
import { useAuth } from '@/features/auth/AuthProvider'
import { FeedbackSheet } from '@/features/feedback/FeedbackSheet'
import { useFeedback } from '@/features/feedback/useFeedback'
import { RowTag } from '@/components/shared/ListCard'
import { downloadCsv } from '@/lib/csv'
import { formatTime } from '@/lib/format'
import { toast } from '@/lib/toast'
import { useMyVisitTimes, useYoga } from './api'
import { visitDate } from './attendance-stats'

// The most used, as equal squares. The member card lives on the Plan tab.
const tiles = [
  { to: '/member/leaderboard', label: 'Leaderboard', Icon: Ranking },
  { to: '/member/trainer', label: 'My trainer', Icon: PersonSimpleRun },
  { to: '/member/progress', label: 'Progress', Icon: ChartLineUp },
  { to: '/member/records', label: 'Records', Icon: Medal },
  { to: '/member/nutrition', label: 'Nutrition', Icon: AppleLogo },
  { to: '/member/occupancy', label: 'In the gym', Icon: Gauge },
]
const rows = [
  { to: '/member/notifications', label: 'Notifications', Icon: Bell },
  { to: '/member/chat', label: 'Chat', Icon: ChatCircle },
  { to: '/member/community', label: 'Community', Icon: UsersThree },
  { to: '/member/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/member/profile', label: 'Profile', Icon: UserCircle },
  { to: '/member/privacy', label: 'Privacy policy', Icon: ShieldCheck },
]

/** The tile colours, always in this order. */
const TONES = ['orange', 'lilac', 'pink', 'yellow', 'blue', 'brown']

// AI features are not built yet (owner decision). The meal log is built (Nutrition), so it is not listed. No sample content.
const SOON = [
  { title: 'Workout plan', Icon: Barbell, training: true },
  { title: 'Diet chart', Icon: BowlFood, training: false },
]

export default function MorePage() {
  const { signOut } = useAuth()
  const feedback = useFeedback()
  const visits = useMyVisitTimes()
  const downloadVisits = async () => {
    const list = visits.data ?? (await visits.refetch()).data
    if (!list?.length) return toast({ tone: 'info', title: list ? 'No visits yet' : 'Couldn’t download. Try again.' })
    downloadCsv('my-visits.csv', [
      ['Date', 'In', 'Out', 'Minutes', 'Note'],
      ...list.map((s) => [
        visitDate(s.check_in), formatTime(s.check_in), s.check_out ? formatTime(s.check_out) : '',
        s.check_out ? Math.round((Date.parse(s.check_out) - Date.parse(s.check_in)) / 60000) : '',
        !s.check_out ? 'Inside now' : s.status === 'MANUALLY_CLOSED' ? 'Auto-closed after 12 hours' : '',
      ]),
    ])
    toast({ tone: 'done', title: 'Visits downloaded' })
  }
  // Yoga mode: no trainer, chat or records.
  const { yoga, canSwitch } = useYoga()
  const setMode = useMode((s) => s.set)
  const gym = waHref(useGymProfile().data?.public_phone)
  const hidden = yoga ? ['/member/trainer', '/member/chat', '/member/records'] : []
  // In yoga mode the first tile is lavender, so the lilac one is left out.
  const tones = yoga ? TONES.filter((t) => t !== 'lilac') : TONES
  const shown = tiles.filter((i) => !hidden.includes(i.to))
  return (
    <div>
      <PageHead title="More" />
      {canSwitch && (
        <div role="group" aria-label="Gym or yoga" className={`${segTrack} mb-4 lg:max-w-xs`}>
          {([[false, 'Gym'], [true, 'Yoga']] as const).map(([on, label]) => (
            <button key={label} type="button" aria-pressed={yoga === on} onClick={() => setMode(on ? 'yoga' : 'gym')} className={`${segItem(yoga === on)} !text-base ${yoga === on ? segPill : ''}`}>{label}</button>
          ))}
        </div>
      )}
      {/* PC: tiles on the left, the account beside them. */}
      <div className="lg:grid lg:grid-cols-2 lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-8">
      <ul className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
        {shown.map((item, i) => (
          <li key={item.to}>
            <Link to={item.to} className={`kit-tone-${tones[i]} kit-card kit-press flex h-28 w-full flex-col justify-between gap-2 rounded-[var(--radius-lg)] p-4`}>
              <span className="text-base font-bold leading-5">{item.label}</span>
              <item.Icon size={40} weight="fill" aria-hidden="true" className="kit-icon -ml-1" />
            </Link>
          </li>
        ))}
      </ul>
      <RowGroup title="Account" className="mt-4 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:mt-0">
        {rows.filter((i) => !hidden.includes(i.to)).map((i) => <Row key={i.to} title={i.label} icon={i.Icon} to={i.to} />)}
        <Row title="Send feedback" icon={ChatTeardropText} onClick={feedback.show} />
        <Row title="Download my visits" icon={DownloadSimple} onClick={() => void downloadVisits()} menu={<></>} />
      </RowGroup>
      {gym && (
        <a href={gym} target="_blank" rel="noreferrer" className={btn('secondary', 'cta', 'mt-6 w-full lg:col-start-1 lg:row-start-3 lg:mt-4')}>
          <WhatsappLogo size={24} weight="fill" aria-hidden="true" />WhatsApp the gym
        </a>
      )}
      <button onClick={signOut} className={`${dangerBtn} mt-6 lg:col-start-2 lg:row-start-4 lg:mt-4 lg:w-full`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
      <RowGroup title="AI plans" className="mt-4 lg:col-start-1 lg:row-start-2">
        {SOON.filter((x) => !(yoga && x.training)).map((x) => <Row key={x.title} title={x.title} icon={x.Icon} menu={<RowTag tone="warn"><span className="inline-flex items-center gap-1"><Hourglass size={12} weight="bold" aria-hidden="true" />Coming soon</span></RowTag>} />)}
      </RowGroup>
      </div>
      <FeedbackSheet {...feedback.sheet} />
    </div>
  )
}
