import { useEffect, useState, type ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import type { UseMutationResult } from '@tanstack/react-query'
import { useForm, useWatch, type DefaultValues, type FieldValues, type UseFormReturn } from 'react-hook-form'
import type { z } from 'zod'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { primaryBtn } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { toast } from '@/lib/toast'
import { saveOrAsk, type Question } from './submit'

/** A reset would otherwise take `resetOptions` too and keep the very typing it is meant to drop. */
const drop = { keepDirtyValues: false, keepFieldsRef: true }

export type SectionState = { open: boolean; /** Tells the page that something typed is not saved. */ onDirty: (dirty: boolean) => void }

/** The form of one settings section. Save wakes up only for a real, valid change; shutting the section drops what was typed. */
export function SectionForm<T extends FieldValues, R>({ schema, saved, open, onDirty, mutation, send, saveLabel, done, ask, children }: SectionState & {
  schema: z.ZodType<T, T>
  /** What is stored now, shaped as the form writes it. */
  saved: T
  mutation: UseMutationResult<unknown, Error, R>
  /** Only this section's own values. */
  send: (v: T) => R
  saveLabel: string
  /** The toast after a save. */
  done: string
  /** A sentence to agree to before this save, when it sets something going. */
  ask?: (v: T) => Question | null
  children: (form: UseFormReturn<T>) => ReactNode
}) {
  // `values`: a newer stored row is taken, but what was typed stays.
  const form = useForm<T>({ resolver: zodResolver(schema), mode: 'onTouched', defaultValues: saved as DefaultValues<T>, values: saved, resetOptions: { keepDirtyValues: true } })
  const now = useWatch({ control: form.control })
  const parsed = schema.safeParse(now)
  const changed = parsed.success && Object.keys(saved).some((k) => (parsed.data as FieldValues)[k] !== saved[k])
  const dirty = !mutation.isPending && (parsed.success ? changed : form.formState.isDirty)
  const [asking, setAsking] = useState<(Question & { v: T }) | null>(null)

  useEffect(() => { if (open) onDirty(dirty) }, [open, dirty, onDirty])
  useEffect(() => {
    if (open) return
    form.reset(saved, drop)
    mutation.reset()
    // Only on shutting: `saved` is a new object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const save = (v: T) => mutation.mutate(send(v), {
    onSuccess: () => {
      form.reset(v, drop)
      toast({ tone: 'done', title: done })
    },
  })

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={form.handleSubmit((v) => {
      if (changed && !mutation.isPending) saveOrAsk(v, ask, save, setAsking)
    })}>
      <fieldset disabled={mutation.isPending} className="flex min-w-0 flex-col gap-4">{children(form)}</fieldset>
      {mutation.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save. What you typed is still here. Try again.</p>}
      <button type="submit" disabled={!changed || mutation.isPending} aria-busy={mutation.isPending} className={`${primaryBtn} lg:self-start`}>
        {mutation.isPending ? <><Spinner />Saving…</> : saveLabel}
      </button>
      <ConfirmSheet open={!!asking} title={asking?.title ?? ''} body={asking?.body} confirmLabel={asking?.confirm ?? ''}
        onConfirm={() => { if (asking) save(asking.v); setAsking(null) }} onClose={() => setAsking(null)} />
    </form>
  )
}
