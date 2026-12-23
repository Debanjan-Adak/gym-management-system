import { SlideButton } from './SlideButton'
import { PersonSimpleRun } from '@phosphor-icons/react'
import { Block } from '@/components/kit/Block'
import { PageHead } from '@/components/kit/PageHead'
import { btn, tagOutline } from '@/components/shared/styles'
import { useMyTrainer } from './api'

const initials = (name: string) => name.split(/\s+/).map((w) => [...w][0]).join('').slice(0, 2).toUpperCase()

export default function TrainerPage() {
  const { data, isPending, isError, refetch } = useMyTrainer()
  const name = data?.display_name ?? 'Your trainer'
  return (
    <div className="max-lg:[&>header>div:first-child]:pr-[var(--bell-room,3.5rem)]">
      <PageHead title="My trainer" />
      {isPending ? (
        <Block tone="orange" size="wide" label="Your trainer" loading />
      ) : isError ? (
        <div role="alert" className="kit-tone-ink kit-card flex flex-col items-start gap-3 rounded-[var(--radius-lg)] p-4">
          <p className="text-base font-semibold">Couldn’t load. Try again.</p>
          <button type="button" onClick={() => refetch()} className={btn('secondary', 'lg')}>Try again</button>
        </div>
      ) : !data ? (
        <Block tone="orange" size="wide" icon={PersonSimpleRun} label="Your trainer" figure="–" note="No trainer yet" />
      ) : (
        <div className="flex flex-col gap-2 lg:grid lg:grid-cols-2 lg:items-start [&>.kit-block]:col-span-1">
          <Block tone="orange" size="wide" icon={PersonSimpleRun} label="Your trainer" to="/member/chat"
            visual={
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-4">
                  <span aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-full bg-[var(--occ-fg)] text-2xl font-black text-[var(--kit-bg)]">{initials(name)}</span>
                  <div className="min-w-0">
                    <h2 className="break-words text-3xl font-black leading-9">{name}</h2>
                    {data.experience_years != null && <p className="text-base font-bold">{data.experience_years} {data.experience_years === 1 ? 'year' : 'years'} of coaching</p>}
                  </div>
                </div>
                <SlideButton>Message</SlideButton>
              </div>
            } />
          {(data.bio || data.specializations.length > 0) && (
            <section aria-label="About" className="kit-tone-ink kit-card flex flex-col gap-3 rounded-[var(--radius-lg)] p-4">
              {data.bio && <p className="text-base">{data.bio}</p>}
              {data.specializations.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {data.specializations.map((x) => <li key={x} className={tagOutline}>{x}</li>)}
                </ul>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  )
}
