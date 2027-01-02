import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { Field, primaryBtn } from '@/components/shared/Field'
import { RESET_EMAILS_ON, RESET_MESSAGES, requestPasswordReset, type ResetResult } from './password'
import { shake } from '@/lib/motion'
import { Spinner } from '@/components/ui/spinner'

const schema = z.object({ email: z.email('Enter a valid email') })
type Values = z.infer<typeof schema>

export default function ForgotPasswordPage() {
  const form = useRef<HTMLFormElement>(null)
  const [result, setResult] = useState<ResetResult | null>(null)
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) })

  const onSubmit = async ({ email }: Values) => {
    // 'sent' is returned whether or not the account exists, so it reveals nothing.
    setResult(await requestPasswordReset(email))
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4">
      <h1 className="text-balance text-4xl font-black">Reset password</h1>
      {!RESET_EMAILS_ON ? (
        <p role="status">{RESET_MESSAGES.disabled}</p>
      ) : result === 'sent' ? (
        <p role="status">If that email has an account, a reset link is on the way.</p>
      ) : (
        <form ref={form} onSubmit={handleSubmit(onSubmit, () => shake(form.current))} className="flex flex-col gap-6" noValidate>
          <Field label="Email" type="email" autoComplete="email" inputMode="email" error={formState.errors.email?.message} {...register('email')} />
          {result && <p role="alert" className="text-base text-[var(--danger)]">{RESET_MESSAGES[result]}</p>}
          <button type="submit" disabled={formState.isSubmitting} className={primaryBtn}>
            {formState.isSubmitting ? <><Spinner />Sending…</> : 'Send reset link'}
          </button>
        </form>
      )}
      <Link to="/login" className="inline-flex min-h-12 items-center text-base text-muted-foreground underline">Back to log in</Link>
    </main>
  )
}
