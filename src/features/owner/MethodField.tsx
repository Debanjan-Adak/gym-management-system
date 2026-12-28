import { SelectField } from '@/components/shared/Field'
import type { Database } from '@/lib/supabase/database.types'
import { METHODS } from '../staff/billing-api'

export type Method = Database['public']['Enums']['payment_method']
export const methodName = (m: string) => METHODS.find((x) => x.value === m)?.label ?? 'Other'

/** The same method picker as on a bill. "Not set" shows only for spending entered before methods were kept. */
export function MethodField({ value, onChange }: { value: Method | ''; onChange: (m: Method) => void }) {
  return (
    <SelectField label="Paid by" value={value} onChange={(e) => onChange(e.target.value as Method)}>
      {value === '' && <option value="">Not set</option>}
      {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
    </SelectField>
  )
}
