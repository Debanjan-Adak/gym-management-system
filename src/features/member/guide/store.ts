import { create } from 'zustand'
import type { GuideTask } from './tasks'

type GuideState = { task: GuideTask | null; step: number; start: (t: GuideTask) => void; next: () => void; stop: () => void }

export const useGuide = create<GuideState>((set) => ({
  task: null,
  step: 0,
  start: (task) => set({ task, step: 0 }),
  next: () => set((s) => ({ step: s.step + 1 })),
  stop: () => set({ task: null, step: 0 }),
}))
