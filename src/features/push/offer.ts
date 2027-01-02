import { create } from 'zustand'

const NOT_NOW = 'push.notnow'
export const saidNotNow = () => { try { return localStorage.getItem(NOT_NOW) === '1' } catch { return true } }
export const sayNotNow = () => { try { localStorage.setItem(NOT_NOW, '1') } catch { /* storage blocked */ } }

/** Set at a moment when alerts would help (PushBridge decides whether to show anything). */
export const useOffer = create<{ asked: boolean; ask: () => void; done: () => void }>((set) => ({
  asked: false,
  ask: () => set({ asked: true }),
  done: () => set({ asked: false }),
}))
