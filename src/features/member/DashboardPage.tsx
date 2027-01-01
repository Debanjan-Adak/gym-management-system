import { SlidePager } from '@/components/shared/SlidePager'
import { FoodCard } from './FoodCard'
import { ArrowClockwise, ArrowUpRight, Barbell, Fire, ShareNetwork, UsersThree } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { Block, PageHead, Row, RowGroup, WeekDots } from '@/components/kit'
import { Digits } from '@/components/shared/Figure'
import { btn } from '@/components/shared/styles'
import { formatAgo } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { useFeed } from '../community/community-api'
import { useStreaks, useWeekDays } from './ActivityCalendar'
import { useMyProfile, useMyVisitTimes, useUserId, useYoga } from './api'
import { ClassDays } from '../yoga/ClassDays'
import { RankCard } from './RankCard'
import { RecordCard } from './RecordCard'
import { ArrivalVoteCard } from './ArrivalVoteCard'
import { visitDate } from './attendance-stats'
import { HomeCarousel } from './HomeCarousel'
import { OccupancyCard } from './OccupancyCard'
import { setsText } from './sets'
import { throwsSparks, useStreakMoment } from './streak-moment'
import { JourneySheet } from '../journey/JourneySheet'
import { UpcomingSessions } from './UpcomingSessions'
import { useHomeSlides } from './useHomeSlides'

/** "Hi Sahil": the first name when there is one, otherwise the part of the email before the @ or a dot. */
function greetingName(data: ReturnType<typeof useMyProfile>['data']) {
  const name = data?.full_name?.trim().split(/\s+/)[0] ?? data?.email?.split('@')[0].split(/[._-]/)[0] ?? ''
  return name ? [...name][0].toUpperCase() + [...name].slice(1).join('') : ''
}

/** Where the sparks fly to, from the middle of the flame. */
const SPARKS = [[-22, -3], [-15, -18], [1, -24], [17, -17], [21, -1]]

/** This week's visits (in yoga mode, the last three weekends) and the streak. The whole card opens Attendance. */
function WeekCard() {
  const query = useMyVisitTimes()
  const days = new Set((query.data ?? []).map((v) => visitDate(v.check_in)))
  const { current, visitedToday, pending } = useStreaks(days)
  const week = useWeekDays(days)
  const { yoga } = useYoga()
  const name = yoga ? 'Class streak' : 'This week'
  const loading = query.isPending || pending
  const unit = `${yoga ? 'class' : 'day'} streak`
  const title = loading ? name : current > 0 ? `${current} ${unit}` : 'No streak yet'
  const [sharing, setSharing] = useState(false)
  const { playing, count, moment } = useStreakMoment(useUserId(), { ready: !loading && !query.isLoadingError, visitedToday, streak: current })
  return (
    <section aria-label={name} className="kit-tone-ink kit-card relative flex grow flex-col justify-center gap-4 rounded-[var(--radius-lg)] p-4">
      {query.isLoadingError ? (
        <div role="alert">
          <p className="text-base font-bold">Couldn’t load your visits. Try again.</p>
          <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'md', 'mt-4')}>Try again</button>
        </div>
      ) : (
        <>
          <Link to="/member/attendance" aria-label={`Attendance, ${title}`} className="kit-cover" />
          <p className="flex items-center gap-2 text-lg font-black leading-6">
            <span className="pointer-events-none relative shrink-0">
              <Fire size={28} weight="fill" aria-hidden="true" className={`block ${!loading && count > 0 ? 'text-[var(--visit)]' : 'text-muted-foreground'} ${playing ? 'streak-flame' : ''}`} />
              {playing && throwsSparks(current) && SPARKS.map(([x, y]) => <span key={x} aria-hidden="true" className="streak-spark" style={{ '--x': `${x}px`, '--y': `${y}px` } as CSSProperties} />)}
            </span>
            {playing ? (
              // One span, so the row's gap stays where it is. "day streak" moves once at most: with the roll, when 9 becomes 10.
              <span><Digits text={String(count)} /> {unit}</span>
            ) : title}
            {/* The viewBox is cut to the drawing, so the arrow ends at the card's padding. */}
            <ArrowUpRight size={14} weight="bold" viewBox="52 52 152 152" className="kit-go ml-auto mr-[3.4px] shrink-0" aria-hidden="true" />
          </p>
          <WeekDots label={yoga ? 'Last three weekends' : undefined} days={week} loading={loading} arrive={playing} />
          {/* Above the link that covers the card. */}
          {moment && (
            <button type="button" onClick={() => setSharing(true)} className={btn('secondary', 'md', 'relative z-10 self-start')}>
              <ShareNetwork weight="fill" aria-hidden="true" />Share
            </button>
          )}
          <JourneySheet open={sharing} onClose={() => setSharing(false)} moment={{ hero: 'streak' }} />
        </>
      )}
    </section>
  )
}

