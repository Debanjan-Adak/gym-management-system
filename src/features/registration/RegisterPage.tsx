import { Amount } from '@/components/shared/ListCard'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router'
import { z } from 'zod'
import { Field, primaryBtn } from '@/components/shared/Field'
import { FullScreenMessage } from '@/components/shared/FullScreenMessage'
import { Block, PageSkeleton } from '@/components/shared/Skeleton'
import { normalizeIndianPhone } from '@/lib/contact'
import { callFunction } from '@/lib/supabase/functions'
import { HealthFields } from '@/features/health/HealthFields'
import { Declaration } from '@/features/health/HealthProfile'
import { usePlans } from '@/features/public/api'
import { PlanKindIcon } from '@/components/shared/PlanKindIcon'
import { formatINR } from '@/lib/format'
import { emptyValues, signupQuestions, toPayload, validate, type FormValues, type SectionId } from '@/features/health/health-questions'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

type Reply<T> = { success: boolean; error?: string; data?: T }
type Invite = { registration_type: 'MEMBER' | 'TRAINER'; intended_name: string; intended_email: string | null; intended_phone: string | null }

const schema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name').max(100),
  email: z.email('Enter a valid email'),
  phone: z.string().trim().refine((v) => normalizeIndianPhone(v) !== null, 'Enter your 10-digit mobile number'),
  date_of_birth: z.string().refine((v) => v === '' || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v > '1900-01-01' && v <= new Date().toISOString().slice(0, 10)), 'Enter a real date of birth'),
  // Trainer links only (checked below for trainers).
  experience_years: z.string(),
  specializations: z.string().max(300),
  qualifications: z.string().max(500),
  bio: z.string().max(600),
  // Member links only (checked in stepValid): printed on the member card.
  address: z.string().trim().max(300, 'Keep the address under 300 characters'),
})
type Values = z.infer<typeof schema>

// A member's sign-up follows the gym's paper health form, one topic per step so a phone shows one short screen at a time.
const STEPS: { id: SectionId; title: string }[] = [
  { id: 'about', title: 'About you' },
  { id: 'medical', title: 'Health screening' },
  { id: 'lifestyle', title: 'Lifestyle' },
  { id: 'goals', title: 'Fitness goals' },
  { id: 'body', title: 'Body' },
]
const HEALTH_QUESTIONS = STEPS.flatMap((s) => signupQuestions(s.id))
const BASE_FIELDS = ['full_name', 'email', 'phone', 'date_of_birth'] as const

/** Answers survive a reload or a closed tab for this link (this browser only). */
function useDraft(token: string) {
  const key = `register-health-${token}`
  const [values, setValues] = useState<FormValues>(() => {
    try {
      const saved = sessionStorage.getItem(key)
      if (saved) return { ...emptyValues(HEALTH_QUESTIONS), ...JSON.parse(saved) }
    } catch { /* storage blocked: start empty */ }
    return emptyValues(HEALTH_QUESTIONS)
  })
  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify(values)) } catch { /* ignore */ }
  }, [key, values])
  const clear = () => { try { sessionStorage.removeItem(key) } catch { /* ignore */ } }
  return [values, setValues, clear] as const
}

/** The sign-up details typed so far in this tab, if any. */
function savedBase(key: string): Partial<Values> {
  try { return JSON.parse(sessionStorage.getItem(key) ?? '{}') } catch { return {} }
}

/** "Strength, Yoga , cardio" -> ["Strength", "Yoga", "cardio"] */
const list = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 20)

// The fingerprint ID is given by the reader after approval, so the form never asks for one.
function FingerprintTile() {
  return (
    <section className="rounded-[var(--radius-lg)] bg-tile-paper p-4 text-tile-paper-fg">
      <p className="text-sm opacity-70">Your fingerprint</p>
      <p className="mt-1 text-base">After the gym approves you, put your finger on the reader at the front desk. Your account is made then.</p>
    </section>
  )
}

/** Public sign-up, opened from an invitation link or QR code. A member link shows the member form (the gym's health
 *  form, in steps), a trainer link the trainer application. Nobody types these details for them: the person fills them in here. */
