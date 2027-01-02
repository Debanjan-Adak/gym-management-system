import { z } from 'zod'
import { Field } from '@/components/shared/Field'
import { useSaveOpeningHours, type Hours } from './hours'
import { SectionForm, type SectionState } from './SectionForm'

const time = z.string().min(1, 'Enter a time')
const LATER = 'Closing must be later than opening'
const schema = z.object({ opens_at: time, closes_at: time })
  .refine((v) => v.closes_at > v.opens_at, { path: ['closes_at'], message: LATER })

export function HoursForm({ hours, ...state }: SectionState & { hours: Hours }) {
  const mutation = useSaveOpeningHours()
  return (
    <SectionForm
      {...state}
      schema={schema}
      saved={hours}
      mutation={mutation}
      send={(v): Hours => ({ opens_at: v.opens_at, closes_at: v.closes_at })}
      saveLabel="Save hours"
      done="Hours saved"
    >
      {({ register, watch, formState: { errors: e } }) => {
        const [from, to] = watch(['opens_at', 'closes_at'])
        return (
          <>
            <p className="kit-note text-base">Used for the reader alert and your end of day message.</p>
            <div className="grid grid-cols-2 items-start gap-4">
              <Field label="Opens" type="time" error={e.opens_at?.message} {...register('opens_at')} />
              {/* Said as soon as it is true, also when it was the opening time that moved. */}
              <Field label="Closes" type="time" error={from && to && to <= from ? LATER : e.closes_at?.message} {...register('closes_at')} />
            </div>
          </>
        )
      }}
    </SectionForm>
  )
}
