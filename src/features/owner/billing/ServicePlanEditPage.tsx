import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { CheckField, Field, primaryBtn, SelectField, TextAreaField } from '@/components/shared/Field'
import { FormSkeleton } from '@/components/shared/Skeleton'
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

const BLANK: Values = { kind: 'PERSONAL_TRAINING', name: '', description: '', price: 0, duration: '30', is_active: true }

/** onDone: the form is in a window over the list (new item), so it closes it instead of leaving the page. */
function ServiceForm({ id, initial, onDone }: { id?: string; initial: Values; onDone?: () => void }) {
  const navigate = useNavigate()
  const save = useSaveServicePlan(id)
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial })
  const e = formState.errors

  const onSubmit = (v: Values) =>
    save.mutate(
      { kind: v.kind, name: v.name, description: v.description || null, price: v.price, duration_days: v.duration === '' ? null : Number(v.duration), is_active: v.is_active },
      { onSuccess: () => (onDone ? onDone() : navigate('/owner/services', { replace: true })) },
    )

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 lg:max-w-xl" noValidate>
      <SelectField label="Type" error={e.kind?.message} {...register('kind')}>
        <option value="PERSONAL_TRAINING">Personal training</option>
        <option value="SERVICE">Other service</option>
      </SelectField>
      <Field label="Name" maxLength={80} error={e.name?.message} {...register('name')} />
      <Field label="Price (₹)" type="number" inputMode="decimal" step="0.01" error={e.price?.message} {...register('price', { valueAsNumber: true })} />
      <Field label="Lasts (days). Leave empty for one time" inputMode="numeric" error={e.duration?.message} {...register('duration')} />
      <TextAreaField label="Description (optional)" maxLength={500} error={e.description?.message} {...register('description')} />
      <CheckField label="Active: the desk can put this on a bill" {...register('is_active')} />
      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn&apos;t save. Try again.</p>}
      <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : id ? 'Save changes' : 'Create plan'}</button>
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

  if (id && plan.isPending) return <FormSkeleton fields={4} />
  if (id && plan.isError) return <p role="alert">Couldn&apos;t load this item</p>
  if (id && !plan.data) return <p>This item isn&apos;t available.</p>

  const initial: Values = plan.data
    ? {
        kind: plan.data.kind === 'SERVICE' ? 'SERVICE' : 'PERSONAL_TRAINING', name: plan.data.name, description: plan.data.description ?? '',
        price: Number(plan.data.price), duration: plan.data.duration_days ? String(plan.data.duration_days) : '', is_active: plan.data.is_active,
      }
    : BLANK

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">{id ? 'Edit' : 'New PT plan or service'}</h1>
      <ServiceForm id={id} initial={initial} />
    </>
  )
}
