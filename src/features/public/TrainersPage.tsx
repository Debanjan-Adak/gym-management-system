import { QueryList } from '@/components/shared/QueryState'
import type { Json } from '@/lib/supabase/database.types'
import { useTrainers } from './api'
import { TrainerResults } from './TrainerResults'

// verified_qualifications is jsonb; render only what is clearly a title.
function qualificationTitles(value: Json): string[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((q) => {
    if (typeof q === 'string') return [q]
    if (q && typeof q === 'object' && !Array.isArray(q)) {
      const t = q.certificate_title ?? q.title ?? q.name
      return typeof t === 'string' ? [t] : []
    }
    return []
  })
}

export default function TrainersPage() {
  const query = useTrainers()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Trainers</h1>
      <QueryList query={query} emptyTitle="Our trainers will be listed here">
        {(trainers) => (
          <ul className="flex flex-col gap-[var(--tile-gap)] pc-list">
            {trainers.map((t) => {
              const quals = qualificationTitles(t.verified_qualifications)
              const specs = t.specializations ?? []
              return (
                <li key={t.public_id} className="cv-auto rounded-[var(--radius-lg)] kit-tone-ink kit-card p-4">
                  <h2 className="text-lg font-extrabold">{t.display_name}</h2>
                  {t.experience_years != null && <p className="text-sm text-muted-foreground">{t.experience_years} years of experience</p>}
                  {t.bio && <p className="mt-3 text-sm">{t.bio}</p>}
                  {specs.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {specs.map((s) => (
                        <li key={s} className="rounded-full bg-background px-3 py-1 text-xs font-medium">{s}</li>
                      ))}
                    </ul>
                  )}
                  {quals.length > 0 && <p className="mt-3 text-sm text-muted-foreground">Verified: {quals.join(' · ')}</p>}
                  {t.public_id && <TrainerResults publicId={t.public_id} />}
                </li>
              )
            })}
          </ul>
        )}
      </QueryList>
    </>
  )
}
