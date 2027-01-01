import { ChatCircle, DownloadSimple, Heartbeat, ImageSquare, PaintBrush, PencilSimple, Plus, ShareNetwork, UserGear } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Block } from '@/components/kit/Block'
import { PageHead } from '@/components/kit/PageHead'
import { RoundButton, type RoundAction } from '@/components/kit/RoundButton'
import { Row, RowGroup } from '@/components/kit/RowGroup'
import { SplitBar } from '@/components/kit/SplitBar'
import { Avatar } from '@/components/shared/ListCard'
import { Sheet } from '@/components/shared/Sheet'
import { Field, TextAreaField, primaryBtn, buttonRow } from '@/components/shared/Field'
import { formatDate } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { todayIst } from '../owner/ist'
import { GENDER_LABEL } from '../staff/GenderAddressFields'
import { JourneySheet } from '../journey/JourneySheet'
import { actionError } from '../staff/staff-api'
import { useStreaks } from './ActivityCalendar'
import { useLeaderboardBoard, useMyProfile, useMySubscriptions, useMyTrainer, useMyVisitTimes, useUserId, useYoga } from './api'
import { visitDate } from './attendance-stats'
import { todayIST } from './dates'
import { formatPr, useMyPrs, type ExerciseGroup } from './pr-api'
import { CardStudio } from './card/CardStudio'
import { HoloMemberCard } from './card/HoloMemberCard'
import { useCardFile } from './card/useCardFile'
import { useMemberCard } from './card/useMemberCard'
import { memberSince, sinceText } from './card/member-since'
import { useMyTarget } from '../nutrition/nutrition-api'
import { goalProgress } from '../progress/goal'
import { useMeasurements } from '../progress/progress-api'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'


/** One line of an ink group with its number on the right. The whole line is the link. */
function FigureRow({ label, value, unit, to }: { label: string; value: string; unit?: string; to: string }) {
  return (
    <li className="kit-tone-ink kit-card rounded-[var(--radius-md)]">
      <Link to={to} className="kit-row flex min-h-[4.5rem] items-center justify-between gap-4 rounded-[inherit] px-4 py-3">
        <span className="line-clamp-2 min-w-0 text-base font-bold leading-6">{label}</span>
        {unit
          ? <span className="dot-num shrink-0 text-[2.25rem]">{value}<span className="unit">{unit}</span></span>
          : <span className="shrink-0 text-xl font-black">{value}</span>}
      </Link>
    </li>
  )
}

/** A row that asks for the first entry, with a round + at the end. */
function AddRow({ title, to }: { title: string; to: string }) {
  const navigate = useNavigate()
  return <Row title={title} to={to} menu={<RoundButton label={title} Icon={Plus} onClick={() => navigate(to)} />} />
}

/** Current weight, the walk from the first reading to the goal weight, and the calorie goal. */
function BodyGroup({ userId }: { userId: string }) {
  const readings = useMeasurements(userId)
  const target = useMyTarget(userId)
  const goal = useQuery({
    queryKey: ['member', userId, 'goal-weight'],
    queryFn: async () => {
      const { data, error } = await supabase.from('member_health_profiles').select('target_weight_kg').eq('user_id', userId).maybeSingle()
      if (error) throw error
      return data?.target_weight_kg ?? null
    },
  })
  const weights = (readings.data ?? []).flatMap((r) => (r.weight_kg == null ? [] : [Number(r.weight_kg)]))
  const now = weights[weights.length - 1]
  const progress = now != null && goal.data != null ? goalProgress(weights[0], now, Number(goal.data)) : null
  const kcal = target.data?.target?.kcal
  return (
    <RowGroup title="Body" loading={readings.isPending || target.isPending || goal.isPending} skeletonRows={2}>
      {readings.isLoadingError ? <li className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4 text-base" role="alert">Couldn’t load. Try again.</li> : now == null ? <AddRow title="Add your weight" to="/member/progress" /> : (
        <li className="kit-tone-ink kit-card rounded-[var(--radius-md)]">
          <Link to="/member/progress" className="kit-row flex min-h-[4.5rem] flex-col justify-center gap-2 rounded-[inherit] px-4 py-3">
            <span className="flex items-center justify-between gap-4">
              <span className="text-base font-bold">Weight</span>
              <span className="dot-num text-[2.25rem]">{now}<span className="unit">kg</span></span>
            </span>
            {progress && <SplitBar label="Weight goal" legend={false} total={100} segments={[{ label: 'Done', value: Math.round(progress.fill * 100), text: `${Math.round(progress.fill * 100)}%`, tone: 'orange' }]} />}
            {progress && <span className="kit-note text-base">{progress.text}</span>}
          </Link>
        </li>
      )}
      {!!kcal && <FigureRow label="Daily calories" value={String(kcal)} unit="kcal" to="/member/nutrition" />}
    </RowGroup>
  )
}

