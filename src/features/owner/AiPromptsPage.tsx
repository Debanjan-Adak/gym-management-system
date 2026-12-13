import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { primaryBtn, TextAreaField } from '@/components/shared/Field'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/database.types'

// The owner's own instructions for each markr. Intelligence job (public.ai_prompts). The markr-ai Edge Function puts
// its fixed safety rules and answer format after this text, so those always win; an empty box uses the built-in default.

type Task = Database['public']['Enums']['ai_feature_type']
const JOBS: { task: Task; title: string }[] = [
  { task: 'GYM_ANALYSIS', title: 'Business analysis (Overview)' },
  { task: 'WORKOUT_PLAN', title: 'Workout drafts (trainers)' },
  { task: 'NUTRITION_REPORT', title: 'Nutrition report (members)' },
]

function usePrompts() {
  return useQuery({
    queryKey: ['owner', 'ai-prompts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('ai_prompts').select('task, prompt, updated_at')
      if (error) throw error
      return new Map(data.map((r) => [r.task, r]))
    },
  })
}

function useSavePrompt() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ task, prompt }: { task: Task; prompt: string }) => {
      if (!prompt.trim()) {
        const { error } = await supabase.from('ai_prompts').delete().eq('task', task)
        if (error) throw error
        return
      }
      const me = (await supabase.auth.getUser()).data.user?.id ?? null
      const { error } = await supabase.from('ai_prompts').upsert({ task, prompt: prompt.trim(), updated_at: new Date().toISOString(), updated_by: me })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['owner', 'ai-prompts'] }),
  })
}

function PromptCard({ task, title, saved }: { task: Task; title: string; saved: string }) {
  const save = useSavePrompt()
  const [text, setText] = useState(saved)
  useEffect(() => setText(saved), [saved])
  const dirty = text.trim() !== saved.trim()
  return (
    <section className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <TextAreaField id={`p-${task}`} label={title} rows={6} maxLength={4000} value={text} onChange={(e) => { save.reset(); setText(e.target.value) }} placeholder="Built-in instructions are used while this is empty" />
      <div className="mt-3 flex items-center justify-end gap-3">
        <span aria-live="polite" className="mr-auto text-sm">
          {save.isError ? <span className="text-[var(--danger)]">Couldn’t save</span> : dirty ? <span className="text-muted-foreground">Unsaved changes</span> : save.isSuccess ? <span className="text-[var(--success)]">Saved</span> : null}
        </span>
        <span className="text-xs tabular-nums text-[var(--text-faint)]">{text.length}/4000</span>
        <button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate({ task, prompt: text })} className={primaryBtn}>
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </section>
  )
}

export default function AiPromptsPage() {
  const prompts = usePrompts()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">markr. Intelligence</h1>
      {prompts.isPending ? (
        <SkeletonCard className="h-64 rounded-[var(--radius-lg)]" />
      ) : prompts.isError ? (
        <p role="alert">Couldn’t load the instructions</p>
      ) : (
        <div className="flex flex-col gap-4">
          {JOBS.map((j) => <PromptCard key={j.task} task={j.task} title={j.title} saved={prompts.data.get(j.task)?.prompt ?? ''} />)}
        </div>
      )}
    </>
  )
}