export default function RegisterPage() {
  const { token = '' } = useParams()
  const [step, setStep] = useState(0)
  const [health, setHealth, clearDraft] = useDraft(token)
  const [healthErrors, setHealthErrors] = useState<Record<string, string>>({})
  const [consent, setConsent] = useState(false)
  const [consentErr, setConsentErr] = useState(false)
  // What they are joining for decides which plans they can pick (gym, yoga, or a gym + yoga plan).
  const [joinGym, setJoinGym] = useState(true)
  const [joinYoga, setJoinYoga] = useState(false)
  const [planId, setPlanId] = useState('')
  const [planErr, setPlanErr] = useState<string | null>(null)
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER' | ''>('')
  const [genderErr, setGenderErr] = useState(false)
  const plans = usePlans()
  const wantKind = joinGym && joinYoga ? 'GYM_YOGA' : joinYoga ? 'YOGA' : joinGym ? 'GYM' : null
  const planChoices = (plans.data ?? []).filter((p) => p.kind === wantKind)

  const setup = useQuery({
    queryKey: ['register', token],
    retry: false,
    staleTime: Infinity,
    queryFn: async () => {
      const valid = await callFunction<Reply<Invite>>('registration-invitation-validate', { method: 'GET', query: { token } })
      if (!valid.data.success || !valid.data.data) throw new Error('invalid')
      return { invite: valid.data.data }
    },
  })
  const trainer = setup.data?.invite.registration_type === 'TRAINER'

  const baseKey = `register-base-${token}`
  const submit = useMutation({
    mutationFn: async (v: Values) => {
      const formData: Record<string, unknown> = v.date_of_birth ? { date_of_birth: v.date_of_birth } : {}
      if (!trainer) {
        formData.health = { ...toPayload(HEALTH_QUESTIONS, health), consent: true }
        formData.plan_id = planId
        formData.joining_for = wantKind
        formData.gender = gender
        formData.address = v.address
      }
      const r = await callFunction<Reply<unknown>>('registration-submit', {
        body: {
          token, full_name: v.full_name, email: v.email, phone: normalizeIndianPhone(v.phone),
          form_data: formData,
          trainer_details: trainer
            ? {
                experience_years: v.experience_years.trim(),
                specializations: list(v.specializations),
                qualifications: list(v.qualifications),
                bio: v.bio.trim(),
              }
            : null,
        },
      })
      if (!r.data.success) throw new Error(r.data.error ?? 'failed')
    },
    onSuccess: () => { clearDraft(); try { sessionStorage.removeItem(baseKey) } catch { /* ignore */ } },
  })

  const { register, handleSubmit, formState, setError, trigger, getValues, watch } = useForm<Values>({
    resolver: zodResolver(schema),
    values: setup.data
      ? {
          // Only real names and contacts staff may have typed; never a placeholder label.
          full_name: /^(member|trainer) invite$/i.test(setup.data.invite.intended_name.trim()) ? '' : setup.data.invite.intended_name,
          email: setup.data.invite.intended_email ?? '',
          phone: setup.data.invite.intended_phone?.replace(/^\+91/, '') ?? '',
          date_of_birth: '', experience_years: '', specializations: '', qualifications: '', bio: '', address: '',
          ...savedBase(baseKey),
        }
      : undefined,
  })

  // Keep what they typed (this tab only), so a reload or a discarded background tab does not lose it.
  useEffect(() => {
    const sub = watch((v) => { try { sessionStorage.setItem(baseKey, JSON.stringify(v)) } catch { /* ignore */ } })
    return () => sub.unsubscribe()
  }, [watch, baseKey])

  const onSubmit = (v: Values) => {
    if (trainer) {
      if (!/^\d{1,2}$/.test(v.experience_years.trim())) return setError('experience_years', { message: 'Enter your years of experience (0 to 99)' })
      if (list(v.specializations).length === 0) return setError('specializations', { message: 'Write at least one, e.g. Strength, Weight loss' })
    }
    submit.mutate(v)
  }

  /** Checks this step's answers; shows the errors and scrolls to the first one. */
  const stepValid = async () => {
    let ok = true
    if (step === 0 && !trainer) {
      const e = !wantKind ? 'Pick gym, yoga or both' : !planChoices.some((p) => p.id === planId) ? 'Pick a plan' : null
      setPlanErr(e)
      if (e) ok = false
    }
    if (step === 0) {
      ok = await trigger([...BASE_FIELDS])
      if (!getValues('date_of_birth')) { setError('date_of_birth', { message: 'Enter your date of birth' }); ok = false }
      if (!trainer) {
        setGenderErr(!gender)
        if (!gender) ok = false
        if (!(await trigger('address')) || !getValues('address').trim()) { setError('address', { message: 'Enter your address' }); ok = false }
      }
    }
    const e = validate(signupQuestions(STEPS[step].id), health)
    setHealthErrors(e)
    if (Object.keys(e).length) ok = false
    if (step === STEPS.length - 1) { setConsentErr(!consent); if (!consent) ok = false }
    if (!ok) requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
    return ok
  }
  const go = (n: number) => { setStep(n); window.scrollTo({ top: 0 }) }
  const next = async () => {
    if (!(await stepValid())) return
    if (step < STEPS.length - 1) go(step + 1)
    else handleSubmit(onSubmit)()
  }

  if (setup.isPending) return <PageSkeleton />
  if (setup.isError) {
    return (
      <FullScreenMessage title="Link not valid">
        <p className="text-muted-foreground">This link has expired or was already used. Ask the front desk for a new one.</p>
      </FullScreenMessage>
    )
  }

  if (submit.isSuccess) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-8">
        <h1 className="text-4xl font-black">Submitted</h1>
        <p className="text-muted-foreground">
          {trainer ? 'The owner will review your application.' : 'The gym will review your details.'} Once approved, register your fingerprint at the front desk.
          You will then get an email to set your password.
        </p>
        <FingerprintTile />
      </main>
    )
  }

  const baseFields = (
    <>
      <Field label="Full name" autoComplete="name" error={formState.errors.full_name?.message} {...register('full_name')} />
      <Field label="Email" type="email" inputMode="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
      <Field label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="10 digits" error={formState.errors.phone?.message} {...register('phone')} />
      <Field label={trainer ? 'Date of birth (optional)' : 'Date of birth'} type="date" autoComplete="bday" error={formState.errors.date_of_birth?.message} {...register('date_of_birth')} />
    </>
  )

  if (trainer) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 py-8">
        <div>
          <p className="text-sm font-semibold text-muted-foreground">Trainer application</p>
          <h1 className="text-4xl font-black">Apply as a trainer</h1>
        </div>
        <FingerprintTile />
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          {baseFields}
          <h2 className="mt-2 text-lg font-extrabold">About your training</h2>
          <Field label="Years of experience" type="number" inputMode="numeric" min={0} max={99} error={formState.errors.experience_years?.message} {...register('experience_years')} />
          <Field label="What you train" placeholder="e.g. Strength, Weight loss, Yoga" error={formState.errors.specializations?.message} {...register('specializations')} />
          <Field label="Certificates and courses (optional)" placeholder="e.g. ACE Personal Trainer, First aid" error={formState.errors.qualifications?.message} {...register('qualifications')} />
          <label className="flex flex-col gap-2 text-sm text-muted-foreground">
            About you (optional)
            <textarea rows={4} maxLength={600} className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-background p-3 text-base text-foreground" {...register('bio')} />
          </label>
          {submit.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't submit. Check your details and try again.</p>}
          <p className="text-base text-muted-foreground">By continuing you agree to the <Link to="/privacy" target="_blank" className="underline">Privacy policy</Link>.</p>
          <button type="submit" disabled={submit.isPending} className={primaryBtn}>{submit.isPending ? <><Spinner />Sending…</> : 'Send application'}</button>
        </form>
      </main>
    )
  }

  const last = step === STEPS.length - 1
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 py-8">
      <div>
        <p className="text-sm font-semibold text-muted-foreground">New member · Step {step + 1} of {STEPS.length}</p>
        <h1 className="text-4xl font-black">{step === 0 ? 'Join the gym' : STEPS[step].title}</h1>
        {/* Progress: one segment per step. */}
        <ol aria-label="Steps" className="mt-4 flex gap-2">
          {STEPS.map((s, i) => (
            <li key={s.id} aria-current={i === step ? 'step' : undefined} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-accent' : 'bg-foreground/15'}`}>
              <span className="sr-only">{s.title}{i < step ? ', done' : ''}</span>
            </li>
          ))}
        </ol>
      </div>
      {step === 0 && <FingerprintTile />}

      <form onSubmit={(e) => { e.preventDefault(); next() }} className="flex flex-col gap-6" noValidate>
        {step === 0 && baseFields}
        {step === 0 && (
          <>
            <fieldset>
              <legend className="mb-2 text-sm text-muted-foreground">Gender</legend>
              <div role="radiogroup" aria-label="Gender" aria-invalid={genderErr} className="flex gap-2">
                {([['MALE', 'Male'], ['FEMALE', 'Female'], ['OTHER', 'Other']] as const).map(([v, l]) => (
                  <button key={v} type="button" role="radio" aria-checked={gender === v} onClick={() => { setGender(v); setGenderErr(false) }}
                    className={btn('secondary', 'sm', 'flex-1 aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background')}>
                    {l}
                  </button>
                ))}
              </div>
              {genderErr && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Pick one</p>}
            </fieldset>
            <label className="flex flex-col gap-2 text-sm text-muted-foreground">
              Address
              <textarea rows={3} maxLength={300} autoComplete="street-address" aria-invalid={!!formState.errors.address}
                className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-background p-3 text-base text-foreground" {...register('address')} />
              {formState.errors.address && <span role="alert" className="text-sm text-[var(--danger)]">{formState.errors.address.message}</span>}
            </label>
          </>
        )}
        {step === 0 && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm text-muted-foreground">Joining for</legend>
            <div className="flex gap-2">
              {[{ on: joinGym, set: setJoinGym, label: 'Gym', kind: 'GYM' }, { on: joinYoga, set: setJoinYoga, label: 'Yoga', kind: 'YOGA' }].map((x) => (
                <button key={x.label} type="button" aria-pressed={x.on} onClick={() => { x.set(!x.on); setPlanId('') }}
                  className={btn('secondary', 'sm', 'flex-1 aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background')}>
                  <PlanKindIcon kind={x.kind} size={16} />{x.label}
                </button>
              ))}
            </div>
            {wantKind && (
              <div role="radiogroup" aria-label="Plan" aria-invalid={!!planErr} className="flex flex-col gap-2">
                {plans.isPending ? <div role="status" aria-label="Loading plans" className="flex flex-col gap-2"><Block className="h-14 rounded-[var(--radius-md)]" /><Block className="h-14 rounded-[var(--radius-md)]" i={1} /></div>
                  : planChoices.length === 0 ? <p className="text-sm text-muted-foreground">No {wantKind === 'GYM_YOGA' ? 'gym + yoga' : wantKind.toLowerCase()} plans yet. Ask at the front desk.</p>
                  : planChoices.map((p) => (
                    <button key={p.id} type="button" role="radio" aria-checked={planId === p.id} onClick={() => { setPlanId(p.id); setPlanErr(null) }}
                      className="flex min-h-14 items-center justify-between gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-left aria-checked:border-foreground aria-checked:bg-foreground/10">
                      <span className="flex min-w-0 items-center gap-3">
                        <PlanKindIcon kind={p.kind} size={20} className="text-muted-foreground" />
                        <span className="min-w-0">
                        <span className="block font-semibold">{p.name}</span>
                        <span className="block text-sm text-muted-foreground">{p.duration_days} days{p.free_yoga_classes ? ` · ${p.free_yoga_classes} free yoga classes` : ''}</span>
                        </span>
                      </span>
                      <Amount value={formatINR(Number(p.price))} />
                    </button>
                  ))}
              </div>
            )}
            {planErr && <p role="alert" className="text-sm text-[var(--danger)]">{planErr}</p>}
          </fieldset>
        )}
        <HealthFields
          idPrefix="reg"
          questions={signupQuestions(STEPS[step].id)}
          values={health}
          errors={healthErrors}
          onChange={(k, v) => { setHealth((p) => ({ ...p, [k]: v })); setHealthErrors((e) => (e[k.replace(/__yn$/, '')] ? { ...e, [k.replace(/__yn$/, '')]: '' } : e)) }}
        />
        {last && (
          <>
            <Declaration checked={consent} onChange={(v) => { setConsent(v); if (v) setConsentErr(false) }} error={consentErr} />
          </>
        )}

        {submit.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't submit. Check your details and try again.</p>}
        {last && <p className="text-base text-muted-foreground">By continuing you agree to the <Link to="/privacy" target="_blank" className="underline">Privacy policy</Link>.</p>}
        <div className="sticky bottom-0 -mx-4 flex gap-3 border-t bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {step > 0 && (
            <button type="button" onClick={() => go(step - 1)} className={btn('secondary', 'lg')}>Back</button>
          )}
          <button type="submit" disabled={submit.isPending} className={`flex-1 ${primaryBtn}`}>
            {submit.isPending ? <><Spinner />Sending…</> : last ? 'Submit' : 'Next'}
          </button>
        </div>
      </form>
    </main>
  )
}
