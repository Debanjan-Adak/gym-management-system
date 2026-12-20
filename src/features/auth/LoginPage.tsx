import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeSlash, WarningCircle } from '@phosphor-icons/react'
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

// Email and password is the only sign-in method, so there is nothing to compare a "Last used" badge against.
// The method is still remembered, so the badge can appear the day a second method exists.
const LAST_METHOD_KEY = 'markr.lastSignInMethod'
const METHODS = ['email'] as const
const rememberMethod = (m: (typeof METHODS)[number]) => {
  try { localStorage.setItem(LAST_METHOD_KEY, m) } catch { /* private mode: nothing to remember */ }
}
const lastMethod = () => {
  try { return localStorage.getItem(LAST_METHOD_KEY) } catch { return null }
}

export default function LoginPage() {
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const [show, setShow] = useState(false)
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) })
  const showBadge = METHODS.length > 1 && lastMethod() === 'email'

  const onSubmit = async (v: Values) => {
    setFailed(false)
    const { error } = await supabase.auth.signInWithPassword(v)
    // On success the auth listener updates state and the route redirects by role.
    if (error) setFailed(true)
    else rememberMethod('email')
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <h1 className="flex flex-1 items-center justify-center py-8">
        <MarkrWord className="text-7xl min-[400px]:text-8xl" />
        <span className="sr-only"> Log in</span>
      </h1>

      <div className="flex flex-col gap-6">
        {open ? (
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
            <Field label="Email" type="email" autoComplete="email" inputMode="email" autoFocus error={formState.errors.email?.message} {...register('email')} />
            <div className="odl-field">
              <label htmlFor="login-password" className="odl-lab">
                <span className="odl-name">Password</span>
                <span className="relative block">
                  <input
                    id="login-password"
                    type={show ? 'text' : 'password'}
                    autoComplete="current-password"
                    aria-invalid={!!formState.errors.password}
                    aria-describedby={formState.errors.password ? 'login-password-err' : undefined}
                    className="odl-input w-full !pr-14"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    aria-pressed={show}
                    className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted-foreground"
                  >
                    {show ? <EyeSlash size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
                  </button>
                </span>
              </label>
              {formState.errors.password && (
                <p id="login-password-err" role="alert" className="odl-error">
                  <WarningCircle size={16} aria-hidden="true" />
                  <span>{formState.errors.password.message}</span>
                </p>
              )}
            </div>
            {failed && <p role="alert" className="text-sm text-[var(--danger)]">Email or password is incorrect.</p>}
            <button type="submit" disabled={formState.isSubmitting} className={`${primaryBtn} lg:w-full`}>
              {formState.isSubmitting ? <><Spinner />Logging in…</> : 'Log in'}
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className={`${primaryBtn} relative lg:w-full`}>
            Continue with email
            {showBadge && <span className="absolute right-4 rounded-full bg-accent-foreground/15 px-2 py-1 text-xs font-semibold">Last used</span>}
          </button>
        )}
        {RESET_EMAILS_ON && <Link to="/forgot-password" className="inline-flex min-h-12 items-center justify-center text-sm text-muted-foreground underline">Forgot password?</Link>}
      </div>
    </main>
  )
}
