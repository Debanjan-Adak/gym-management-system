import { CaretDown, CaretUp } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { Avatar } from '@/components/shared/ListCard'
import { btn, segItem, segPill, segTrack } from '@/components/shared/styles'
import { pickByKey } from '@/lib/roving'
import { Podium } from '@/components/ui/leaderboard-podium'
import { Score } from '@/components/ui/leaderboard-score'
import { EASE_OUT, calm, gsap } from '@/lib/motion'
import { useYogaBoard, type YogaBoard } from '../yoga/yoga-api'
import { BOARD_LIMIT, useLeaderboardBoard, useYoga, type Board } from './api'
import { nextAbove } from './leaderboard-gap'

const TABS: { board: Board; label: string; empty: string }[] = [
  { board: 'STREAK', label: 'Streak', empty: 'No streaks yet' },
  // Monday 00:00 starts a new week, so this board is empty until the first visit.
  { board: 'WEEK', label: 'This week', empty: 'No visits yet this week' },
  { board: 'ALL', label: 'All time', empty: 'No visits yet' },
]
// Yoga mode: class days in a row, the longest run this month or ever.
const YOGA_TABS: { board: YogaBoard; label: string; empty: string }[] = [
  { board: 'MONTH', label: 'This month', empty: 'No classes yet this month' },
  { board: 'ALL', label: 'All time', empty: 'No classes yet' },
]

type Entry = NonNullable<ReturnType<typeof useLeaderboardBoard>['data']>[number]

/** Places moved since the earlier board: an arrow and the number. Nothing when new to the board or unmoved. */
function Movement({ row, plain }: { row: Entry; plain?: boolean }) {
  const by = row.previous_rank == null ? 0 : row.previous_rank - row.rank
  if (by === 0) return <span className={plain ? 'h-6' : 'w-12 shrink-0'} />
  const Arrow = by > 0 ? CaretUp : CaretDown
  const n = Math.abs(by)
  const colour = plain || row.is_me ? '' : by > 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]'
  return (
    <span role="img" aria-label={`${by > 0 ? 'Up' : 'Down'} ${n} ${n === 1 ? 'place' : 'places'}`} className={`inline-flex shrink-0 items-center justify-center gap-1 text-base font-bold tabular-nums ${plain ? 'h-6' : 'w-12'} ${colour}`}>
      <span data-up={by > 0 || undefined} className="inline-flex"><Arrow size={16} weight="fill" aria-hidden="true" /></span>
      {n}
    </span>
  )
}

/** Rank, the face, the name and the score. `data-row` lets a tab change move the card to its new place. */
const EntryRow = ({ row, yoga }: { row: Entry; yoga: boolean }) => (
  <Row
    title={row.is_me ? `${row.display_name} (you)` : row.display_name}
    line={<Score value={row.value} tail={yoga ? ' in a row' : ''} />}
    avatar={
      <span data-row={row.display_name} data-me={row.is_me || undefined} className="flex shrink-0 items-center gap-2">
        <span role="img" aria-label={`Rank ${row.rank}`} className="w-7 text-center text-lg font-extrabold tabular-nums">{row.rank}</span>
        <Avatar name={row.display_name} />
      </span>
    }
    menu={<Movement row={row} />}
  />
)

/** The member's own card is filled with the accent. */
const MINE = '[&_li:has([data-me])]:![--kit-bg:var(--accent)] [&_li:has([data-me])]:![--kit-fg:var(--accent-fg)] [&_li:has([data-me])]:![--kit-note:var(--accent-fg)] [&_[data-me]_.avatar]:!bg-[var(--occ-fg)] [&_[data-me]_.avatar]:!text-accent'

