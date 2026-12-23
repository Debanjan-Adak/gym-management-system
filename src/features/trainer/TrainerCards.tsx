import { ChatCircle, Clock, NotePencil, ThumbsDown, UserFocus, WarningCircle } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Block } from '@/components/kit'
import { SlidePager } from '@/components/shared/SlidePager'
import { useMyChats } from '@/features/chat/chat-api'
import { ClosedSlide } from '@/features/member/HomeCards'
import { SlideButton } from '@/features/member/SlideButton'
import { SlideWords } from '@/features/member/SlideWords'
import { useNextClosure } from '@/features/member/useHomeSlides'
import { todayIst } from '@/features/owner/ist'
import { formatDuration } from '@/lib/format'
import { shortTime } from '@/lib/short'
import { useNow } from '@/lib/useNow'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { useLocalDrafts } from './local-drafts'
import { dayHeading, istDay, splitSessions } from './sessions'
import { useAppointments, useMyClients, useTrainerWorkouts } from './trainer-api'
import { useNames } from './trainer-names'
import { clientToCheck, trainerSlides, type TrainerSlide } from './trainer-slides'

// The trainer's Home cards: the same card as on the member's Home, showing what waits for the trainer. One colour for each
// kind: sessions green, closed yellow, to mark pink, not right orange, chats lilac, a client blue, drafts brown.

const WEEK_MS = 7 * 86_400_000

/** At most four cards. They are held back until everything has loaded, so none pops in later. */
export function TrainerCards({ onBook }: { onBook: () => void }) {
  const appts = useAppointments()
  const clients = useMyClients()
  const workouts = useTrainerWorkouts()
  const chats = useMyChats()
  const local = useLocalDrafts().drafts
  const { closure, loading: closureLoading } = useNextClosure()
  const names = useNames()
  const now = useNow()
  const today = todayIst()
  const reducedMotion = useReducedMotion()
  if (appts.isPending || clients.isPending || workouts.isPending || chats.isPending || closureLoading) return <Block tone="low" size="hero" label="Your day" loading className="h-full" />

  const { upcoming, past } = splitSessions(appts.data ?? [], now)
  const next = upcoming[0]?.rows[0]
  const on = !!next && Date.parse(next.starts_at) <= now
  const toMark = past.filter((a) => a.status === 'SCHEDULED').length
  const disputed = (workouts.data ?? []).find((w) => w.workout_confirmations[0]?.response === 'DISPUTED' && now - Date.parse(w.session_date) < WEEK_MS)
  const unread = (chats.data ?? []).filter((c) => c.unread_count > 0)
  const check = clientToCheck(clients.data ?? [], today, istDay)
  const saved = (workouts.data ?? []).filter((w) => w.status === 'DRAFT')
  const drafts = saved.length + local.length
  const who = (id: string | undefined) => names.get(id ?? '') ?? 'Client'

  const { slides, auto } = trainerSlides({
    session: !next ? null : on ? 'now' : istDay(next.starts_at) === today ? 'today' : 'later',
    closed: closure ? (closure.now ? 'today' : 'soon') : null,
    toMark: toMark > 0, disputed: !!disputed, unread: unread.length > 0, client: !!check, drafts: drafts > 0, reducedMotion,
  })

  const session = () => {
    // A failed load says so; it must never read as an empty day.
    if (appts.isError) return <Block tone="low" size="hero" icon={Clock} label="Sessions" to="/trainer/schedule" visual={<SlideWords button="Open schedule">Couldn’t load sessions</SlideWords>} />
    if (!next) return <Block tone="low" size="hero" icon={Clock} label="Sessions" onOpen={onBook} visual={<SlideWords button="Book a session">Nothing booked</SlideWords>} />
    const name = who(next.member_user_id)
    if (on) return <Block tone="low" size="hero" icon={Clock} label="On now" to={`/trainer/clients/${next.member_user_id}`} visual={<SlideWords line={`Until ${shortTime(next.ends_at)}`} button="Open client">{name}</SlideWords>} />
    if (istDay(next.starts_at) === today) return (
      <Block tone="low" size="hero" icon={Clock} label="Next session in" to="/trainer/schedule" className="kit-stack"
        figure={formatDuration(new Date(now).toISOString(), next.starts_at)} note={`${shortTime(next.starts_at)} with ${name}`} visual={<SlideButton>Open schedule</SlideButton>} />
    )
    return <Block tone="low" size="hero" icon={Clock} label="Next session" to="/trainer/schedule" visual={<SlideWords line={`With ${name}`} button="Open schedule">{`${dayHeading(istDay(next.starts_at), today)}, ${shortTime(next.starts_at)}`}</SlideWords>} />
  }
  const CARD: Record<TrainerSlide, () => ReactNode> = {
    session,
    closed: () => <ClosedSlide to="/trainer/schedule" button="See schedule" />,
    mark: () => (
      <Block tone="pink" size="hero" icon={WarningCircle} label="To mark" to="/trainer/schedule" className="kit-stack"
        figure={String(toMark)} unit={toMark === 1 ? 'session' : 'sessions'} note="Done or no show" visual={<SlideButton>Mark them</SlideButton>} />
    ),
    disputed: () => disputed && (
      <Block tone="orange" size="hero" icon={ThumbsDown} label="Workout not right" to="/trainer/workouts"
        visual={<SlideWords line={disputed.workout_confirmations[0]?.member_comment ?? disputed.title} button="See workout">{who(disputed.member_user_id)}</SlideWords>} />
    ),
    chat: () => (
      <Block tone="lilac" size="hero" icon={ChatCircle} label="Unread chats" to={unread.length === 1 ? `/trainer/chat/${unread[0].conversation_id}` : '/trainer/chat'}
        visual={<SlideWords button="Reply">{unread.length === 1 ? unread[0].other_name ?? 'Client' : `${unread.length} chats waiting`}</SlideWords>} />
    ),
    client: () => check && (
      <Block tone="blue" size="hero" icon={UserFocus} label={check.why === 'ending' ? 'Plan ending' : 'Not seen lately'} to={`/trainer/clients/${check.client.member_user_id}`}
        visual={<SlideWords line={check.why === 'away' ? `Last here ${check.days} days ago` : check.days === 0 ? 'Ends today' : check.days === 1 ? 'Ends tomorrow' : `Ends in ${check.days} days`} button="Open client">{who(check.client.member_user_id)}</SlideWords>} />
    ),
    draft: () => (
      <Block tone="brown" size="hero" icon={NotePencil} label="Not sent yet" to="/trainer/workouts"
        visual={<SlideWords button="See drafts">{drafts === 1 ? (saved[0]?.title ?? local[0]?.title) : `${drafts} workout drafts`}</SlideWords>} />
    ),
  }
  return <SlidePager label="Highlights" auto={auto} pages={slides.map((s) => ({ key: s, node: CARD[s]() }))} />
}
