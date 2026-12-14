import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { Field, primaryBtn } from '@/components/shared/Field'
import { MarkrWord } from '@/components/shared/MarkrBrand'
import { supabase } from '@/lib/supabase/client'
import { RESET_EMAILS_ON } from './password'
import { Spinner } from '@/components/ui/spinner'

const schema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
})
type Values = z.infer<typeof schema>

export default function LoginPage() {
  const [failed, setFailed] = useState(false)
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) })

  const onSubmit = async (v: Values) => {
    setFailed(false)
    const { error } = await supabase.auth.signInWithPassword(v)
    // On success the auth listener updates state and the route redirects by role.
    if (error) setFailed(true)
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4">
      <h1 className="self-center">
        <MarkrWord className="text-5xl" />
        <span className="sr-only"> Log in</span>
      </h1>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <Field label="Email" type="email" autoComplete="email" inputMode="email" error={formState.errors.email?.message} {...register('email')} />
        <Field label="Password" type="password" autoComplete="current-password" error={formState.errors.password?.message} {...register('password')} />
        {failed && <p role="alert" className="text-sm text-[var(--danger)]">Email or password is incorrect.</p>}
        <button type="submit" disabled={formState.isSubmitting} className={`${primaryBtn} lg:w-full`}>
          {formState.isSubmitting ? <><Spinner />Logging in…</> : 'Log in'}
        </button>
      </form>
      {RESET_EMAILS_ON && <Link to="/forgot-password" className="inline-flex min-h-12 items-center text-sm text-muted-foreground underline">Forgot password?</Link>}
    </main>
  )
}
