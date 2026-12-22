import { SlideButton } from './SlideButton'
import { FoodCard } from './FoodCard'
import { ArrowClockwise, Barbell, Fire, UsersThree } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Block, PageHead, Row, RowGroup, WeekDots } from '@/components/kit'
import { Avatar } from '@/components/shared/ListCard'
import { btn } from '@/components/shared/styles'
import { formatAgo } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { useFeed } from '../community/community-api'
import { useStreaks, useWeekDays } from './ActivityCalendar'
import { isWeekendIST, useMyProfile, useMyVisitTimes, useUserId, useYogaOnly } from './api'
import { ArrivalVoteCard } from './ArrivalVoteCard'
import { visitDate } from './attendance-stats'
import { HomeCarousel } from './HomeCarousel'
import { InGymBanner } from './InGymBanner'
import { OccupancyCard } from './OccupancyCard'
import { setsText } from './sets'
import { UpcomingSessions } from './UpcomingSessions'
import { useHomeSlides } from './useHomeSlides'

/** "Hi Sahil": the first name when there is one, otherwise the part of the email before the @ or a dot. */
function greetingName(data: ReturnType<typeof useMyProfile>['data']) {
  const name = data?.full_name?.trim().split(/\s+/)[0] ?? data?.email?.split('@')[0].split(/[._-]/)[0] ?? ''
  return name ? [...name][0].toUpperCase() + [...name].slice(1).join('') : ''
}

/** This week's visits and the streak. The whole card opens Attendance. */
function WeekCard() {
  const query = useMyVisitTimes()
  const days = new Set((query.data ?? []).map((v) => visitDate(v.check_in)))
  const { current } = useStreaks(days)
  const week = useWeekDays(days)
  const title = query.isPending ? 'This week' : current > 0 ? `${current} day streak` : 'No streak yet'
  return (
    <section aria-label="This week" className="kit-tone-ink kit-card kit-enter relative flex grow flex-col justify-center gap-4 rounded-[var(--radius-lg)] p-4">
      {query.isError ? (
        <div role="alert">
          <p className="text-base font-bold">Couldn’t load your visits. Try again.</p>
          <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'md', 'mt-4')}>Try again</button>
        </div>
      ) : (
        <>
          <Link to="/member/attendance" aria-label={`Attendance, ${title}`} className="kit-cover" />
          <p className="flex items-center gap-2 text-lg font-black leading-6">
            <Fire size={28} weight="fill" aria-hidden="true" className={`shrink-0 ${current > 0 ? 'text-[var(--visit)]' : 'text-muted-foreground'}`} />
            {title}
          </p>
          <WeekDots days={week} loading={query.isPending} />
        </>
      )}
    </section>
  )
}

/** The workout your trainer sent: the newest one not yet answered, else the newest one. All its exercises,
 *  scrolled inside the tile, or the titles of the waiting workouts when none has any. */
function WorkoutsBlock() {
  const userId = useUserId()
  const { data, isPending, isError, refetch } = useQuery({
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
  const waiting = data?.filter((w) => w.workout_confirmations.length === 0) ?? []
  const pool = waiting.length > 0 ? waiting : (data ?? []).slice(0, 1)
  const next = pool.find((w) => w.workout_exercises.length > 0) ?? pool[0]
  const exercises = [...(next?.workout_exercises ?? [])].sort((a, b) => a.exercise_order - b.exercise_order)
  const lines = exercises.length > 0
    ? exercises.map((e) => ({ id: e.id, over: setsText(e), name: e.exercise_name }))
    : pool.length > 1 ? pool.map((w) => ({ id: w.id, over: '', name: w.title })) : []
  const note = isError ? 'Couldn’t load' : !next ? 'None yet' : next.workout_confirmations[0]?.response === 'CONFIRMED' ? 'Done' : undefined
  return (
    <Block
      tone="blue" size="tall" icon={Barbell} label="Workouts" to="/member/workouts" loading={isPending}
      note={lines.length > 0 ? undefined : (note ?? next?.title)}
      action={isError ? { label: 'Try again', Icon: ArrowClockwise, onClick: () => void refetch() } : undefined}
      visual={lines.length > 0 ? (
        <div>
          {/* The whole workout, scrolled inside the tile. It lies over the tile's own link, so it is one too. */}
          <Link to="/member/workouts" tabIndex={-1} data-scroll className="relative z-[2] block h-44 overflow-y-auto [mask-image:linear-gradient(to_bottom,black_75%,transparent)] [scrollbar-width:none]">
            {exercises.length > 0 && <p className="break-words pb-2 text-base font-extrabold leading-5">{next!.title}</p>}
            <ul className="flex flex-col divide-y divide-[color-mix(in_srgb,var(--kit-fg)_24%,transparent)] pb-8">
              {lines.map((l) => (
                <li key={l.id} className="py-2">
                  {l.over && <p className="text-sm font-semibold leading-5 tabular-nums">{l.over}</p>}
                  <p className="break-words text-base font-bold leading-6">{l.name}</p>
                </li>
              ))}
            </ul>
          </Link>
          <div className="mt-2"><SlideButton>{note === 'Done' ? 'Done' : 'Open'}</SlideButton></div>
        </div>
      ) : undefined}
    />
  )
}

/** The newest post. Left out when the top card is already showing it. */
function CommunityRow() {
  const feed = useFeed()
  if (feed.isError) return null // a failed load should not push an error onto Home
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
  // Yoga only: no streak, workouts or trainer sessions; "I'll be coming" only on Saturday and Sunday.
  const yoga = useYogaOnly()
  const highlights = useHomeSlides()
  return (
    <>
      <PageHead
        title={name ? `Hi ${name}` : 'Hi'}
        avatar={<Link to="/member/profile" aria-label="Your profile" className="hidden size-12 place-items-center rounded-full lg:grid"><Avatar name={profile?.full_name} /></Link>}
      />
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <div className="col-span-2 empty:hidden lg:col-span-4">
          <InGymBanner />
        </div>
        <div className="col-span-2 min-w-0 empty:hidden">
          <HomeCarousel {...highlights} />
        </div>
        {!yoga && <div className="min-w-0 [&>*]:h-full"><WorkoutsBlock /></div>}
        <div className={`grid min-w-0 gap-[var(--tile-gap)] [&>*]:h-full ${yoga ? 'col-span-2 auto-cols-fr grid-flow-col' : 'grid-rows-2'}`}>
          {(!yoga || isWeekendIST()) && <ArrivalVoteCard />}
          <OccupancyCard size="small" to="/member/occupancy" />
        </div>
        <div className="col-span-2 grid min-w-0 gap-[var(--tile-gap)] lg:col-span-4 lg:grid-cols-2">
          <FoodCard />
          {!yoga && <WeekCard />}
        </div>
        {!yoga && <UpcomingSessions />}
        {!highlights.loading && !highlights.slides.includes('post') && <CommunityRow />}
      </div>
    </>
  )
}
