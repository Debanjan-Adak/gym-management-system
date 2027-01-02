import { passwordProblem } from '@/lib/plain-error'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import { FullScreenMessage } from '@/components/shared/FullScreenMessage'
import { PageSkeleton } from '@/components/shared/Skeleton'
import { Field, primaryBtn } from '@/components/shared/Field'
import { otherPersonsLink, supabase } from '@/lib/supabase/client'
import { leaving } from '@/lib/supabase/loginEnded'
import { useAuth } from './AuthProvider'
import { RESET_EMAILS_ON } from './password'
import { shake } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { Spinner } from '@/components/ui/spinner'

// Min 12 matches the Supabase Auth setting; the server also enforces strength rules.
const schema = z
  .object({ password: z.string().min(12, 'Use at least 12 characters'), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })
type Values = z.infer<typeof schema>

export default function ResetPasswordPage() {
  const { loading, session, signOut } = useAuth()
  const navigate = useNavigate()
  const form = useRef<HTMLFormElement>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) })

  if (loading) return <PageSkeleton />
  if (otherPersonsLink) {
    return (
      <FullScreenMessage title="You’re logged in">
        <p className="text-muted-foreground">This link is for another account. Log out to use it.</p>
        {/* The link is still in the address, so loading the page again uses it. */}
        <button type="button" onClick={() => void signOut().then(() => window.location.reload())} className={primaryBtn}>Log out and continue</button>
      </FullScreenMessage>
    )
  }
  if (!session) {
    return (
      <FullScreenMessage title="Link expired">
        <p className="text-muted-foreground">This link is invalid or has expired. Request a new one.</p>
        {RESET_EMAILS_ON && <Link to="/forgot-password" className="inline-flex min-h-12 items-center underline">Request a new link</Link>}
      </FullScreenMessage>
    )
  }

  const onSubmit = async ({ password }: Values) => {
    setServerError(null)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) { shake(form.current); return setServerError(passwordProblem(error)) }
    leaving() // every device, on purpose: the password changed
    await supabase.auth.signOut()
    toast({ tone: 'done', title: 'Password saved', body: 'Log in with it.' })
    navigate('/login', { replace: true })
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4">
      <h1 className="text-balance text-4xl font-black">Set a new password</h1>
      <form ref={form} onSubmit={handleSubmit(onSubmit, () => shake(form.current))} className="flex flex-col gap-6" noValidate>
        <Field label="New password (12 or more characters)" type="password" autoComplete="new-password" error={formState.errors.password?.message} {...register('password')} />
        <Field label="Confirm new password" type="password" autoComplete="new-password" error={formState.errors.confirm?.message} {...register('confirm')} />
        {serverError && <p role="alert" className="text-base text-[var(--danger)]">{serverError}</p>}
        <button type="submit" disabled={formState.isSubmitting} className={primaryBtn}>
          {formState.isSubmitting ? <><Spinner />Saving…</> : 'Save password'}
        </button>
      </form>
    </main>
  )
}
