import { zodResolver } from '@hookform/resolvers/zod'
import { FormSkeleton } from '@/components/shared/Skeleton'
import { useForm, useWatch } from 'react-hook-form'
import { useLocation, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { CheckField, Field, primaryBtn, TextAreaField } from '@/components/shared/Field'
import { usePlan, useSavePlan } from './api'
import { PlanKindIcon } from '@/components/shared/PlanKindIcon'
import { Spinner } from '@/components/ui/spinner'
import { PreviewCard, PreviewLayout } from '@/components/shared/PreviewLayout'
import { Sheet } from '@/components/shared/Sheet'
import { PlansPage } from './SmallPages'
import { formatINR } from '@/lib/format'
import { tagCls } from '@/components/shared/styles'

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
type Values = z.infer<typeof schema>

const BLANK: Values = { name: '', description: '', duration_days: 30, price: 0, is_active: true, is_renewal: false, kind: 'GYM', free_yoga_classes: 0, carry_over_yoga: false }

/** onDone: the form is in a window over the list (new plan), so it closes it instead of leaving the page, and has no preview beside it.
 *  Editing is a window too, but its address is its own (plans/:id), so it goes back to the list by navigating; on PC it keeps the preview. */
function PlanForm({ id, initial, onDone }: { id?: string; initial: Values; onDone?: () => void }) {
  const navigate = useNavigate()
  const save = useSavePlan(id)
  const { register, handleSubmit, formState, control, setValue } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial })
  const kind = useWatch({ control, name: 'kind' })
  const live = useWatch({ control })
  const chip = 'min-h-11 rounded-full border px-4 text-sm font-semibold aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background'

  const onSubmit = (v: Values) =>
    save.mutate(
      {
        name: v.name, description: v.description || null, duration_days: v.duration_days, price: v.price, is_active: v.is_active, is_renewal: v.is_renewal,
        kind: v.kind, free_yoga_classes: v.kind === 'GYM' ? v.free_yoga_classes : 0, carry_over_yoga: v.kind === 'GYM' && v.carry_over_yoga,
      },
      { onSuccess: () => (onDone ? onDone() : navigate('/owner/plans', { replace: true })) },
    )

  const preview = (
        <PreviewCard>
          <div className="flex items-center gap-3 border-b border-dashed p-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-secondary"><PlanKindIcon kind={kind} size={24} /></span>
            <div className="min-w-0 flex-1">
              <h2 className="break-words text-xl font-black">{live.name || 'Plan name'}</h2>
              <p className="text-sm text-muted-foreground">{PLAN_KINDS.find((k) => k.id === kind)?.label} · {Number(live.duration_days) || 0} days</p>
            </div>
            {live.is_renewal && <span className={tagCls('neutral')}>Renewal only</span>}
            {live.is_active === false && <span className={tagCls('neutral')}>Inactive</span>}
          </div>
          <div className="p-4">
            <p className="text-3xl font-black tabular-nums">{formatINR(Number(live.price) || 0)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{PLAN_KINDS.find((k) => k.id === kind)?.days}</p>
            {kind === 'GYM' && Number(live.free_yoga_classes) > 0 && <p className="mt-3 text-sm">{Number(live.free_yoga_classes)} free yoga {Number(live.free_yoga_classes) === 1 ? 'class' : 'classes'}{live.carry_over_yoga ? ', unused ones carry over' : ''}</p>}
            {live.description && <p className="mt-3 text-base leading-relaxed text-[var(--text-muted)]">{live.description}</p>}
          </div>
        </PreviewCard>
  )
  const form = (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 lg:max-w-xl" noValidate>
      <div className="flex flex-col gap-2">
        <p id="kind-l" className="text-sm text-muted-foreground">Plan for</p>
        <div role="radiogroup" aria-labelledby="kind-l" className="flex flex-wrap gap-2">
          {PLAN_KINDS.map((k) => (
            <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => setValue('kind', k.id, { shouldDirty: true })} className={`${chip} inline-flex items-center gap-2`}><PlanKindIcon kind={k.id} size={16} />{k.label}</button>
          ))}
        </div>
        <p className="text-sm">{PLAN_KINDS.find((k) => k.id === kind)?.days}</p>
      </div>
      <Field label="Plan name" maxLength={80} error={formState.errors.name?.message} {...register('name')} />
      <div className="grid grid-cols-2 items-start gap-2">
        <Field label="Duration (days)" type="number" inputMode="numeric" error={formState.errors.duration_days?.message} {...register('duration_days', { valueAsNumber: true })} />
        <Field label="Price (₹)" type="number" inputMode="decimal" step="0.01" error={formState.errors.price?.message} {...register('price', { valueAsNumber: true })} />
      </div>
      {kind === 'GYM' && (
        <>
          <Field label="Free yoga classes (Sundays)" type="number" inputMode="numeric" min={0} error={formState.errors.free_yoga_classes?.message} {...register('free_yoga_classes', { valueAsNumber: true })} />
          <CheckField label="Unused classes carry over to the member's next plan" {...register('carry_over_yoga')} />
        </>
      )}
      <TextAreaField label="Description (optional)" rows={2} maxLength={500} error={formState.errors.description?.message} {...register('description')} />
      <CheckField label="Active: members can see and buy this plan" {...register('is_active')} />
      <CheckField label="Renewal plan: only offered when a member renews, never to a new member" {...register('is_renewal')} />
      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save the plan. Try again.</p>}
      <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : id ? 'Save changes' : 'Create plan'}</button>
    </form>
  )
  return onDone ? form : <PreviewLayout label="Preview of this plan" preview={preview} hidePreviewOnPhone>{form}</PreviewLayout>
}

/** A new plan, for the window opened from the Plans list. */
export function NewPlanForm({ onClose }: { onClose: () => void }) {
  return <PlanForm initial={BLANK} onDone={onClose} />
}

/** plans/:id: the plans list with the edit window over it, so the address still opens (and reloads) that plan. */
export default function PlanEditPage() {
  const { id } = useParams()
  const plan = usePlan(id)
  const navigate = useNavigate()
  const { key } = useLocation()
  // Opened from inside the app: step back. Opened straight from the address: there is nothing behind, so go to the list.
  const close = () => (key === 'default' ? navigate('/owner/plans', { replace: true }) : navigate(-1))

  let body
  if (id && plan.isPending) body = <FormSkeleton fields={5} title={false} />
  else if (id && plan.isError) body = <p role="alert">Couldn't load this plan</p>
  else if (id && !plan.data) body = <p>This plan isn't available.</p>
  else {
    const initial: Values = plan.data
      ? {
          name: plan.data.name, description: plan.data.description ?? '', duration_days: plan.data.duration_days, price: Number(plan.data.price), is_active: plan.data.is_active, is_renewal: plan.data.is_renewal,
          kind: plan.data.kind as Values['kind'], free_yoga_classes: plan.data.free_yoga_classes, carry_over_yoga: plan.data.carry_over_yoga,
        }
      : BLANK
    body = <PlanForm key={id} id={id} initial={initial} />
  }

  return (
    <>
      <PlansPage />
      <Sheet open onClose={close} title={id ? 'Edit plan' : 'New plan'} size="xl">{body}</Sheet>
    </>
  )
}
