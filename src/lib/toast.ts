import { create } from 'zustand'
import { buzz } from './motion'

/** `in` and `out` are the gym door; `done` is something saved, `bad` something that failed; `info` is anything else. */
export type Toast = { id: number; tone: 'in' | 'out' | 'info' | 'done' | 'bad'; title: string; body?: string; /** A button on the toast. */ action?: { label: string; run: () => void }; /** Stays until dismissed. */ sticky?: boolean }

type ToastState = {
  toasts: Toast[]
  push: (t: Omit<Toast, 'id'>) => void
  dismiss: (id: number) => void
  clear: () => void
}

let nextId = 1

/** Small UI-only store for the pop-up messages at the top of the screen. Keeps the latest three. */
export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (t) => set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id: nextId++ }] })),
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  clear: () => set({ toasts: [] }),
}))

/** Show a toast from anywhere (no hook needed). */
export const toast = (t: Omit<Toast, 'id'>) => {
  if (t.tone !== 'info') buzz(t.tone === 'bad' ? [20, 40, 20] : 10)
  useToasts.getState().push(t)
}
