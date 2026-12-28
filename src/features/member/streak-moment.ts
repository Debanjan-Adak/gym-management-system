import { useEffect, useState } from 'react'
import { buzz, calm, cssMs } from '@/lib/motion'
import { todayIST } from './dates'

// The streak moment on Home: once a day per person on this device, when today's visit adds a day to the streak.

/** `playedOn`: the IST day the moment last played. `ready`: the streak is worked out from real data. */
export const shouldPlay = (s: { ready: boolean; visitedToday: boolean; streak: number; today: string; playedOn: string | null }) =>
  s.ready && s.visitedToday && s.streak >= 1 && s.playedOn !== s.today

/** Day 3 and the round marks throw sparks too. */
export const throwsSparks = (streak: number) => [3, 5, 10, 25, 50, 100].includes(streak)

const key = (userId: string) => `streak-played:${userId}`
// Without storage it counts as played: better never than on every reload.
const playedOn = (userId: string, today: string) => { try { return localStorage.getItem(key(userId)) } catch { return today } }

/** The number roll lands (ms) after the roll starts: the .digit-in animation in index.css. */
const ROLL_MS = 340

/** `playing`: the card is in the sequence. `count`: the number to show, one less until the roll. `moment`: the streak
 *  grew today and was seen on this visit, so it can be shared. */
export function useStreakMoment(userId: string, { ready, visitedToday, streak }: { ready: boolean; visitedToday: boolean; streak: number }) {
  const today = todayIST()
  const [moment, setMoment] = useState<{ day: string; streak: number; step: 'start' | 'roll' | 'done' } | null>(null)
  // Decided while rendering, so the first frame with data is already the starting pose.
  if (moment?.day !== today && ready && visitedToday && shouldPlay({ ready, visitedToday, streak, today, playedOn: playedOn(userId, today) })) {
    setMoment({ day: today, streak, step: calm() ? 'done' : 'start' })
  }
  const day = moment?.day
  useEffect(() => {
    if (!day) return
    try { localStorage.setItem(key(userId), day) } catch { /* storage is off: nothing to remember */ }
    if (calm()) return
    const roll = 2 * cssMs('--dur-fast') // the circle fills, then its check draws
    const step = (to: 'roll' | 'done') => setMoment((m) => m && { ...m, step: to })
    const timers = [setTimeout(() => step('roll'), roll), setTimeout(() => buzz(), roll + ROLL_MS), setTimeout(() => step('done'), roll + ROLL_MS + 500)]
    return () => timers.forEach(clearTimeout)
  }, [day, userId])
  const playing = !!moment && moment.step !== 'done' && moment.streak === streak
  return { playing, count: playing && moment.step === 'start' ? streak - 1 : streak, moment: moment?.step === 'done' && moment.streak === streak }
}
