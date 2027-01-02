import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field, primaryBtn } from '@/components/shared/Field'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { shake } from '@/lib/motion'
import { passwordProblem } from '@/lib/plain-error'
import { supabase } from '@/lib/supabase/client'
import { rememberTyped, typedPassword } from '@/lib/supabase/passwordRpc'
import { toast } from '@/lib/toast'
import { useAuth } from './AuthProvider'

// Min 12 matches the Supabase Auth setting; the server also enforces strength rules.
const schema = z
  .object({ current: z.string().min(1, 'Enter the password you were given'), next: z.string().min(12, 'Use at least 12 characters'), confirm: z.string() })
  .refine((v) => v.next === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })
  .refine((v) => v.next !== v.current, { path: ['next'], message: 'Choose a different password' })
type Values = z.infer<typeof schema>

/** Shown instead of the app while the password is one staff made. */
export function OwnPasswordStep() {
  const { session, signOut } = useAuth()
  const queryClient = useQueryClient()
  const form = useRef<HTMLFormElement>(null)
  // Just typed on the login page; asked for again only after a reload, or if the server refuses it.
  const [known, setKnown] = useState(() => !!typedPassword())
  const [serverError, setServerError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { current: typedPassword() } })

  const onSubmit = async (v: Values) => {
    setServerError(null)
    const { error } = await supabase.auth.updateUser({ password: v.next, current_password: v.current })
    if (error) {
      shake(form.current)
      if (/current password/i.test(error.message)) setKnown(false)
      return setServerError(passwordProblem(error))
    }
    rememberTyped('')
    toast({ tone: 'done', title: 'Password saved' })
    queryClient.setQueryData(['auth', 'temporary-password', session?.user.id], false)
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-8">
      <h1 className="text-balance text-4xl font-black">Choose your own password</h1>
      <form ref={form} onSubmit={handleSubmit(onSubmit, () => shake(form.current))} className="flex flex-col gap-6" noValidate>
        {!known && <Field label="Password you were given" type="password" autoComplete="current-password" error={formState.errors.current?.message} {...register('current')} />}
        <Field label="New password (12 or more characters)" type="password" autoComplete="new-password" error={formState.errors.next?.message} {...register('next')} />
        <Field label="Confirm new password" type="password" autoComplete="new-password" error={formState.errors.confirm?.message} {...register('confirm')} />
        {serverError && <p role="alert" className="text-base text-destructive">{serverError}</p>}
        <button type="submit" disabled={formState.isSubmitting} className={primaryBtn}>
          {formState.isSubmitting ? <><Spinner />Saving…</> : 'Save password'}
        </button>
      </form>
      <button type="button" onClick={() => void signOut()} className={btn('secondary', 'lg')}>Log out</button>
    </main>
  )
}
