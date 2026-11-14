import { SignIn } from '@phosphor-icons/react'
import { formatDuration, formatTime } from '@/lib/format'
import { useNow } from '@/lib/useNow'
import { useInsideNow } from './api'

/** Shown only while the member has an open visit. Appears and disappears the moment they tap in or out. */
export function InGymBanner() {
  const { open } = useInsideNow()
  const now = useNow()
  if (!open) return null

  return (
    <section
      role="status"
      aria-live="polite"
      className="flex items-center gap-4 rounded-[var(--radius-lg)] bg-[var(--success)] p-4 text-black"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-black/10">
        <SignIn size={26} weight="bold" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="font-heading text-2xl font-black leading-tight">You're in the gym</p>
        <p className="text-sm">
          Checked in at {formatTime(open.check_in)} · {formatDuration(open.check_in, new Date(now).toISOString())} so far
        </p>
      </div>
    </section>
  )
}