/** A copy of the member's card held above the tab bar while the real one is out of view. */
function PinnedRow({ row, yoga, anchor, hero }: { row: Entry; yoga: boolean; anchor: RefObject<HTMLDivElement | null>; hero: RefObject<HTMLElement | null> }) {
  const [away, setAway] = useState(false)
  // Not over the podium: it waits until the top card is mostly scrolled past.
  const [onTop, setOnTop] = useState(true)
  useEffect(() => {
    if (!hero.current) return
    const watch = new IntersectionObserver(([entry]) => setOnTop(entry.intersectionRatio >= 0.5), { threshold: 0.5 })
    watch.observe(hero.current)
    return () => watch.disconnect()
  }, [hero])
  useEffect(() => {
    const own = anchor.current?.querySelector('[data-me]')?.closest('li')
    if (!own) return
    // The bottom margin is the space the floating tab bar covers.
    const watch = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting), { rootMargin: '0px 0px -96px 0px', threshold: 0.5 })
    watch.observe(own)
    return () => watch.disconnect()
  }, [anchor, row])
  if (!away || onTop) return null
  // Outside the page, so an animated parent cannot move it. The list already reads this row out.
  return createPortal(
    <ul aria-hidden="true" inert className={`pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+6rem)] z-20 mx-auto max-w-md lg:bottom-4 ${MINE}`}>
      <EntryRow row={row} yoga={yoga} />
    </ul>,
    document.body,
  )
}

