import { SignIn } from '@phosphor-icons/react'
import { formatDuration } from '@/lib/format'
import { useNow } from '@/lib/useNow'
import { useInsideNow } from './api'
import { shortTime } from './dates'

/** Shown only while the member has an open visit. Appears and disappears the moment they tap in or out. */
export function InGymBanner() {
  const { open } = useInsideNow()
  const now = useNow()
  if (!open) return null

  return (
    <section
      role="status"
      aria-live="polite"
      className="kit-tone-ink kit-card flex items-center gap-4 rounded-[var(--radius-lg)] p-4"
    >
      <SignIn size={28} weight="fill" className="shrink-0 text-[var(--success)]" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-lg font-black leading-6">You’re in the gym</p>
        <p className="kit-note text-base">Since {shortTime(open.check_in)}</p>
        <p className="text-base font-bold tabular-nums" aria-label="Time in the gym so far">
          {formatDuration(open.check_in, new Date(now).toISOString())}
        </p>
      </div>
    </section>
  )
}
