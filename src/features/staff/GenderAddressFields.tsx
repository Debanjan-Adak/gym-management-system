import { btn } from '@/components/shared/styles'
export type Gender = 'MALE' | 'FEMALE' | 'OTHER'
export const GENDER_LABEL: Record<string, string> = { MALE: 'Male', FEMALE: 'Female', OTHER: 'Other' }

/** Gender chips and the address box, for the member card. Used by the member's own profile and the staff edit form. */
export function GenderAddressFields({ gender, address, onGender, onAddress, locked = false }: {
  gender: string; address: string; onGender: (g: Gender) => void; onAddress: (a: string) => void
  /** Saved already and this person may not change it: shown, not asked. */
  locked?: boolean
}) {
  return (
    <>
      {locked ? <p className="text-base"><span className="block text-sm text-muted-foreground">Gender</span>{GENDER_LABEL[gender]}</p> : <fieldset>
        <legend className="mb-2 text-sm text-muted-foreground">Gender</legend>
        <div role="radiogroup" aria-label="Gender" className="flex gap-2">
          {(['MALE', 'FEMALE', 'OTHER'] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={gender === v} onClick={() => onGender(v)}
              className={btn('secondary', 'sm', 'flex-1 aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background')}>
              {GENDER_LABEL[v]}
            </button>
          ))}
        </div>
      </fieldset>}
      <label className="flex flex-col gap-2 text-sm text-muted-foreground">
        Address
        <textarea rows={3} maxLength={300} value={address} onChange={(e) => onAddress(e.target.value)}
          className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-background p-3 text-base text-foreground" />
      </label>
    </>
  )
}
