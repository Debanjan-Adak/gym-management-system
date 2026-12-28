import { zodResolver } from '@hookform/resolvers/zod'
import { Barbell, Handshake } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Choice, ChoiceCards, formFoot, Toggle } from '@/components/shared/FormParts'
import { useParams } from 'react-router'
import { z } from 'zod'
import { btn } from '@/components/shared/styles'
import { Field, TextAreaField } from '@/components/shared/Field'
import { FormSkeleton } from '@/components/shared/Skeleton'
import { useCloseToList, useUnsaved, Window } from '@/components/shared/Window'
import { changed } from '@/lib/changed'
import { useSaveServicePlan, useServicePlan } from '@/features/staff/billing-api'
import { Spinner } from '@/components/ui/spinner'

const schema = z.object({
  kind: z.enum(['PERSONAL_TRAINING', 'SERVICE']),
  name: z.string().trim().min(2, 'Add a name').max(80, 'Keep it under 80 characters'),
  description: z.string().trim().max(500, 'Keep it under 500 characters'),
  price: z.number({ message: 'Enter a price' }).min(0, 'Price cannot be negative').max(1_000_000, 'Price is too high'),
  // Empty means a one-time item.
  duration: z.string().trim().refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 3650), 'Use 1 to 3650 days, or leave empty'),
  is_active: z.boolean(),
})
type Values = z.infer<typeof schema>

const LENGTHS = [{ value: '', label: 'One time' }, { value: '30', label: '1 month' }, { value: '90', label: '3 months' }, { value: '180', label: '6 months' }, { value: 'other', label: 'Other' }]
const BLANK: Values = { kind: 'PERSONAL_TRAINING', name: '', description: '', price: NaN, duration: '30', is_active: true }

function ServiceForm({ id, initial, onDone }: { id?: string; initial: Values; onDone: () => void }) {
  const save = useSaveServicePlan(id)
  // `values`: a form opened on cached data takes the fresh row when it arrives, but keeps what was typed. Without it the untouched form would count as edited.
  const { register, handleSubmit, formState, control, setValue } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial, values: initial, resetOptions: { keepDirtyValues: true } })
  const e = formState.errors
  const live = useWatch({ control })
  const dirty = changed(initial, live)
  useUnsaved(dirty)
  const [other, setOther] = useState(!LENGTHS.some((l) => l.value === initial.duration))

  const onSubmit = (v: Values) =>
    save.mutate(
      { kind: v.kind, name: v.name, description: v.description || null, price: v.price, duration_days: v.duration === '' ? null : Number(v.duration), is_active: v.is_active },
      { onSuccess: onDone },
    )

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
      <ChoiceCards label="Type" value={live.kind ?? initial.kind} onChange={(v) => setValue('kind', v, { shouldDirty: true })} options={[
        { value: 'PERSONAL_TRAINING', label: 'Personal training', tone: 'orange', icon: <Barbell size={24} weight="fill" aria-hidden="true" /> },
        { value: 'SERVICE', label: 'Other service', tone: 'lilac', icon: <Handshake size={24} weight="fill" aria-hidden="true" /> },
      ]} />
      <Field label="Name" maxLength={80} error={e.name?.message} {...register('name')} />
      <div className="flex flex-col gap-4">
        <Choice label="How long it lasts" value={other ? 'other' : live.duration ?? ''} options={LENGTHS} onChange={(v) => { setOther(v === 'other'); if (v !== 'other') setValue('duration', v, { shouldDirty: true }) }} />
        {other && <Field label="Days" inputMode="numeric" error={e.duration?.message} {...register('duration')} />}
      </div>
      <Field label="Price (₹)" type="number" inputMode="decimal" step="0.01" error={e.price?.message} {...register('price', { valueAsNumber: true })} />
      <TextAreaField label="Description (optional)" rows={3} maxLength={500} error={e.description?.message} {...register('description')} />
      <div className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4">
        <Toggle label="On sale" note={live.is_active ? 'Can be put on a bill' : 'Hidden from new bills'} on={!!live.is_active} onChange={(v) => setValue('is_active', v, { shouldDirty: true })} />
      </div>
      <div className={formFoot}>
      {save.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
      <button type="submit" disabled={save.isPending || (!!id && !dirty)} className={btn('primary', 'cta', 'w-full')}>{save.isPending ? <><Spinner />Saving…</> : id ? 'Save changes' : 'Create plan'}</button>
      </div>
    </form>
  )
}

/** A new PT plan or service, for the window opened from the list. */
export function NewServicePlanForm({ onClose }: { onClose: () => void }) {
  return <ServiceForm initial={BLANK} onDone={onClose} />
}

export default function ServicePlanEditPage() {
  const { id } = useParams()
  const plan = useServicePlan(id)
  const close = useCloseToList()
  const d = plan.data
  return (
    <Window open onClose={close} title="Edit plan or service" size="lg">
      {plan.isPending ? <FormSkeleton fields={4} title={false} />
        : plan.isLoadingError ? <p role="alert" className="text-base">Couldn’t load this item. <button type="button" onClick={() => plan.refetch()} className="min-h-11 underline">Try again</button></p>
        : !d ? <p className="text-base">This item isn’t available.</p>
        : (
          <ServiceForm key={d.id} id={id} onDone={close} initial={{
            kind: d.kind === 'SERVICE' ? 'SERVICE' : 'PERSONAL_TRAINING', name: d.name, description: d.description ?? '',
            price: Number(d.price), duration: d.duration_days ? String(d.duration_days) : '', is_active: d.is_active,
          }} />
        )}
    </Window>
  )
}