/** Heaviest lifts first, then the other records, newest first. */
const topThree = (groups: ExerciseGroup[]) => groups
  .filter((g) => g.best)
  .sort((a, b) => Number(b.best!.weight_kg ?? 0) - Number(a.best!.weight_kg ?? 0) || b.best!.achieved_on.localeCompare(a.best!.achieved_on))
  .slice(0, 3)

function LiftsGroup() {
  const prs = useMyPrs()
  const top = topThree(prs.data ?? [])
  return (
    <RowGroup title="Best lifts" loading={prs.isPending} skeletonRows={3}>
      {prs.isLoadingError ? <li className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4 text-base" role="alert">Couldn’t load. Try again.</li> : top.length === 0 ? <AddRow title="Add your first record" to="/member/records" /> : (
        <>
          {top.map((g) => g.best!.weight_kg
            ? <FigureRow key={g.exercise.id} label={g.exercise.name} value={String(g.best!.weight_kg)} unit="kg" to="/member/records" />
            : <FigureRow key={g.exercise.id} label={g.exercise.name} value={formatPr(g.exercise.unit, g.best!)} to="/member/records" />)}
          <Row title="All records" to="/member/records" />
        </>
      )}
    </RowGroup>
  )
}

/** Visits this month, the streak (days, or classes in yoga mode) and, in gym mode, the leaderboard place. */
function Strip({ yoga }: { yoga: boolean }) {
  const visits = useMyVisitTimes()
  const days = new Set((visits.data ?? []).map((v) => visitDate(v.check_in)))
  const { current } = useStreaks(days)
  const rank = useLeaderboardBoard('STREAK', !yoga).data?.find((r) => r.is_me)?.rank
  const month = todayIST().slice(0, 7)
  const count = (visits.data ?? []).filter((v) => visitDate(v.check_in).startsWith(month)).length
  const monthName = new Date().toLocaleDateString('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' })
  const shown = (n: number) => (visits.isLoadingError ? '–' : String(n))
  const fit = [count, current, rank ?? 0].map(String).reduce((a, b) => (b.length > a.length ? b : a))
  const tiles = [
    { label: 'Visits', tone: 'lilac' as const, figure: shown(count), note: `In ${monthName}`, to: '/member/attendance' },
    { label: 'Streak', tone: 'pink' as const, figure: shown(current), note: yoga ? (current === 1 ? 'class' : 'classes') : current === 1 ? 'day' : 'days', to: '/member/attendance' },
    // No place on the board yet, no tile.
    ...(rank ? [{ label: 'Rank', tone: 'yellow' as const, figure: String(rank), note: 'Streaks', to: '/member/leaderboard' }] : []),
  ]
  return (
    <ul className={`grid gap-2 ${tiles.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {tiles.map((t) => <li key={t.label} className="grid min-w-0"><Block {...t} fit={fit} loading={visits.isPending} /></li>)}
    </ul>
  )
}

/** The title row with the buttons that design, save and share the member card, then the card. A fragment, so the
 *  title row stays at the top for the whole page. */
function CardHead() {
  const card = useMemberCard()
  const file = useCardFile(card)
  const [designing, setDesigning] = useState(false)
  const actions: RoundAction[] = [
    { label: 'Design your card', Icon: PaintBrush, weight: 'fill', disabled: !card.ready, onClick: () => setDesigning(true) },
    { label: 'Download card', Icon: DownloadSimple, busy: file.busy === 'download', disabled: !!file.busy || !card.ready, onClick: () => void file.download() },
  ]
  if (file.canShare) actions.push({ label: 'Share card', Icon: ShareNetwork, busy: file.busy === 'share', disabled: !!file.busy || !card.ready, onClick: () => void file.share() })
  return (
    <>
      <PageHead title="Profile" actions={actions} />
      {file.failed && <p role="alert" className="mb-2 text-base text-[var(--danger)]">Couldn’t save the card. Try again.</p>}
      <div className="mb-4 flex flex-col gap-4 lg:max-w-md">
        <HoloMemberCard card={card} />
      </div>
      <CardStudio card={card} open={designing} onClose={() => setDesigning(false)} />
    </>
  )
}

/** "This is me at this gym": the member card, their numbers, then what the gym holds about them. The birthday is
 *  saved through set_my_details (profiles has no direct update); name, email and phone are changed at the front desk. */
export function MyDetailsForm({ name, email, phone, health, account }: { name: string | null; email: string | null; phone: string | null; health: ReactNode; account: ReactNode }) {
  const [open, setOpen] = useState<'health' | 'account' | null>(null)
  const userId = useUserId()
  const { yoga } = useYoga()
  const trainer = useMyTrainer().data
  const qc = useQueryClient()
  const mine = useQuery({
    queryKey: ['member', userId, 'details'],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('date_of_birth, avatar_path, gender, address').eq('id', userId!).maybeSingle()
      if (error) throw error
      return data
    },
  })
  const save = useMutation({
    mutationFn: async (dob: string) => {
      const { error } = await supabase.rpc('set_my_details', { p_date_of_birth: (dob || null) as string, p_avatar_path: (mine.data?.avatar_path ?? null) as string })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['member', userId, 'details'] }),
  })
  // Gender is set at registration and only the owner corrects it: the one on file is sent back with the address.
  const saveCard = useMutation({
    mutationFn: async (address: string) => {
      const { error } = await supabase.rpc('set_my_gender_address', { p_gender: (mine.data?.gender ?? null) as string, p_address: address })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['member', userId, 'details'] }),
  })
  const [editingCard, setEditingCard] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [address, setAddress] = useState('')
  const [editingDob, setEditingDob] = useState(false)
  const [dob, setDob] = useState('')
  const currentDob = mine.data?.date_of_birth ?? ''


  const subs = useMySubscriptions()
  const joinedOn = useMyProfile().data?.created_at
  const openBirthday = () => { setDob(currentDob); save.reset(); setEditingDob(true) }
  const openCard = () => { setAddress(mine.data?.address ?? ''); saveCard.reset(); setEditingCard(true) }

  if (!mine.data && !mine.isLoadingError) return <><PageHead title="Profile" /><Block tone="orange" size="hero" label="Profile" loading /></>
  const since = memberSince(subs.data, joinedOn)
  const fact = (label: string, value: string | null | undefined, onClick?: () => void) => {
    const inner = (
      <>
        <span className="kit-note shrink-0 text-base lg:w-24">{label}</span>
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right text-base font-semibold [overflow-wrap:anywhere] lg:justify-start lg:text-left">
          {value || `Add ${label.toLowerCase()}`}
          {onClick && <PencilSimple size={16} aria-hidden="true" className="kit-note shrink-0" />}
        </span>
      </>
    )
    const cls = 'flex min-h-11 w-full items-center gap-4 text-left'
    return <li>{onClick ? <button type="button" onClick={onClick} className={`kit-row ${cls}`}>{inner}</button> : <div className={cls}>{inner}</div>}</li>
  }
  return (
    <>
      <CardHead />

      <div className="flex flex-col gap-4">
        <Strip yoga={yoga} />
        <button type="button" onClick={() => setSharing(true)} className={btn('secondary', 'lg', 'w-full lg:w-auto lg:self-start')}>
          <ImageSquare weight="fill" aria-hidden="true" />Share your journey
        </button>
        <JourneySheet open={sharing} onClose={() => setSharing(false)} />

        {!yoga && (
          <div className="grid gap-4 lg:grid-cols-2">
            <BodyGroup userId={userId!} />
            <LiftsGroup />
          </div>
        )}

        {!yoga && trainer && (
          <RowGroup title="My trainer">
            <Row title={trainer.display_name} avatar={<Avatar name={trainer.display_name} path={trainer.public_avatar_path} />} to="/member/trainer"
              menu={<Link to="/member/chat" aria-label="Chat with trainer" className="kit-tone-orange kit-card kit-press grid size-12 shrink-0 place-items-center rounded-full"><ChatCircle size={22} weight="fill" aria-hidden="true" /></Link>} />
          </RowGroup>
        )}

        <section aria-label="Details" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
          <div className="flex items-center gap-4">
            {mine.data?.avatar_path && <Avatar name={name} path={mine.data.avatar_path} big zoom />}
            <h2 className="text-base font-bold">Details</h2>
          </div>
          {mine.isLoadingError && <p role="alert" className="py-2 text-base">Couldn’t load. Try again.</p>}
          <ul className="mt-2 grid gap-1 lg:grid-cols-2 lg:gap-x-8">
            {name && fact('Name', name)}
            {since && fact('Member since', sinceText(since))}
            {phone && fact('Phone', phone)}
            {email && fact('Email', email)}
            {fact('Birthday', currentDob ? formatDate(`${currentDob}T00:00:00+05:30`) : null, openBirthday)}
            <li className="flex min-h-11 w-full items-center gap-4">
              <span className="kit-note shrink-0 text-base lg:w-24">Gender</span>
              <span className="min-w-0 flex-1 text-right text-base lg:text-left">
                <span className="block font-semibold">{GENDER_LABEL[mine.data?.gender ?? ''] ?? 'Not set'}</span>
                <span className="kit-note block">Ask the owner to correct it</span>
              </span>
            </li>
            {fact('Address', mine.data?.address, openCard)}
          </ul>
        </section>

        <RowGroup title="Settings">
          <Row title="Health" icon={Heartbeat} onClick={() => setOpen('health')} />
          <Row title="Account" icon={UserGear} onClick={() => setOpen('account')} />
        </RowGroup>
      </div>

      <Sheet open={open === 'health'} onClose={() => setOpen(null)} title="Health" size="lg">{health}</Sheet>
      <Sheet open={open === 'account'} onClose={() => setOpen(null)} title="Account">{account}</Sheet>

      <Sheet open={editingCard} onClose={() => setEditingCard(false)} title="Address">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            saveCard.mutate(address, { onSuccess: () => setEditingCard(false) })
          }}
        >
          <TextAreaField label="Address" name="my-address" rows={3} maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} autoFocus />
          <div className={buttonRow}>
            <button type="submit" disabled={saveCard.isPending} className={primaryBtn}>{saveCard.isPending ? <><Spinner />Saving…</> : 'Save details'}</button>
            <button type="button" onClick={() => setEditingCard(false)} className={btn('secondary', 'lg')}>Cancel</button>
          </div>
          {saveCard.isError && <p role="alert" className="text-base text-[var(--danger)]">{actionError(saveCard.error, 'Couldn’t save. Try again.')}</p>}
        </form>
      </Sheet>

      <Sheet open={editingDob} onClose={() => setEditingDob(false)} title="Birthday">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate(dob, { onSuccess: () => setEditingDob(false) })
          }}
        >
          <Field label="Date of birth" name="my-dob" type="date" max={todayIst()} value={dob} onChange={(e) => setDob(e.target.value)} autoFocus />
          <div className={buttonRow}>
            <button type="submit" disabled={save.isPending || dob === currentDob} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : 'Save birthday'}</button>
            <button type="button" onClick={() => setEditingDob(false)} className={btn('secondary', 'lg')}>Cancel</button>
          </div>
          {save.isError && <p role="alert" className="text-base text-[var(--danger)]">{actionError(save.error, 'Couldn’t save. Try again.')}</p>}
        </form>
      </Sheet>
    </>
  )
}
