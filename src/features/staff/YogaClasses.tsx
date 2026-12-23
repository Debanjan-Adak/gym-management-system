import { Minus, PersonSimpleTaiChi, Plus } from '@phosphor-icons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Block } from '@/components/kit'
import { buttonRow, Field } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { supabase } from '@/lib/supabase/client'
import { toast } from '@/lib/toast'
import { actionError } from './staff-api'

const classes = (n: number) => `${n} yoga ${n === 1 ? 'class' : 'classes'}`

/** The new number is picked first and saved once, with a reason, instead of one write for every tap. */
function YogaForm({ memberId, left, onClose }: { memberId: string; left: number; onClose: () => void }) {
  const qc = useQueryClient()
  const [count, setCount] = useState(left)
  const [note, setNote] = useState('')
  const change = count - left
  const save = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('staff_adjust_yoga_classes', { p_member: memberId, p_delta: change, p_note: note.trim() || undefined })
      if (error) throw error
      return data
    },
    onSuccess: (now) => {
      void qc.invalidateQueries({ queryKey: ['staff', 'subscriptions', memberId] })
      toast({ tone: 'done', title: `${classes(now)} left` })
      onClose()
    },
  })
  const step = btn('secondary', 'icon', 'size-14')
  return (
    <form className="flex flex-col gap-6" onSubmit={(e) => { e.preventDefault(); if (change !== 0) save.mutate() }}>
      <div role="group" aria-label="Classes left" className="flex items-center justify-between gap-4">
        <button type="button" aria-label="One less" disabled={count <= 0 || save.isPending} onClick={() => setCount((n) => n - 1)} className={step}><Minus size={24} weight="bold" aria-hidden="true" /></button>
        <p className="text-center">
          <output aria-live="polite" className="dot-num block text-7xl">{count}</output>
          <span className="kit-note mt-2 block text-base">{change === 0 ? 'left now' : `${change > 0 ? 'adding' : 'removing'} ${Math.abs(change)}`}</span>
        </p>
        <button type="button" aria-label="One more" disabled={change >= 100 || save.isPending} onClick={() => setCount((n) => n + 1)} className={step}><Plus size={24} weight="bold" aria-hidden="true" /></button>
      </div>
      <Field label="Reason (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
      {save.isError && <p role="alert" className="text-base text-[var(--danger)]">{actionError(save.error, 'Couldn’t save. Try again.')}</p>}
      <div className={buttonRow}>
        <button type="submit" disabled={change === 0 || save.isPending} className={btn('primary', 'lg')}>{save.isPending ? <><Spinner />Saving…</> : 'Save'}</button>
        <button type="button" onClick={onClose} className={btn('secondary', 'lg')}>Cancel</button>
      </div>
    </form>
  )
}

/** Free yoga classes left on a running gym plan. The tile opens the form. */
export function YogaTile({ memberId, left, fit }: { memberId: string; left: number; fit: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Block tone="pink" icon={PersonSimpleTaiChi} label="Yoga classes" figure={String(left)} fit={fit} note="Change" onOpen={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title="Yoga classes">
        {open && <YogaForm memberId={memberId} left={left} onClose={() => setOpen(false)} />}
      </Sheet>
    </>
  )
}
