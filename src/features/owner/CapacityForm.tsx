import type { ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field, primaryBtn } from '@/components/shared/Field'
import { useSetCapacity } from './api'
import { Spinner } from '@/components/ui/spinner'
import { toast } from '@/lib/toast'

const schema = z.object({
  capacity: z.coerce.number({ message: 'Enter a number' }).int('Use a whole number').min(1, 'At least 1').max(10000, 'At most 10,000'),
})

/** `children` are the other settings of the same group: they sit between the field and the one Save button. */
export function CapacityForm({ current, children }: { current: number | null; children?: ReactNode }) {
  const save = useSetCapacity()
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { capacity: current ?? undefined },
  })

  return (
    <form
      // A toast, not a line in the form: the form is made again when the new number arrives.
      onSubmit={handleSubmit((v) => save.mutate(v.capacity as number, { onSuccess: () => toast({ tone: 'done', title: 'Capacity saved' }) }))}
      className="flex flex-col gap-4"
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
      {children}
      {save.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn't save. Try again.</p>}
      <button type="submit" disabled={save.isPending || (current != null && !formState.isDirty)} className={primaryBtn}>
        {save.isPending ? <><Spinner />Saving…</> : current == null ? 'Set capacity' : 'Save changes'}
      </button>
    </form>
  )
}
