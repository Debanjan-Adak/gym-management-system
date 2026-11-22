import { SignIn } from '@phosphor-icons/react'
import { DotUnits } from '@/components/shared/Figure'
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
      className="flex items-center gap-4 rounded-[var(--radius-lg)] bg-[var(--success)] p-4 text-black"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-black/10">
        <SignIn size={26} weight="bold" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="font-heading text-2xl font-black leading-tight">You're in the gym</p>
        <p className="text-sm">
          Checked in at {shortTime(open.check_in)}
        </p>
        <p className="dot-num mt-1 text-lg" aria-label="Time in the gym so far">
          <DotUnits text={formatDuration(open.check_in, new Date(now).toISOString())} />
        </p>
      </div>
    </section>
  )
}
