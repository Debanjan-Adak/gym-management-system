import { z } from 'zod'
import { Field } from '@/components/shared/Field'
import { useSetCapacity } from './api'
import { SectionForm, type SectionState } from './settings/SectionForm'

const schema = z.object({
  capacity: z.coerce.number({ message: 'Enter a number' }).int('Use a whole number').min(1, 'At least 1').max(10000, 'At most 10,000'),
})

/** The Gym section: the capacity, with the two facts that cannot be changed beside it. */
export function CapacityForm({ settings, ...state }: SectionState & { settings: { max_capacity: number | null; timezone: string; currency_code: string } | null }) {
  const mutation = useSetCapacity()
  return (
    <SectionForm
      {...state}
      // The box holds text until it is saved, so "nothing set" is an empty box.
      schema={schema as z.ZodType<{ capacity: number }, { capacity: number }>}
      saved={{ capacity: settings?.max_capacity ?? ('' as unknown as number) }}
      mutation={mutation}
      send={(v) => v.capacity}
      saveLabel="Save capacity"
      done="Capacity saved"
    >
      {({ register, formState: { errors } }) => (
        <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
          <Field label="Maximum capacity (people)" type="number" inputMode="numeric" min={1} max={10000} error={errors.capacity?.message} {...register('capacity')} />
          {settings && (
            <dl className="flex flex-col divide-y divide-foreground/10 text-base">
              <div className="flex min-h-12 items-center justify-between gap-4"><dt className="kit-note">Time zone</dt><dd className="min-w-0 break-words text-right font-bold">{settings.timezone}</dd></div>
              <div className="flex min-h-12 items-center justify-between gap-4"><dt className="kit-note">Currency</dt><dd className="font-bold">{settings.currency_code}</dd></div>
            </dl>
          )}
        </div>
      )}
    </SectionForm>
  )
}
