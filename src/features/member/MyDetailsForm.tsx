import { ArrowRight, ChatCircle, ChatTeardropText, DownloadSimple, Fire, Heartbeat, IdentificationCard, ImageSquare, PaintBrush, PencilSimple, Plus, ShareNetwork, Trophy, UserGear } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { touchFirst } from '@/lib/focusField'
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
import { useWide } from '@/lib/useWide'
import { FeedbackSheet } from '../feedback/FeedbackSheet'
import { useFeedback } from '../feedback/useFeedback'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'


/** One line of an ink group with its number on the right. The whole line is the link. */
function FigureRow({ label, value, unit, to }: { label: string; value: string; unit?: string; to: string }) {
  return (
    <li className="kit-tone-ink kit-card rounded-[var(--radius-md)]">
      <Link to={to} className="kit-row flex min-h-14 items-center justify-between gap-4 rounded-[inherit] px-4 py-2">
        <span className="line-clamp-2 min-w-0 text-base font-semibold leading-6">{label}</span>
        {unit
          ? <span className="dot-num shrink-0 text-[1.75rem]">{value}<span className="unit">{unit}</span></span>
          : <span className="shrink-0 text-xl font-bold">{value}</span>}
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
    <RowGroup className="kit-panel" title="Body" loading={readings.isPending || target.isPending || goal.isPending} skeletonRows={2}>
      {readings.isLoadingError ? <li className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4 text-base" role="alert">Couldn’t load. Try again.</li> : now == null ? <AddRow title="Add your weight" to="/member/progress" /> : (
        <li className="kit-tone-ink kit-card rounded-[var(--radius-md)]">
          <Link to="/member/progress" className="kit-row flex min-h-[4.5rem] flex-col justify-center gap-2 rounded-[inherit] px-4 py-3">
            <span className="flex items-center justify-between gap-4">
              <span className="text-base font-semibold">Weight</span>
              <span className="dot-num text-[1.75rem]">{now}<span className="unit">kg</span></span>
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
  const navigate = useNavigate()
  const prs = useMyPrs()
  const top = topThree(prs.data ?? [])
  return (
    <RowGroup className="kit-panel" title="Best lifts" loading={prs.isPending} skeletonRows={3}
      action={top.length > 0 ? { label: 'All records', Icon: ArrowRight, onClick: () => navigate('/member/records') } : undefined}>
      {prs.isLoadingError ? <li className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4 text-base" role="alert">Couldn’t load. Try again.</li> : top.length === 0 ? <AddRow title="Add your first record" to="/member/records" /> : (
        <>
          {top.map((g) => g.best!.weight_kg
            ? <FigureRow key={g.exercise.id} label={g.exercise.name} value={String(g.best!.weight_kg)} unit="kg" to="/member/records" />
            : <FigureRow key={g.exercise.id} label={g.exercise.name} value={formatPr(g.exercise.unit, g.best!)} to="/member/records" />)}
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
    { label: 'Streak', icon: Fire, tone: 'pink' as const, figure: shown(current), note: yoga ? (current === 1 ? 'class' : 'classes') : current === 1 ? 'day' : 'days', to: '/member/attendance' },
    // No place on the board yet, no tile.
    ...(rank ? [{ label: 'Rank', icon: Trophy, tone: 'yellow' as const, figure: String(rank), note: 'Streaks', to: '/member/leaderboard' }] : []),
  ]
  return (
    <ul className={`grid gap-2 ${tiles.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {tiles.map((t) => <li key={t.label} className="grid min-w-0"><Block {...t} fit={fit} loading={visits.isPending} /></li>)}
    </ul>
  )
}

/** The page title and the member card. On a phone the card's buttons sit in the title row; on a PC they are named, under the card.
 *  A fragment, so the title row stays at the top for the whole page. */
function useCardParts() {
  const wide = useWide()
  const card = useMemberCard()
  const file = useCardFile(card)
  const [designing, setDesigning] = useState(false)
  const actions: RoundAction[] = [
    { label: 'Design your card', Icon: PaintBrush, weight: 'fill', disabled: !card.ready, onClick: () => setDesigning(true) },
    { label: 'Download card', Icon: DownloadSimple, busy: file.busy === 'download', disabled: !!file.busy || !card.ready, onClick: () => void file.download() },
  ]
  if (file.canShare) actions.push({ label: 'Share card', Icon: ShareNetwork, busy: file.busy === 'share', disabled: !!file.busy || !card.ready, onClick: () => void file.share() })
  return {
    title: <PageHead title="Profile" actions={wide ? [] : actions} />,
    card: (
      <div className="flex flex-col gap-2">
        {file.failed && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save the card. Try again.</p>}
        <HoloMemberCard card={card} />
        {wide && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={!card.ready} onClick={() => setDesigning(true)} className={btn('secondary', 'cta')}><PaintBrush weight="fill" aria-hidden="true" />Design</button>
            <button type="button" disabled={!!file.busy || !card.ready} onClick={() => void file.download()} className={btn('secondary', 'cta')}>{file.busy === 'download' ? <Spinner /> : <DownloadSimple weight="bold" aria-hidden="true" />}Download</button>
          </div>
        )}
        <CardStudio card={card} open={designing} onClose={() => setDesigning(false)} />
      </div>
    ),
  }
}

/** "This is me at this gym": the member card, their numbers, then what the gym holds about them. The birthday is
 *  saved through set_my_details (profiles has no direct update); name, email and phone are changed at the front desk. */
export function MyDetailsForm({ name, email, phone, health, account, foot }: { name: string | null; email: string | null; phone: string | null; health: ReactNode; account: ReactNode; /** Last on the page: log out. */ foot: ReactNode }) {
  const [open, setOpen] = useState<'details' | 'health' | 'account' | null>(null)
  const wide = useWide()
  const feedback = useFeedback()
  const parts = useCardParts()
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
  // The card already says the name, the date they joined and the gender; a phone does not repeat them.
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
    return <li key={label}>{onClick ? <button type="button" onClick={onClick} className={`kit-row ${cls} -mx-2 !w-[calc(100%+1rem)] rounded-[var(--radius-sm)] px-2`}>{inner}</button> : <div className={cls}>{inner}</div>}</li>
  }
  const facts = (
    <>
      {mine.isLoadingError && <p role="alert" className="py-2 text-base">Couldn’t load. Try again.</p>}
      <ul className="grid gap-1 xl:grid-cols-2 xl:gap-x-8">
        {wide && name && fact('Name', name)}
        {phone && fact('Phone', phone)}
        {email && fact('Email', email)}
        {fact('Birthday', currentDob ? formatDate(`${currentDob}T00:00:00+05:30`) : null, openBirthday)}
        {fact('Address', mine.data?.address, openCard)}
        {wide && since && fact('Joined', sinceText(since))}
        {fact('Gender', GENDER_LABEL[mine.data?.gender ?? ''] ?? 'Not set')}
      </ul>
      <p className="kit-note mt-2 text-base">Anything else wrong? Ask the front desk.</p>
    </>
  )
  const journey = (
    <button type="button" onClick={() => setSharing(true)} className={btn('secondary', 'cta', 'w-full')}>
      <ImageSquare weight="fill" aria-hidden="true" />Share your journey
    </button>
  )
  const body = !yoga && <><BodyGroup userId={userId!} /><LiftsGroup /></>
  const coach = !yoga && trainer && (
    <RowGroup className="kit-panel" title="My trainer">
      <Row title={trainer.display_name} avatar={<Avatar name={trainer.display_name} path={trainer.public_avatar_path} />} to="/member/trainer"
        menu={<Link to="/member/chat" aria-label="Chat with trainer" className="kit-tone-orange kit-card kit-press grid size-12 shrink-0 place-items-center rounded-full"><ChatCircle size={22} weight="fill" aria-hidden="true" /></Link>} />
    </RowGroup>
  )
  const settings = (
    <RowGroup className="kit-panel" title="Settings">
      {!wide && <Row title="My details" icon={IdentificationCard} onClick={() => setOpen('details')} />}
      <Row title="Health" icon={Heartbeat} onClick={() => setOpen('health')} />
      <Row title="Account" icon={UserGear} onClick={() => setOpen('account')} />
      {/* The PC rail has no More, where feedback lives on a phone. */}
      {wide && <Row title="Send feedback" icon={ChatTeardropText} onClick={feedback.show} />}
    </RowGroup>
  )
  return (
    <>
      {parts.title}
      {wide ? (
        // Left: who you are and what you can change. Right: your numbers, then what the gym holds about you.
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-[var(--tile-gap)]">
          <div className="flex flex-col gap-[var(--tile-gap)]">{parts.card}{journey}{settings}{foot}</div>
          <div className="flex min-w-0 flex-col gap-[var(--tile-gap)]">
            <Strip yoga={yoga} />
            {body && <div className="grid grid-cols-2 gap-[var(--tile-gap)]">{body}</div>}
            {coach}
            <section aria-label="Details" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
              <div className="mb-2 flex items-center gap-4">
                {mine.data?.avatar_path && <Avatar name={name} path={mine.data.avatar_path} big zoom />}
                <h2 className="text-lg font-extrabold leading-6">Details</h2>
              </div>
              {facts}
            </section>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">{parts.card}<Strip yoga={yoga} />{journey}{body}{coach}{settings}{foot}</div>
      )}
      <JourneySheet open={sharing} onClose={() => setSharing(false)} />
      <FeedbackSheet {...feedback.sheet} />

      <Sheet open={open === 'details' && !wide} onClose={() => setOpen(null)} title="My details">
        {mine.data?.avatar_path && <div className="mb-4"><Avatar name={name} path={mine.data.avatar_path} big zoom /></div>}
        {facts}
      </Sheet>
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
          <TextAreaField label="Address" name="my-address" rows={3} maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} autoFocus={!touchFirst()} />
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
