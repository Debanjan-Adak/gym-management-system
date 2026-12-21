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
/** The markr. dot loader on a black stage: shown while the app signs people in or finds their role. `overlay` covers the page you are on (the login button). */
export function FullScreenSpinner({ overlay = false }: { overlay?: boolean }) {
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  return (
    <main role="status" aria-label="Loading" className={`grid place-items-center bg-black ${overlay ? 'fixed inset-0 z-[100]' : 'min-h-dvh'}`}>
      {still ? <Spinner size={40} /> : <img src="/loader.gif" alt="" width={320} height={138} className="w-[min(320px,70vw)] mix-blend-screen [filter:contrast(1.6)]" />}
    </main>
  )
}
