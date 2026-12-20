import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field, primaryBtn } from '@/components/shared/Field'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from './AuthProvider'
import { RESET_EMAILS_ON, RESET_MESSAGES, requestPasswordReset, type ResetResult } from './password'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

// The project requires the current password to change a password (Supabase Auth setting).
const schema = z
  .object({
    current: z.string().min(1, 'Enter your current password'),
    next: z.string().min(12, 'Use at least 12 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })
  .refine((v) => v.next !== v.current, { path: ['next'], message: 'Choose a different password' })
type Values = z.infer<typeof schema>

/** Shared by every role. Server rules (strength, current password) are enforced by Supabase Auth. */
export function ChangePasswordForm() {
  const { session } = useAuth()
  const [done, setDone] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [reset, setReset] = useState<ResetResult | null>(null)
  const { register, handleSubmit, reset: resetForm, formState } = useForm<Values>({ resolver: zodResolver(schema) })

  const onSubmit = async (v: Values) => {
    setDone(false)
    setServerError(null)
    const { error } = await supabase.auth.updateUser({ password: v.next, current_password: v.current })
    if (error) return setServerError(error.message) // show the server's own wording
    resetForm()
    setDone(true)
  }

  const email = session?.user.email

  return (
    <section aria-labelledby="change-password">
      <h2 id="change-password" className="mb-4 text-balance text-lg font-extrabold">Change password</h2>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
        <Field label="Current password" type="password" autoComplete="current-password" error={formState.errors.current?.message} {...register('current')} />
        <Field label="New password" type="password" autoComplete="new-password" error={formState.errors.next?.message} {...register('next')} />
        <Field label="Confirm new password" type="password" autoComplete="new-password" error={formState.errors.confirm?.message} {...register('confirm')} />
        {serverError && <p role="alert" className="text-sm text-[var(--danger)]">{serverError}</p>}
        {done && <p role="status" className="text-sm text-[var(--success)]">Password updated.</p>}
        <button type="submit" disabled={formState.isSubmitting} className={primaryBtn}>
          {formState.isSubmitting ? <><Spinner />Saving…</> : 'Update password'}
        </button>
      </form>

      {email && RESET_EMAILS_ON && (
        <div className="mt-4">
          {reset === 'sent' ? (
            <p role="status" className="text-sm">A reset link is on its way to your email.</p>
          ) : (
            <>
              <button type="button" onClick={async () => setReset(await requestPasswordReset(email))} className={btn('secondary', 'sm')}>
                Forgot it? Email me a reset link
              </button>
              {reset && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{RESET_MESSAGES[reset]}</p>}
            </>
          )}
        </div>
      )}
    </section>
  )
}
