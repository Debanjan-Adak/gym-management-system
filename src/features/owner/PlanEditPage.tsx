import { zodResolver } from '@hookform/resolvers/zod'
import { FormSkeleton } from '@/components/shared/Skeleton'
import { Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Choice, ChoiceCards, Counter, formFoot, Toggle } from '@/components/shared/FormParts'
import { useParams } from 'react-router'
import { z } from 'zod'
import { Field, TextAreaField } from '@/components/shared/Field'
import { usePlan, useSavePlan } from './api'
import { PlanKindIcon } from '@/components/shared/PlanKindIcon'
import { Spinner } from '@/components/ui/spinner'
import { PreviewCard, PreviewLayout } from '@/components/shared/PreviewLayout'
import { useCloseToList, useUnsaved, Window } from '@/components/shared/Window'
import { changed } from '@/lib/changed'
import { formatINR } from '@/lib/format'
import { btn, tagCls } from '@/components/shared/styles'
import { Unavailable } from '@/components/shared/Unavailable'
import { toast } from '@/lib/toast'

const schema = z.object({
  name: z.string().trim().min(2, 'Add a plan name').max(80, 'Keep it under 80 characters'),
  description: z.string().trim().max(500, 'Keep it under 500 characters'),
  duration_days: z.number({ message: 'Enter the number of days' }).int('Use whole days').min(1, 'At least 1 day').max(3650, 'At most 3650 days'),
  price: z.number({ message: 'Enter a price' }).min(0, 'Price cannot be negative').max(1_000_000, 'Price is too high'),
  is_active: z.boolean(),
  is_renewal: z.boolean(),
  kind: z.enum(['GYM', 'YOGA', 'GYM_YOGA']),
  free_yoga_classes: z.number({ message: 'Enter a number (0 for none)' }).int('Use whole classes').min(0, 'Cannot be negative').max(365, 'At most 365'),
  carry_over_yoga: z.boolean(),
})
export const PLAN_KINDS = [
  { id: 'GYM', label: 'Gym', days: 'Mon to Sat. Sunday only with a free yoga class.' },
  { id: 'YOGA', label: 'Yoga', days: 'Saturday and Sunday only.' },
  { id: 'GYM_YOGA', label: 'Gym + Yoga', days: 'Every day.' },
] as const
const KIND_TONE = { GYM: 'orange', YOGA: 'lilac', GYM_YOGA: 'pink' } as const
const LENGTHS = [{ value: 30, label: '1 month' }, { value: 90, label: '3 months' }, { value: 180, label: '6 months' }, { value: 365, label: '1 year' }, { value: 0, label: 'Other' }]
type Values = z.infer<typeof schema>

const BLANK: Values = { name: '', description: '', duration_days: 30, price: NaN, is_active: true, is_renewal: false, kind: 'GYM', free_yoga_classes: 0, carry_over_yoga: false }

