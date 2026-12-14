import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field, primaryBtn } from '@/components/shared/Field'
import { useSetCapacity } from './api'
import { Spinner } from '@/components/ui/spinner'

const schema = z.object({
  capacity: z.coerce.number({ message: 'Enter a number' }).int('Use a whole number').min(1, 'At least 1').max(10000, 'At most 10,000'),
})

export function CapacityForm({ current }: { current: number | null }) {
  const save = useSetCapacity()
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { capacity: current ?? undefined },
  })

  return (
    <form
      onSubmit={handleSubmit((v) => save.mutate(v.capacity as number))}
      className="mt-4 flex flex-col gap-3"
      noValidate
    >
      <Field
        label="Maximum capacity (people)"
        type="number"
        inputMode="numeric"
        min={1}
        max={10000}
        error={formState.errors.capacity?.message}
        {...register('capacity')}
      />
      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save. Try again.</p>}
      {save.isSuccess && <p role="status" className="text-sm text-[var(--success)]">Saved</p>}
      <button type="submit" disabled={save.isPending} className={primaryBtn}>
        {save.isPending ? <><Spinner />Saving…</> : current == null ? 'Set capacity' : 'Update capacity'}
      </button>
    </form>
  )
}
