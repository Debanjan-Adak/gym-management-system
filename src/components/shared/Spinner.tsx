import { CircleNotch } from '@phosphor-icons/react'

/** A spinning ring. Announced to screen readers as "Loading"; the motion is turned off for people who ask for reduced motion. */
export function Spinner({ size = 32, label = 'Loading' }: { size?: number; label?: string }) {
  return (
    <span role="status" className="inline-flex">
      <CircleNotch size={size} weight="bold" className="animate-spin text-accent motion-reduce:animate-none" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  )
}

/** Centered spinner for whole-screen waits (checking the sign-in, opening a link). */
export function FullScreenSpinner() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <Spinner size={40} />
    </main>
  )
}
