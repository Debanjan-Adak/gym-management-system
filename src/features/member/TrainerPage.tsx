import { Block } from '@/components/kit/Block'
import { PageHead } from '@/components/kit/PageHead'
import { btn, tagOutline } from '@/components/shared/styles'
import { useMyTrainer } from './api'

export default function TrainerPage() {
  const { data, isPending, isError, refetch } = useMyTrainer()
  return (
    <div className="lg:max-w-3xl max-lg:[&>header>div:first-child]:pr-[var(--bell-room,3.5rem)]">
      <PageHead title="My trainer" />
      {isPending ? (
        <Block tone="orange" size="hero" label="Your trainer" loading />
      ) : isError ? (
        <div role="alert" className="kit-tone-ink kit-card flex flex-col items-start gap-3 rounded-[var(--radius-lg)] p-4">
          <p className="text-base font-semibold">Couldn’t load. Try again.</p>
          <button type="button" onClick={() => refetch()} className={btn('secondary', 'lg')}>Try again</button>
        </div>
      ) : !data ? (
        <Block tone="orange" size="hero" label="Your trainer" figure="–" note="No trainer yet" />
      ) : (
        <div className="flex flex-col gap-2">
          <Block tone="orange" size="hero" label={data.display_name ?? 'Your trainer'}
            figure={data.experience_years != null ? String(data.experience_years) : '–'}
            unit={data.experience_years === 1 ? 'year' : 'years'} note="experience" />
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
