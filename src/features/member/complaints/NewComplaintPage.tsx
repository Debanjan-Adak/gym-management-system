import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { z } from 'zod'
import { Field, SelectField, TextAreaField, primaryBtn } from '@/components/shared/Field'
import { CATEGORY_LABEL, useCreateComplaint, type Category } from './api'
import { Spinner } from '@/components/ui/spinner'

const categories = Object.keys(CATEGORY_LABEL) as Category[]

const schema = z.object({
  category: z.enum(categories as [Category, ...Category[]]),
  title: z.string().trim().min(3, 'Add a short title').max(100, 'Keep the title under 100 characters'),
  description: z.string().trim().min(10, 'Tell us a little more (10+ characters)').max(2000, 'Keep it under 2000 characters'),
  shareWithMembers: z.boolean(),
})
type Values = z.infer<typeof schema>

export default function NewComplaintPage() {
  const navigate = useNavigate()
  const create = useCreateComplaint()
  const { register, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { category: 'OTHER', shareWithMembers: false },
  })

  const onSubmit = (v: Values) =>
    create.mutate(v, { onSuccess: (id) => navigate(`/member/complaints/${id}`, { replace: true }) })

  return (
    <>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <SelectField label="What is it about?" {...register('category')}>
          {categories.map((c) => (
            <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
          ))}
        </SelectField>
        <Field label="Title" maxLength={100} error={formState.errors.title?.message} {...register('title')} />
        <TextAreaField label="What happened?" rows={6} maxLength={2000} error={formState.errors.description?.message} {...register('description')} />
        <label className="flex min-h-12 items-center gap-3 text-sm">
          <input type="checkbox" className="size-6 shrink-0 accent-[var(--accent)]" {...register('shareWithMembers')} />
          <span>Ask the owner to share this with members</span>
        </label>
        {create.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't send your complaint. Try again.</p>}
        <button type="submit" disabled={create.isPending} className={primaryBtn}>
          {create.isPending ? <><Spinner />Sending…</> : 'Send complaint'}
        </button>
      </form>
    </>
  )
}
