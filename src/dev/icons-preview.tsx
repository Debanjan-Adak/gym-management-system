import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useForm } from 'react-hook-form'
import '../index.css'
import { SelectField } from '@/components/shared/Field'
import { Select } from '@/components/shared/Select'

// Scratch harness (untracked): the app select, controlled and inside a react-hook-form form.
function Demo() {
  const [len, setLen] = useState('60')
  const { register, watch } = useForm({ defaultValues: { minutes: '1440' } })
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 px-4 pt-6">
      <Select aria-label="Length" value={len} onChange={(e) => setLen(e.target.value)} className="h-12 w-full px-4 text-base">
        {[30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}
      </Select>
      <SelectField label="Link works for" {...register('minutes')}>
        <option value="60">1 hour</option>
        <option value="1440">1 day</option>
        <option value="10080">7 days</option>
      </SelectField>
      <p className="text-sm text-muted-foreground">form value: {watch('minutes')}, controlled: {len}</p>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Demo />)
