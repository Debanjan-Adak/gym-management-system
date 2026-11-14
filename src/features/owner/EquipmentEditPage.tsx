import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { CheckField, Field, primaryBtn, SelectField, TextAreaField } from '@/components/shared/Field'
import { useEquipmentItem, useSaveEquipment } from './api'

const STATUSES = { AVAILABLE: 'Available', MAINTENANCE: 'Under maintenance', RETIRED: 'Retired' } as const

const schema = z.object({
  name: z.string().trim().min(2, 'Add a name').max(100, 'Keep it under 100 characters'),
  category: z.string().trim().max(60, 'Keep it under 60 characters'),
  brand: z.string().trim().max(60, 'Keep it under 60 characters'),
  model: z.string().trim().max(60, 'Keep it under 60 characters'),
  public_description: z.string().trim().max(500, 'Keep it under 500 characters'),
  status: z.enum(['AVAILABLE', 'MAINTENANCE', 'RETIRED']),
  is_public: z.boolean(),
})
type Values = z.infer<typeof schema>
const nz = (s: string) => (s ? s : null)

function EquipmentForm({ id, initial }: { id?: string; initial: Values }) {
  const navigate = useNavigate()
  const save = useSaveEquipment(id)
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial })

  const onSubmit = (v: Values) =>
    save.mutate(
      { name: v.name, category: nz(v.category), brand: nz(v.brand), model: nz(v.model), public_description: nz(v.public_description), status: v.status, is_public: v.is_public },
      { onSuccess: () => navigate('/owner/equipment', { replace: true }) },
    )

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <Field label="Name" maxLength={100} error={formState.errors.name?.message} {...register('name')} />
      <Field label="Category (optional)" maxLength={60} error={formState.errors.category?.message} {...register('category')} />
      <Field label="Brand (optional)" maxLength={60} error={formState.errors.brand?.message} {...register('brand')} />
      <Field label="Model (optional)" maxLength={60} error={formState.errors.model?.message} {...register('model')} />
      <TextAreaField label="Description shown to the public (optional)" maxLength={500} error={formState.errors.public_description?.message} {...register('public_description')} />
      <SelectField label="Status" {...register('status')}>
        {Object.entries(STATUSES).map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </SelectField>
      <CheckField label="Show on the public equipment page" {...register('is_public')} />
      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save. Please try again.</p>}
      <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? 'Saving…' : id ? 'Save changes' : 'Add equipment'}</button>
    </form>
  )
}

export default function EquipmentEditPage() {
  const { id } = useParams()
  const item = useEquipmentItem(id)
  const back = <Link to="/owner/equipment" className="inline-flex min-h-12 min-w-12 items-center text-sm underline">Back</Link>

  if (id && item.isPending) return <>{back}<div className="h-40 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" /></>
  if (id && item.isError) return <>{back}<p role="alert">Couldn't load this item.</p></>
  if (id && !item.data) return <>{back}<p>This item isn't available.</p></>

  const d = item.data
  const initial: Values = d
    ? { name: d.name, category: d.category ?? '', brand: d.brand ?? '', model: d.model ?? '', public_description: d.public_description ?? '', status: d.status, is_public: d.is_public }
    : { name: '', category: '', brand: '', model: '', public_description: '', status: 'AVAILABLE', is_public: true }

  return (
    <>
      {back}
      <h1 className="mb-4 text-4xl font-black">{id ? 'Edit equipment' : 'Add equipment'}</h1>
      <EquipmentForm id={id} initial={initial} />
    </>
  )
}
