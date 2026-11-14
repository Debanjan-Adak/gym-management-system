import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import { Field, primaryBtn } from '@/components/shared/Field'
import { CATEGORY_LABEL, useCreateComplaint, type Category } from './api'

const categories = Object.keys(CATEGORY_LABEL) as Category[]

const schema = z.object({
  category: z.enum(categories as [Category, ...Category[]]),
  title: z.string().trim().min(3, 'Add a short title').max(100, 'Keep the title under 100 characters'),
  description: z.string().trim().min(10, 'Tell us a little more (10+ characters)').max(2000, 'Keep it under 2000 characters'),
  shareWithMembers: z.boolean(),
})
type Values = z.infer<typeof schema>

const inputClass = 'rounded-md border border-[var(--border-strong)] bg-background px-3 text-base text-foreground'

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
      <Link to="/member/complaints" className="inline-flex min-h-12 min-w-12 items-center text-sm underline">Back</Link>
      <h1 className="mb-4 text-4xl font-black">New complaint</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="category" className="text-sm text-muted-foreground">What is it about?</label>
          <select id="category" className={`h-12 ${inputClass}`} {...register('category')}>
            {categories.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
            ))}
          </select>
        </div>
        <Field label="Title" maxLength={100} error={formState.errors.title?.message} {...register('title')} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="description" className="text-sm text-muted-foreground">What happened?</label>
          <textarea
            id="description"
            rows={6}
            maxLength={2000}
            aria-invalid={!!formState.errors.description}
            className={`py-3 ${inputClass}`}
            {...register('description')}
          />
          {formState.errors.description && <p role="alert" className="text-sm text-[var(--danger)]">{formState.errors.description.message}</p>}
        </div>
        <label className="flex min-h-12 items-center gap-3 text-sm">
          <input type="checkbox" className="size-6 accent-[var(--accent)]" {...register('shareWithMembers')} />
          <span>Ask the owner to share this with other members (they review it first)</span>
        </label>
        {create.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't send your complaint. Please try again.</p>}
        <button type="submit" disabled={create.isPending} className={primaryBtn}>
          {create.isPending ? 'Sending…' : 'Send complaint'}
        </button>
      </form>
    </>
  )
}
