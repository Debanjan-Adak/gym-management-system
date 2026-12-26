import { create } from 'zustand'

export type Mode = 'gym' | 'yoga'
const KEY = 'markr-mode'
/** Whose app was last in yoga mode on this device, so a reload does not flash orange or gym tabs while loading. */
const LAST = 'markr-mode-last'
const device = typeof window === 'undefined' ? null : window.localStorage

/** A yoga plan is always yoga mode; gym + yoga is the member's choice; everything else is gym. */
export function modeFor(planKind: string | null | undefined, choice: Mode) {
  const canSwitch = planKind === 'GYM_YOGA'
  return { yoga: planKind === 'YOGA' || (canSwitch && choice === 'yoga'), canSwitch }
}

/** What a trainer's specialities say: do they teach yoga, and is yoga all they teach. */
export function teaching(specialities: string[]) {
  const yoga = specialities.map((s) => s.toLowerCase().includes('yoga'))
  return { teachesYoga: yoga.includes(true), onlyYoga: yoga.length > 0 && !yoga.includes(false) }
}

/** The gym + yoga member's choice, kept on this device. */
export const useMode = create<{ mode: Mode; set: (m: Mode) => void }>((set) => ({
  mode: device?.getItem(KEY) === 'yoga' ? 'yoga' : 'gym',
  set: (mode) => {
    device?.setItem(KEY, mode)
    set({ mode })
  },
}))

export const lastYoga = (userId: string) => device?.getItem(LAST) === userId

export function rememberYoga(userId: string, yoga: boolean) {
  if (yoga) device?.setItem(LAST, userId)
  else if (lastYoga(userId)) device?.removeItem(LAST)
}

/** Paints the mode on <html> (tokens.css reads data-mode). */
export function paintMode(yoga: boolean) {
  if (yoga) document.documentElement.dataset.mode = 'yoga'
  else delete document.documentElement.dataset.mode
}
