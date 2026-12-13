import { Sparkle } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatAgo } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { callFunction } from '@/lib/supabase/functions'

// markr. Intelligence on the owner Overview: a plain-language read of the gym's own figures (totals only, no names),
// made by the markr-ai Edge Function and saved in ai_reports.

type Analysis = { summary: string; findings: string[]; actions: string[] }
type Reply = { success: boolean; error?: string; data?: Analysis }

function useLatestAnalysis() {
  return useQuery({
    queryKey: ['owner', 'markr', 'latest'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ai_reports')
        .select('id, period_start, period_end, report_data, created_at')
        .eq('report_type', 'GYM_ANALYSIS')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data ? { ...data, report: data.report_data as unknown as Analysis } : null
    },
  })
}

function useAnalyze() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (days: 30 | 90) => {
      const { data } = await callFunction<Reply>('markr-ai', { asUser: true, body: { task: 'gym_analysis', params: { days } } })
      if (!data.success || !data.data) throw new Error(data.error ?? 'markr. Intelligence could not answer. Try again.')
      return data.data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['owner', 'markr'] }),
  })
}

function Report({ r }: { r: Analysis }) {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-base leading-relaxed">{r.summary}</p>
      <section aria-labelledby="mk-findings">
        <h3 id="mk-findings" className="mb-2 font-extrabold">What the numbers say</h3>
        <ul className="flex flex-col gap-2">
          {r.findings.map((f) => <li key={f} className="rounded-[var(--radius-md)] bg-[var(--surface-2)] p-3 text-sm">{f}</li>)}
        </ul>
      </section>
      {r.actions.length > 0 && (
        <section aria-labelledby="mk-actions">
          <h3 id="mk-actions" className="mb-2 font-extrabold">Try this month</h3>
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
            {r.actions.map((a) => <li key={a}>{a}</li>)}
          </ol>
        </section>
      )}
    </div>
  )
}

export function MarkrTile() {
  const [open, setOpen] = useState(false)
  const [days, setDays] = useState<30 | 90>(30)
  const latest = useLatestAnalysis()
  const analyze = useAnalyze()
  const shown = analyze.data ?? latest.data?.report
  const chip = 'min-h-11 rounded-full border px-4 text-sm font-semibold aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background'

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="tile col-span-2 flex min-h-24 items-center gap-4 rounded-[var(--radius-lg)] border bg-card p-4 text-left lg:col-span-4 lg:p-5"
      >
        <Sparkle size={28} weight="fill" className="shrink-0 text-accent" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-extrabold">Analyze with markr. Intelligence</span>
          {latest.data && <span className="block truncate text-sm text-muted-foreground">Last report {formatAgo(latest.data.created_at)}</span>}
        </span>
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="markr. Intelligence"
        footer={
          <button type="button" onClick={() => analyze.mutate(days)} disabled={analyze.isPending} className={primaryBtn}>
            {analyze.isPending ? 'Analyzing…' : shown ? 'Analyze again' : 'Analyze'}
          </button>
        }
      >
        <div className="flex flex-col gap-5">
          <div role="radiogroup" aria-label="Period" className="flex gap-2">
            <button type="button" role="radio" aria-checked={days === 30} onClick={() => setDays(30)} className={chip}>Last 30 days</button>
            <button type="button" role="radio" aria-checked={days === 90} onClick={() => setDays(90)} className={chip}>Last 90 days</button>
          </div>
          {analyze.isError && <p role="alert" className="text-sm text-[var(--danger)]">{analyze.error.message}</p>}
          {analyze.isPending ? (
            <SkeletonCard className="h-64 rounded-[var(--radius-md)]" label="Analyzing" />
          ) : shown ? (
            <Report r={shown} />
          ) : latest.isPending ? (
            <SkeletonCard className="h-40 rounded-[var(--radius-md)]" />
          ) : (
            <p className="text-sm text-muted-foreground">No report yet</p>
          )}
        </div>
      </Sheet>
    </>
  )
}