export default function LeaderboardPage() {
  const { yoga } = useYoga()
  const tabs: { board: Board | YogaBoard; label: string; empty: string }[] = yoga ? YOGA_TABS : TABS
  const [picked, setBoard] = useState<Board | YogaBoard | null>(null)
  // A pick the other mode does not have falls back to its first tab.
  const tab = tabs.find((t) => t.board === picked) ?? tabs[0]
  const board = tab.board
  const gymBoard = useLeaderboardBoard(yoga ? 'STREAK' : (board as Board), !yoga)
  const yogaBoard = useYogaBoard(yoga ? (board as YogaBoard) : 'ALL', yoga)
  const query = yoga ? yogaBoard : gymBoard
  const streak = useLeaderboardBoard('STREAK', !yoga).data?.find((r) => r.is_me)?.value ?? 0

  const rows = query.data ?? []
  const me = rows.find((r) => r.is_me)
  // The member's own row comes back even when it is outside the list: it gets its own card under it.
  const outside = me && me.rank > BOARD_LIMIT ? me : undefined
  const rest = rows.filter((r) => r !== outside).slice(3)
  // Seven to a group, so no list runs on ungrouped.
  const groups = Array.from({ length: Math.ceil(rest.length / 7) }, (_, i) => rest.slice(i * 7, i * 7 + 7))
  const gap = nextAbove(rows)

  // The board whose rows are on screen: the old one stays until the new one has arrived.
  const list = useRef<HTMLDivElement>(null)
  const hero = useRef<HTMLElement>(null)
  const [shown, setShown] = useState<Board | YogaBoard | null>(null)
  if (!query.isPending && !query.isPlaceholderData && shown !== board) setShown(board)
  const tops = useRef(new Map<string, number>())

  const pick = (next: Board | YogaBoard) => {
    if (next === board) return
    tops.current = new Map([...(list.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])].map((el) => [el.dataset.row!, el.closest('li')!.getBoundingClientRect().top]))
    setBoard(next)
  }

  // Rows come in one after another on a visit, and slide to their new places on a tab change.
  useLayoutEffect(() => {
    if (!shown || calm() || !list.current) return
    const before = tops.current
    const ctx = gsap.context(() => {
      list.current!.querySelectorAll<HTMLElement>('[data-row]').forEach((el, i) => {
        const li = el.closest('li')!
        const old = before.get(el.dataset.row!)
        if (before.size === 0) {
          if (i < 6) gsap.from(li, { y: 16, autoAlpha: 0, duration: 0.25, delay: 0.5 + i * 0.04, ease: EASE_OUT, clearProps: 'all' })
        } else if (old !== undefined) {
          gsap.from(li, { y: old - li.getBoundingClientRect().top, duration: 0.4, ease: EASE_OUT, clearProps: 'transform' })
        } else gsap.from(li, { autoAlpha: 0, duration: 0.25, ease: EASE_OUT, clearProps: 'all' })
        const up = li.querySelector('[data-up]')
        if (up) gsap.to(up, { keyframes: { y: [0, -4, 0, -4, 0] }, duration: 0.4, delay: 0.9, ease: 'none', clearProps: 'transform' })
      })
    })
    return () => ctx.revert()
  }, [shown])

  return (
    <>
      <PageHead
        title="Leaderboard"
        tabs={
          <div role="tablist" aria-label="Board" onKeyDown={pickByKey} className={segTrack}>
            {tabs.map((t) => (
              <button key={t.board} type="button" role="tab" aria-selected={t.board === board} tabIndex={t.board === board ? 0 : -1} onClick={() => pick(t.board)} className={`${segItem(t.board === board)} !text-base ${t.board === board ? segPill : ''}`}>{t.label}</button>
            ))}
          </div>
        }
      />
      <div className="flex flex-col gap-2">
        <section ref={hero} aria-label={`${tab.label}, top three`} aria-busy={query.isPending || undefined} className={`kit-tone-orange kit-card flex min-h-[26.5rem] flex-col justify-between gap-4 overflow-hidden rounded-[var(--radius-lg)] px-2 pt-4 ${query.isPending ? 'skeleton tile-loading' : ''}`}>
          {!yoga && streak >= 2 && <p className="px-2 text-2xl font-black leading-8">Your streak: {streak} days</p>}
          {yoga && me && me.value >= 2 && <p className="px-2 text-2xl font-black leading-8">{board === 'MONTH' ? 'Your best this month' : 'Your best'}: {me.value} days in a row</p>}
          {query.isLoadingError ? (
            <div role="alert" className="mt-auto px-2 pb-4">
              <p className="text-lg font-bold">Couldn’t load the leaderboard. Try again.</p>
              <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'md', 'mt-4')}>Try again</button>
            </div>
          ) : !query.isPending && rows.length === 0 ? (
            <p className="mt-auto px-2 pb-4 text-lg font-bold leading-7">{tab.empty}</p>
          ) : !query.isPending && (
            <div className="mx-auto mt-auto w-full max-w-xl">
              <Podium playKey={shown ?? board} places={rows.slice(0, 3).map((r) => ({ rank: r.rank, name: r.display_name, isMe: r.is_me, value: r.value, extra: <Movement row={r} plain /> }))} />
            </div>
          )}
        </section>
        {/* Its line is held while loading, so the list's heading does not drop when it arrives. */}
        {(gap || query.isPending) && <p className="min-h-6 text-base font-bold">{gap && `${gap.by} ${gap.by === 1 ? 'day' : 'days'} behind ${gap.name}`}</p>}
        {query.isPending && <RowGroup title="Rankings" loading />}
        <div ref={list} className={`flex flex-col gap-2 ${MINE}`}>
          <div className={`grid gap-2 ${groups.length > 1 ? 'lg:grid-cols-2' : ''}`}>
            {groups.map((g, at) => (
              <RowGroup key={at} mark={`Place ${g[0].rank}`} title={g[0].rank === g[g.length - 1].rank ? `Place ${g[0].rank}` : `Places ${g[0].rank} to ${g[g.length - 1].rank}`}>
                {g.map((r) => <EntryRow key={r.display_name + (r.is_me ? '-me' : '')} row={r} yoga={yoga} />)}
              </RowGroup>
            ))}
          </div>
          {outside && <RowGroup title="Your place"><EntryRow row={outside} yoga={yoga} /></RowGroup>}
        </div>
        {me && <PinnedRow row={me} yoga={yoga} anchor={list} hero={hero} />}
      </div>
    </>
  )
}
