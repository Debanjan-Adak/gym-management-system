import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { CheckField, Field, primaryBtn, TextAreaField } from '@/components/shared/Field'
import { usePlan, useSavePlan } from './api'

const schema = z.object({
  name: z.string().trim().min(2, 'Add a plan name').max(80, 'Keep it under 80 characters'),
  description: z.string().trim().max(500, 'Keep it under 500 characters'),
  duration_days: z.number({ message: 'Enter the number of days' }).int('Use whole days').min(1, 'At least 1 day').max(3650, 'At most 3650 days'),
  price: z.number({ message: 'Enter a price' }).min(0, 'Price cannot be negative').max(1_000_000, 'Price is too high'),
  is_active: z.boolean(),
})
type Values = z.infer<typeof schema>

function PlanForm({ id, initial }: { id?: string; initial: Values }) {
  const navigate = useNavigate()
  const save = useSavePlan(id)
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial })

  const onSubmit = (v: Values) =>
    save.mutate(
      { name: v.name, description: v.description || null, duration_days: v.duration_days, price: v.price, is_active: v.is_active },
      { onSuccess: () => navigate('/owner/plans', { replace: true }) },
    )

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <Field label="Plan name" maxLength={80} error={formState.errors.name?.message} {...register('name')} />
      <Field label="Duration (days)" type="number" inputMode="numeric" error={formState.errors.duration_days?.message} {...register('duration_days', { valueAsNumber: true })} />
      <Field label="Price (₹)" type="number" inputMode="decimal" step="0.01" error={formState.errors.price?.message} {...register('price', { valueAsNumber: true })} />
      <TextAreaField label="Description (optional)" maxLength={500} error={formState.errors.description?.message} {...register('description')} />
      <CheckField label="Active: members can see and buy this plan" {...register('is_active')} />
      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save the plan. Please try again.</p>}
      <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? 'Saving…' : id ? 'Save changes' : 'Create plan'}</button>
    </form>
  )
}

export default function PlanEditPage() {
  const { id } = useParams()
  const plan = usePlan(id)
  const back = <Link to="/owner/plans" className="inline-flex min-h-12 min-w-12 items-center text-sm underline">Back</Link>

  if (id && plan.isPending) return <>{back}<div className="h-40 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" /></>
  if (id && plan.isError) return <>{back}<p role="alert">Couldn't load this plan.</p></>
  if (id && !plan.data) return <>{back}<p>This plan isn't available.</p></>

  const initial: Values = plan.data
    ? { name: plan.data.name, description: plan.data.description ?? '', duration_days: plan.data.duration_days, price: Number(plan.data.price), is_active: plan.data.is_active }
    : { name: '', description: '', duration_days: 30, price: 0, is_active: true }

  return (
    <>
      {back}
      <h1 className="mb-4 text-4xl font-black">{id ? 'Edit plan' : 'New plan'}</h1>
      <PlanForm id={id} initial={initial} />
      {id && <p className="mt-4 text-xs text-muted-foreground">Changing a plan does not change memberships that were already sold: they keep the price and length they were sold at.</p>}
    </>
  )
}