/** The workouts your trainer sent, one page each, swiped sideways: the ones waiting for you first, then the newest. */
function WorkoutsBlock() {
  const userId = useUserId()
  const { data, isPending, isLoadingError: isError, refetch } = useQuery({
    queryKey: ['member', userId, 'workouts', 'home'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, title, workout_exercises(id, exercise_order, exercise_name, sets, reps), workout_confirmations(response)')
        .eq('status', 'SUBMITTED')
        .order('session_date', { ascending: false })
        .limit(10)
      if (error) throw error
      return data
    },
  })
  const isWaiting = (w: { workout_confirmations: unknown[] }) => w.workout_confirmations.length === 0
  const shown = [...(data ?? [])].sort((a, b) => Number(isWaiting(b)) - Number(isWaiting(a))).slice(0, 3)
  if (shown.length === 0) return (
    <Block
      tone="blue" size="tall" icon={Barbell} label="Workouts" to="/member/workouts" loading={isPending} note={isError ? 'Couldn’t load' : 'None yet'}
      action={isError ? { label: 'Try again', Icon: ArrowClockwise, onClick: () => void refetch() } : undefined}
    />
  )
  // The tile stays still; only the workout inside it slides. The pages sit above the tile's own link, so each is one too.
  return (
    <Block
      tone="blue" size="tall" icon={Barbell} label="Workouts" to="/member/workouts"
      visual={
        <div className="relative z-10 -mx-4">
          <SlidePager label="Workouts" dots="still" pages={shown.map((w) => {
            const exercises = [...w.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order)
            const more = exercises.length - 2
            const foot = [more > 0 ? `${more} more` : '', w.workout_confirmations[0]?.response === 'CONFIRMED' ? 'Done' : ''].filter(Boolean).join(', ')
            return { key: w.id, node: (
              <Link to="/member/workouts" tabIndex={-1} className="block h-full rounded-[inherit] px-4 focus-visible:-outline-offset-2">
                <p className="line-clamp-2 break-words text-lg font-black leading-6">{w.title}</p>
                <ul className="mt-2 flex flex-col divide-y divide-[color-mix(in_srgb,var(--kit-fg)_24%,transparent)]">
                  {exercises.slice(0, 2).map((e) => (
                    <li key={e.id} className="py-2">
                      <p className="line-clamp-2 break-words text-base font-bold leading-5">{e.exercise_name}</p>
                      {!!setsText(e) && <p className="text-base leading-6 tabular-nums">{setsText(e)}</p>}
                    </li>
                  ))}
                </ul>
                {foot && <p className="text-base font-bold leading-6">{foot}</p>}
              </Link>
            ) }
          })} />
        </div>
      }
    />
  )
}

/** The newest post. Left out when the top card is already showing it. */
function CommunityRow() {
  const feed = useFeed()
  if (feed.isLoadingError) return null // a failed load should not push an error onto Home
  const post = feed.data?.[0]
  return (
    <RowGroup title="Community" empty="No posts yet." loading={feed.isPending} skeletonRows={1} className="col-span-2 lg:col-span-4">
      {post && <Row icon={UsersThree} title={post.title} line={`${post.author_label}${post.published_at ? ` · ${formatAgo(post.published_at)}` : ''}`} to="/member/community" />}
    </RowGroup>
  )
}

export default function DashboardPage() {
  const profile = useMyProfile().data
  const name = greetingName(profile)
  // Yoga mode: the class days in place of "coming today", the class streak, and no workouts or trainer sessions.
  const { yoga } = useYoga()
  const highlights = useHomeSlides()
  return (
    <>
      <PageHead title={name ? `Hi ${name}` : 'Hi'} />
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        {yoga ? (
          // The next class, then the other day beside the top card. On a PC these are the left half; the streak, food
          // and the gym are the right, and the two halves end level.
          <>
            <div className="col-span-2 flex min-w-0 flex-col gap-[var(--tile-gap)]">
              <div className="grid grow">
                <ClassDays beside={(narrow) => <HomeCarousel {...highlights} narrow={narrow} />} />
              </div>
              <RankCard className="max-lg:hidden" />
            </div>
            <div className="col-span-2 flex min-w-0 flex-col gap-[var(--tile-gap)] [&>:last-child]:grow">
              <div className="grid"><WeekCard /></div>
              <FoodCard />
              <OccupancyCard size="small" to="/member/occupancy" />
            </div>
            <RankCard className="col-span-2 lg:hidden" />
          </>
        ) : (
          <>
            {/* On a PC the board sits under the top card and takes what height is left beside the tiles. On a phone it is further down. */}
            <div className="col-span-2 flex min-w-0 flex-col gap-[var(--tile-gap)]">
              <div className="min-w-0 empty:hidden">
                <HomeCarousel {...highlights} />
              </div>
              <RankCard className="grow max-lg:hidden" />
            </div>
            <div className="min-w-0 [&>*]:h-full"><WorkoutsBlock /></div>
            <div className="grid min-w-0 grid-rows-2 gap-[var(--tile-gap)] [&>*]:h-full">
              <ArrivalVoteCard />
              <OccupancyCard size="small" to="/member/occupancy" />
            </div>
            <div className="col-span-2 grid min-w-0 gap-[var(--tile-gap)] lg:col-span-4 lg:grid-cols-2">
              <RecordCard />
              <FoodCard />
              <div className="grid lg:col-span-2"><WeekCard /></div>
              <RankCard className="lg:hidden" />
            </div>
            <UpcomingSessions />
          </>
        )}
        {!highlights.loading && !highlights.slides.includes('post') && <CommunityRow />}
      </div>
    </>
  )
}
