import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeSlash, WarningCircle } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { Field, primaryBtn } from '@/components/shared/Field'
import { MarkrWord } from '@/components/shared/MarkrBrand'
import { Unavailable } from '@/components/shared/Unavailable'
import { supabase } from '@/lib/supabase/client'
import { LOGIN_ENDED, loginEnded } from '@/lib/supabase/loginEnded'
import { oldPasswordHint, rememberTyped, wrongPasswordText } from '@/lib/supabase/passwordRpc'
import { troubleOf } from '@/lib/trouble'
import { RESET_EMAILS_ON } from './password'
import { TickMark } from '@/components/shared/TickMark'
import { Spinner } from '@/components/ui/spinner'
import { cssMs, shake } from '@/lib/motion'

const schema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
})
type Values = z.infer<typeof schema>

export default function LoginPage() {
  const [failed, setFailed] = useState<string | null>(null)
  // The server did not answer: not a wrong password.
  const [trouble, setTrouble] = useState<unknown>(null)
  const [show, setShow] = useState(false)
  const [entered, setEntered] = useState(false)
  // Set only once the form is valid: react-hook-form's isSubmitting is already true while it checks the fields.
  const [sending, setSending] = useState(false)
  const fields = useRef<HTMLDivElement>(null)
  const { register, handleSubmit, formState, setFocus } = useForm<Values>({ resolver: zodResolver(schema) })

  const onSubmit = async (v: Values) => {
    typing()
    setSending(true)
    rememberTyped(v.password)
    const { error } = await supabase.auth.signInWithPassword(v)
    // On success the auth listener updates state and the route redirects by role; the button says so until then.
    if (!error) return setEntered(true)
    if (troubleOf(error) !== 'other') {
      setSending(false)
      return setTrouble(error)
    }
    const by = await oldPasswordHint(v.email, v.password)
    setSending(false)
    setFailed(wrongPasswordText(by))
    // The button opens back into its pill, then the fields shake.
    setTimeout(() => shake(fields.current), cssMs('--dur-sheet'))
    setFocus('password', { shouldSelect: true })
  }

  function typing() {
    setFailed(null)
    setTrouble(null)
  }
  const busy = entered || (sending && formState.isSubmitting)
  const said = entered ? 'Welcome' : busy ? 'Logging in…' : 'Log in'

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <h1 className="flex flex-1 items-center justify-center py-8">
        <span className="relative">
          {/* A blurred copy behind the logo. Only its opacity moves, so the glow stays smooth on any phone. */}
          <span aria-hidden="true" className="login-glow absolute inset-0"><MarkrWord className="text-7xl min-[400px]:text-8xl" /></span>
          <MarkrWord className="relative text-7xl min-[400px]:text-8xl" />
        </span>
        <span className="sr-only"> Log in</span>
      </h1>

      <div className="flex flex-col gap-6">
        <form onSubmit={handleSubmit(onSubmit, () => shake(fields.current))} className="flex flex-col gap-6" noValidate>
            {loginEnded() && !failed && <p role="status" className="text-base font-semibold">{LOGIN_ENDED}</p>}
            <div ref={fields} className="flex flex-col gap-6">
            <Field label="Email" type="email" autoComplete="username" inputMode="email" aria-invalid={!!failed || !!formState.errors.email} error={formState.errors.email?.message} {...register('email', { onChange: typing })} />
            <div className="odl-field">
              <label htmlFor="login-password" className="odl-lab">
                <span className="odl-name">Password</span>
                <span className="relative block">
                  <input
                    id="login-password"
                    type={show ? 'text' : 'password'}
                    autoComplete="current-password"
                    aria-invalid={!!failed || !!formState.errors.password}
                    aria-describedby={formState.errors.password ? 'login-password-err' : undefined}
                    className="odl-input w-full !pr-14"
                    {...register('password', { onChange: typing })}
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    aria-pressed={show}
                    className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted-foreground"
                  >
                    {show ? <EyeSlash key="hide" size={20} className="kit-swap" aria-hidden="true" /> : <Eye key="show" size={20} className="kit-swap" aria-hidden="true" />}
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
            </div>
            {failed && <p role="alert" className="error-in text-base text-[var(--danger)]">{failed}</p>}
            {!!trouble && <Unavailable error={trouble} onRetry={() => void handleSubmit(onSubmit)()} />}
            {/* The orange is its own layer, closed into a circle by clip-path: the button keeps its size, so nothing moves and the focus ring stays whole. */}
            <button type="submit" disabled={formState.isSubmitting || entered} aria-label={said} data-busy={busy || undefined} className={`${primaryBtn} login-btn relative lg:w-full motion-safe:disabled:opacity-100`}>
              <span aria-hidden="true" className="login-fill absolute inset-0 rounded-full bg-accent" />
              <span aria-hidden="true" className="login-label relative">Log in</span>
              {busy && (
                <span aria-hidden="true" className="login-wait absolute inset-0 flex items-center justify-center gap-2">
                  {entered ? <TickMark className="size-6" /> : <Spinner />}
                  <span className="motion-safe:hidden">{said}</span>
                </span>
              )}
            </button>
            <span role="status" className="sr-only">{busy ? said : ''}</span>
          </form>
        {RESET_EMAILS_ON && <Link to="/forgot-password" className="inline-flex min-h-12 items-center justify-center text-sm text-muted-foreground underline">Forgot password?</Link>}
        <Link to="/privacy" className="inline-flex min-h-12 items-center justify-center text-base text-muted-foreground underline">Privacy policy</Link>
      </div>
    </main>
  )
}
