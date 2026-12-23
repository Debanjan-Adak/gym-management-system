import type { ReactNode } from 'react'
import type { Tone } from '@/components/kit'
import { TimeRail } from './TimeRail'

/** One session as a solid colour card: who, a pill or menu on the right, and the time rail inside. */
export function SessionCard({ tone, name, when, from, to, answer, children }: { tone: Tone; name: string; when?: string; from: string; to: string; children?: ReactNode; /** Under the times: the buttons that say how it went. */ answer?: ReactNode }) {
  return (
    <div className={`kit-tone-${tone} kit-card flex min-w-0 flex-col gap-2 rounded-[var(--radius-lg)] p-4`}>
      <div className="flex min-h-12 items-center gap-2 [&>button]:!text-[var(--kit-fg)]">
        <div className="min-w-0 flex-1">
          <p className="break-words text-lg font-extrabold leading-6">{name}</p>
          {when && <p className="text-base leading-6">{when}</p>}
        </div>
        {children}
      </div>
      <TimeRail from={from} to={to} />
      {answer}
    </div>
  )
}