/** New or changed plan, in a window over the list. Editing keeps the preview beside it on a PC. */
function PlanForm({ id, initial, onDone }: { id?: string; initial: Values; onDone: () => void }) {
  const save = useSavePlan(id)
  // `values`: a form opened on cached data takes the fresh row when it arrives, but keeps what was typed. Without it the untouched form would count as edited.
  const { register, handleSubmit, formState, control, setValue } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial, values: initial, resetOptions: { keepDirtyValues: true } })
  const kind = useWatch({ control, name: 'kind' })
  const live = useWatch({ control })
  const dirty = changed(initial, live)
  useUnsaved(dirty)
  const [other, setOther] = useState(!LENGTHS.some((l) => l.value === initial.duration_days))
  const [describing, setDescribing] = useState(!!initial.description)
  const set = <K extends 'kind' | 'duration_days' | 'free_yoga_classes' | 'carry_over_yoga' | 'is_active' | 'is_renewal'>(k: K, v: Values[K]) => setValue(k, v as never, { shouldDirty: true, shouldValidate: formState.isSubmitted })
  const days = Number(live.duration_days) || 0
  const classes = Number(live.free_yoga_classes) || 0
  const monthly = days > 45 && Number(live.price) > 0 ? Math.round((Number(live.price) / days) * 30) : null

  const onSubmit = (v: Values) =>
    save.mutate(
      {
        name: v.name, description: v.description || null, duration_days: v.duration_days, price: v.price, is_active: v.is_active, is_renewal: v.is_renewal,
        kind: v.kind, free_yoga_classes: v.kind === 'GYM' ? v.free_yoga_classes : 0, carry_over_yoga: v.kind === 'GYM' && v.carry_over_yoga,
      },
      { onSuccess: () => { toast({ tone: 'done', title: id ? 'Plan saved' : 'Plan created' }); onDone() } },
    )

  const preview = (
        <PreviewCard>
          <div className="flex items-center gap-3 border-b border-dashed p-4">
            <PlanKindIcon kind={kind} size={32} />
            <div className="min-w-0 flex-1">
              <h2 className="break-words text-xl font-black">{live.name || 'Plan name'}</h2>
              <p className="text-base text-muted-foreground">{PLAN_KINDS.find((k) => k.id === kind)?.label} · {Number(live.duration_days) || 0} days</p>
            </div>
            {live.is_renewal && <span className={tagCls('neutral')}>Renewal only</span>}
            {live.is_active === false && <span className={tagCls('neutral')}>Off sale</span>}
          </div>
          <div className="p-4">
            <p className="money text-3xl font-black tabular-nums">{formatINR(Number(live.price) || 0)}</p>
            <p className="mt-1 text-base text-muted-foreground">{PLAN_KINDS.find((k) => k.id === kind)?.days}</p>
            {kind === 'GYM' && Number(live.free_yoga_classes) > 0 && <p className="mt-3 text-base">{Number(live.free_yoga_classes)} free yoga {Number(live.free_yoga_classes) === 1 ? 'class' : 'classes'}{live.carry_over_yoga ? ', unused ones carry over' : ''}</p>}
            {live.description && <p className="mt-3 text-base leading-relaxed text-[var(--text-muted)]">{live.description}</p>}
          </div>
        </PreviewCard>
  )
  const form = (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
      <Field label="Plan name" maxLength={80} placeholder="Monthly" error={formState.errors.name?.message} {...register('name')} />

      <div className="flex flex-col gap-2">
        <ChoiceCards label="What it covers" value={kind} onChange={(v) => set('kind', v)}
          options={PLAN_KINDS.map((k) => ({ value: k.id, label: k.label, tone: KIND_TONE[k.id], icon: <PlanKindIcon kind={k.id} size={32} /> }))} />
        <p className="text-base text-muted-foreground">{PLAN_KINDS.find((k) => k.id === kind)?.days}</p>
      </div>

      <div className="flex flex-col gap-4">
        <Choice label="How long it lasts" value={other ? 0 : days} options={LENGTHS} onChange={(v) => { setOther(v === 0); if (v) set('duration_days', v) }} />
        {other && <Field label="Days" type="number" inputMode="numeric" error={formState.errors.duration_days?.message} {...register('duration_days', { valueAsNumber: true })} />}
      </div>

      <div className="flex flex-col gap-2">
        <Field label="Price (₹)" type="number" inputMode="decimal" step="0.01" placeholder="1500" error={formState.errors.price?.message} {...register('price', { valueAsNumber: true })} />
        {monthly !== null && <p className="text-base text-muted-foreground">About {formatINR(monthly)} a month</p>}
      </div>

      {kind === 'GYM' && (
        <div className="kit-tone-ink kit-card flex flex-col gap-2 rounded-[var(--radius-md)] p-4">
          <Counter label="Free Sunday yoga classes" value={classes} max={365} onChange={(n) => set('free_yoga_classes', n)} />
          {classes > 0 && <Toggle label="Keep unused classes" note={live.carry_over_yoga ? 'Added to the next plan' : 'Lost when the plan ends'} on={!!live.carry_over_yoga} onChange={(v) => set('carry_over_yoga', v)} />}
        </div>
      )}

      <div className="kit-tone-ink kit-card flex flex-col gap-2 rounded-[var(--radius-md)] p-4">
        <Toggle label="On sale" note={live.is_active ? 'Can be put on a bill' : 'Hidden from new bills'} on={!!live.is_active} onChange={(v) => set('is_active', v)} />
        <Toggle label="Renewals only" note={live.is_renewal ? 'Not for new members' : 'For anyone'} on={!!live.is_renewal} onChange={(v) => set('is_renewal', v)} />
      </div>

      {describing
        ? <TextAreaField label="Description (optional)" rows={3} maxLength={500} error={formState.errors.description?.message} {...register('description')} />
        : <button type="button" onClick={() => setDescribing(true)} className="flex min-h-11 w-fit items-center gap-2 text-base font-bold"><Plus size={20} weight="bold" aria-hidden="true" />Add a description</button>}

      <div className={formFoot}>
        {save.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save the plan. Try again.</p>}
        <button type="submit" disabled={save.isPending || (!!id && !dirty)} className={btn('primary', 'cta', 'w-full')}>{save.isPending ? <><Spinner />Saving…</> : id ? 'Save changes' : 'Create plan'}</button>
      </div>
    </form>
  )
  return !id ? form : <PreviewLayout label="Preview of this plan" preview={preview} hidePreviewOnPhone>{form}</PreviewLayout>
}

/** A new plan, for the window opened from the Plans list. */
export function NewPlanForm({ onClose }: { onClose: () => void }) {
  return <PlanForm initial={BLANK} onDone={onClose} />
}

/** plans/:id: the plans list with the edit window over it, so the address still opens (and reloads) that plan. */
export default function PlanEditPage() {
  const { id } = useParams()
  const plan = usePlan(id)
  const close = useCloseToList()

  let body
  if (id && plan.isPending) body = <FormSkeleton fields={5} title={false} />
  else if (id && plan.isLoadingError) body = <Unavailable error={plan.error} onRetry={() => void plan.refetch()} />
  else if (id && !plan.data) body = <p>This plan isn't available.</p>
  else {
    const initial: Values = plan.data
      ? {
          name: plan.data.name, description: plan.data.description ?? '', duration_days: plan.data.duration_days, price: Number(plan.data.price), is_active: plan.data.is_active, is_renewal: plan.data.is_renewal,
          kind: plan.data.kind as Values['kind'], free_yoga_classes: plan.data.free_yoga_classes, carry_over_yoga: plan.data.carry_over_yoga,
        }
      : BLANK
    body = <PlanForm key={id} id={id} initial={initial} onDone={close} />
  }

  return <Window open onClose={close} title="Edit plan" size="xl">{body}</Window>
}
