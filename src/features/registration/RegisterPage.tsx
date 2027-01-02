import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router'
import { z } from 'zod'
import { Field, TextAreaField } from '@/components/shared/Field'
import { FullScreenMessage } from '@/components/shared/FullScreenMessage'
import { Block, PageSkeleton } from '@/components/shared/Skeleton'
import { normalizeIndianPhone } from '@/lib/contact'
import { callFunction } from '@/lib/supabase/functions'
import { StepBar } from '@/components/shared/StepBar'
import { HealthFields } from '@/features/health/HealthFields'
import { Declaration } from '@/features/health/HealthProfile'
import { useGymProfile, usePlans } from '@/features/public/api'
import { PlanKindIcon } from '@/components/shared/PlanKindIcon'
import { formatINR } from '@/lib/format'
import { emptyValues, signupQuestions, storable, toPayload, validate, type FormValues, type Question, type SectionId } from '@/features/health/health-questions'
import { CheckCircle, WarningCircle } from '@phosphor-icons/react'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'
import { pickByKey, tabStop } from '@/lib/roving'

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
const of = (id: SectionId, ...keys: string[]) => signupQuestions(id).filter((q) => keys.length === 0 || keys.includes(q.key))
const STEPS: { id: 'contact' | 'about' | 'plan' | 'medical' | 'habits' | 'goals' | 'body'; title: string; questions: Question[] }[] = [
  { id: 'contact', title: 'Your details', questions: [] },
  { id: 'about', title: 'About you', questions: of('about', 'occupation', 'emergency_name', 'emergency_phone') },
  { id: 'plan', title: 'Your plan', questions: of('about', 'joining_date', 'trainer_preference', 'training_experience') },
  { id: 'medical', title: 'Your health', questions: of('medical') },
  { id: 'habits', title: 'Your habits', questions: of('lifestyle') },
  { id: 'goals', title: 'Your goals', questions: of('goals') },
  { id: 'body', title: 'Your body', questions: of('body') },
]
const HEALTH_QUESTIONS = STEPS.flatMap((s) => s.questions)
const PICKED = 'aria-checked:bg-accent aria-checked:text-accent-foreground'
// The health answers do not outlive the page, so a reload starts again no further on than the first of them.
const FIRST_HEALTH_STEP = STEPS.findIndex((s) => s.id === 'medical')

/** The plain details survive a reload for this link (this tab only). Health answers are held in memory and never stored. */
function useDraft(token: string) {
  const key = `register-health-${token}`
  const [values, setValues] = useState<FormValues>(() => {
    try {
      const saved = sessionStorage.getItem(key)
      if (saved) return { ...emptyValues(HEALTH_QUESTIONS), ...storable(JSON.parse(saved)) }
    } catch { /* storage blocked: start empty */ }
    return emptyValues(HEALTH_QUESTIONS)
  })
  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify(storable(values))) } catch { /* ignore */ }
  }, [key, values])
  const clear = () => { try { sessionStorage.removeItem(key) } catch { /* ignore */ } }
  return [values, setValues, clear] as const
}

/** What was typed or picked so far in this tab, if any. */
function saved<T extends object>(key: string): Partial<T> {
  try { return JSON.parse(sessionStorage.getItem(key) ?? '{}') as Partial<T> } catch { return {} }
}
type Picks = { step: number; joinGym: boolean; joinYoga: boolean; planId: string; gender: 'MALE' | 'FEMALE' | 'OTHER' | '' }

/** "Strength, Yoga , cardio" -> ["Strength", "Yoga", "cardio"] */
const list = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 20)

/** What happens after the form is sent, in order. The gym sends no email: the front desk hands over the password. */
function WhatNext({ by }: { by: string }) {
  return (
    <ol className="flex flex-col gap-4 rounded-[var(--radius-lg)] bg-tile-paper p-4 text-tile-paper-fg">
      {[`${by} checks your details.`, 'Come to the front desk and put your finger on the reader.', 'The front desk gives you your password. Log in with your email.'].map((t, i) => (
        <li key={t} className="flex items-start gap-3 text-base font-semibold">
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-tile-paper-fg text-tile-paper">{i + 1}</span>
          <span className="pt-1">{t}</span>
        </li>
      ))}
    </ol>
  )
}

/** Public sign-up, opened from an invitation link or QR code. A member link shows the member form (the gym's health
 *  form, in steps), a trainer link the trainer application. Nobody types these details for them: the person fills them in here. */
export default function RegisterPage() {
  const { token = '' } = useParams()
  const picksKey = `register-picks-${token}`
  const [picks] = useState(() => saved<Picks>(picksKey))
  const [step, setStep] = useState(Math.min(picks.step ?? 0, FIRST_HEALTH_STEP))
  const title = useRef<HTMLHeadingElement>(null)
  const [health, setHealth, clearDraft] = useDraft(token)
  const [healthErrors, setHealthErrors] = useState<Record<string, string>>({})
  const [consent, setConsent] = useState(false)
  const [consentErr, setConsentErr] = useState(false)
  // What they are joining for decides which plans they can pick (gym, yoga, or a gym + yoga plan).
  const [joinGym, setJoinGym] = useState(picks.joinGym ?? true)
  const [joinYoga, setJoinYoga] = useState(picks.joinYoga ?? false)
  const [planId, setPlanId] = useState(picks.planId ?? '')
  const [planErr, setPlanErr] = useState<string | null>(null)
  const [gender, setGender] = useState<Picks['gender']>(picks.gender ?? '')
  const [genderErr, setGenderErr] = useState(false)
  useEffect(() => {
    try { sessionStorage.setItem(picksKey, JSON.stringify({ step, joinGym, joinYoga, planId, gender } satisfies Picks)) } catch { /* ignore */ }
  }, [picksKey, step, joinGym, joinYoga, planId, gender])
  const gym = useGymProfile().data?.gym_name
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
    onSuccess: () => { clearDraft(); try { sessionStorage.removeItem(baseKey); sessionStorage.removeItem(picksKey) } catch { /* ignore */ } },
  })

  // Made once per link: made again on every draw it would put the form back and clear its error messages.
  const start = useMemo((): Values | undefined => setup.data && ({
          // Only real names and contacts staff may have typed; never a placeholder label.
          full_name: /^(member|trainer) invite$/i.test(setup.data.invite.intended_name.trim()) ? '' : setup.data.invite.intended_name,
          email: setup.data.invite.intended_email ?? '',
          phone: setup.data.invite.intended_phone?.replace(/^\+91/, '') ?? '',
          date_of_birth: '', experience_years: '', specializations: '', qualifications: '', bio: '', address: '',
          ...saved<Values>(baseKey),
        }), [setup.data, baseKey])
  const { register, handleSubmit, formState, setError, trigger, getValues, watch } = useForm<Values>({
    resolver: zodResolver(schema),
    // Checked on leaving a field, never while it is typed for the first time; after that on every key.
    mode: 'onTouched',
    values: start,
  })

  // Keep what they typed (this tab only), so a reload or a discarded background tab does not lose it.
  useEffect(() => {
    const sub = watch((v) => { try { sessionStorage.setItem(baseKey, JSON.stringify(v)) } catch { /* ignore */ } })
    return () => sub.unsubscribe()
  }, [watch, baseKey])

  const onSubmit = (v: Values) => {
    if (trainer) {
      if (!/^\d{1,2}$/.test(v.experience_years.trim())) return setError('experience_years', { message: 'Enter your years of experience (0 to 99)' }, { shouldFocus: true })
      if (list(v.specializations).length === 0) return setError('specializations', { message: 'Write at least one, e.g. Strength, Weight loss' }, { shouldFocus: true })
    }
    submit.mutate(v)
  }

  /** Checks this step's answers; shows the errors and scrolls to the first one. */
  const stepValid = async () => {
    let ok = true
    const id = STEPS[step].id
    if (id === 'contact') ok = await trigger(['full_name', 'phone', 'email'])
    if (id === 'about') {
      ok = await trigger(['date_of_birth', 'address'])
      if (!getValues('date_of_birth')) { setError('date_of_birth', { message: 'Enter your date of birth' }); ok = false }
      if (!getValues('address').trim()) { setError('address', { message: 'Enter your address' }); ok = false }
      setGenderErr(!gender)
      if (!gender) ok = false
    }
    if (id === 'plan') {
      const e = !wantKind ? 'Pick gym, yoga or both' : !planChoices.some((p) => p.id === planId) ? 'Pick a plan' : null
      setPlanErr(e)
      if (e) ok = false
    }
    const e = validate(STEPS[step].questions, health)
    setHealthErrors(e)
    if (Object.keys(e).length) ok = false
    if (step === STEPS.length - 1) { setConsentErr(!consent); if (!consent) ok = false }
    if (!ok) requestAnimationFrame(() => {
      const bad = document.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')
      // A group is marked as a whole; focus goes to its one tab stop.
      const control = bad?.matches('input, textarea, button') ? bad : bad?.querySelector<HTMLElement>('[tabindex="0"]') ?? bad?.querySelector<HTMLElement>('input, button')
      control?.focus({ preventScroll: true })
      bad?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
    return ok
  }
  // The new step starts at its top, and a screen reader hears its name.
  const go = (n: number) => { setStep(n); window.scrollTo({ top: 0, behavior: 'instant' }); requestAnimationFrame(() => title.current?.focus({ preventScroll: true })) }
  const next = async () => {
    if (!(await stepValid())) return
    if (step < STEPS.length - 1) go(step + 1)
    else handleSubmit(onSubmit)()
  }

  if (setup.isPending) return <PageSkeleton />
  if (setup.isLoadingError) {
    return (
      <FullScreenMessage title="Link not valid">
        <p className="text-muted-foreground">This link has expired or was already used. Ask the front desk for a new one.</p>
      </FullScreenMessage>
    )
  }

  if (submit.isSuccess) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-8">
        <CheckCircle size={64} weight="fill" className="text-[var(--success)]" aria-hidden="true" />
        <h1 className="text-4xl font-black">Form sent</h1>
        <WhatNext by={trainer ? 'The owner' : gym ?? 'The gym'} />
        <p className="text-base text-muted-foreground">You can close this page.</p>
      </main>
    )
  }

  const err = formState.errors
  const contact = (
    <>
      <Field label="Full name" autoComplete="name" error={err.full_name?.message} {...register('full_name')} />
      <Field label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="10 digits" error={err.phone?.message} {...register('phone')} />
      <Field label="Email" type="email" inputMode="email" autoComplete="email" error={err.email?.message} {...register('email')} />
    </>
  )
  const birth = (label: string) => <Field label={label} type="date" max={new Date().toLocaleDateString('en-CA')} autoComplete="bday" error={err.date_of_birth?.message} {...register('date_of_birth')} />
  const failed = submit.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t send the form. Nothing is lost: check the internet and try again.</p>
  const privacy = <p className="text-base text-muted-foreground">By sending this you agree to the <Link to="/privacy" target="_blank" className="underline">Privacy policy</Link>.</p>

  if (trainer) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 py-8">
        <h1 className="text-4xl font-black">Join {gym ?? 'the gym'} as a trainer</h1>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          {contact}
          {birth('Date of birth (optional)')}
          <h2 className="mt-4 text-xl font-extrabold">Your training</h2>
          <Field label="Years of experience" type="number" inputMode="numeric" min={0} max={99} error={err.experience_years?.message} {...register('experience_years')} />
          <Field label="What you train" placeholder="e.g. Strength, Weight loss, Yoga" error={err.specializations?.message} {...register('specializations')} />
          <Field label="Certificates (optional)" placeholder="e.g. ACE Personal Trainer, First aid" error={err.qualifications?.message} {...register('qualifications')} />
          <TextAreaField label="About you (optional)" rows={4} maxLength={600} {...register('bio')} />
          {failed}
          {privacy}
          <button type="submit" disabled={submit.isPending} className={btn('primary', 'cta', 'w-full')}>{submit.isPending ? <><Spinner />Sending…</> : 'Send form'}</button>
        </form>
      </main>
    )
  }

  const { id, title: heading, questions } = STEPS[step]
  const last = step === STEPS.length - 1
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 pt-8">
      <div>
        <div className="flex items-center justify-between gap-4 text-base font-semibold text-muted-foreground">
          <span className="min-w-0 truncate">{gym ? `Join ${gym}` : 'Join the gym'}</span>
          <span className="shrink-0">Step {step + 1} of {STEPS.length}</span>
        </div>
        <div className="mt-2"><StepBar steps={STEPS.map((s) => s.title)} at={step} /></div>
        <h1 ref={title} tabIndex={-1} className="mt-6 text-4xl font-black outline-none">{heading}</h1>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); void next() }} className="flex flex-1 flex-col gap-6" noValidate>
        <div key={id} className="page-in flex flex-1 flex-col gap-6">
          {id === 'contact' && contact}
          {id === 'about' && (
            <>
              {birth('Date of birth')}
              <fieldset>
                <legend className="mb-2 text-base font-bold">Gender</legend>
                <div role="radiogroup" aria-label="Gender" aria-invalid={genderErr} aria-describedby={genderErr ? 'gender-err' : undefined} onKeyDown={pickByKey} className="grid grid-cols-3 gap-2">
                  {([['MALE', 'Male'], ['FEMALE', 'Female'], ['OTHER', 'Other']] as const).map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={gender === v} tabIndex={v === (gender || 'MALE') ? 0 : -1} onClick={() => { setGender(v); setGenderErr(false) }} className={btn('secondary', 'lg', `px-2 ${PICKED}`)}>{l}</button>
                  ))}
                </div>
                {genderErr && <div className="odl-field"><p id="gender-err" role="alert" className="odl-error"><WarningCircle size={16} aria-hidden="true" /><span>Pick one</span></p></div>}
              </fieldset>
              <TextAreaField label="Address" rows={3} maxLength={300} autoComplete="street-address" error={err.address?.message} {...register('address')} />
            </>
          )}
          {id === 'plan' && (
            <fieldset className="flex flex-col gap-4">
              <legend className="mb-2 text-base font-bold">What will you use? Pick one or both</legend>
              <div className="grid grid-cols-2 gap-2">
                {[{ on: joinGym, set: setJoinGym, label: 'Gym', kind: 'GYM' }, { on: joinYoga, set: setJoinYoga, label: 'Yoga', kind: 'YOGA' }].map((x) => (
                  <button key={x.label} type="button" aria-pressed={x.on} onClick={() => { x.set(!x.on); setPlanId(''); setPlanErr(null) }}
                    className={`kit-card ${x.on ? 'kit-tone-orange' : 'kit-tone-ink'} flex min-h-28 flex-col justify-between rounded-[var(--radius-lg)] p-4 text-left text-lg font-extrabold`}>
                    {x.label}<PlanKindIcon kind={x.kind} size={32} />
                  </button>
                ))}
              </div>
              {wantKind && (
                <div role="radiogroup" aria-label="Plan" aria-invalid={!!planErr} aria-describedby={planErr ? 'plan-err' : undefined} onKeyDown={pickByKey} className="flex flex-col gap-2">
                  {plans.isPending ? <div role="status" aria-label="Loading plans" className="flex flex-col gap-2"><Block className="h-20 rounded-[var(--radius-lg)]" /><Block className="h-20 rounded-[var(--radius-lg)]" i={1} /></div>
                    : plans.isLoadingError ? <p className="text-base">Couldn’t load the plans. <button type="button" onClick={() => plans.refetch()} className="min-h-11 underline">Try again</button></p>
                    : planChoices.length === 0 ? <p className="text-base text-muted-foreground">No {wantKind === 'GYM_YOGA' ? 'gym and yoga' : wantKind.toLowerCase()} plans yet. Ask at the front desk.</p>
                    : planChoices.map((p) => (
                      <button key={p.id} type="button" role="radio" aria-checked={planId === p.id} tabIndex={p.id === tabStop(planChoices.map((c) => c.id), planId) ? 0 : -1} onClick={() => { setPlanId(p.id); setPlanErr(null) }}
                        className={`flex min-h-20 items-center justify-between gap-4 rounded-[var(--radius-lg)] bg-secondary p-4 text-left ${PICKED}`}>
                        <span className="min-w-0">
                          <span className="block text-lg font-extrabold">{p.name}</span>
                          <span className="block text-base">{p.duration_days} days{p.free_yoga_classes ? `, ${p.free_yoga_classes} yoga classes free` : ''}</span>
                        </span>
                        {/* On the picked orange card the figure takes the card's ink: green does not read there. */}
                        <span className={`shrink-0 text-xl font-black tabular-nums ${planId === p.id ? '' : 'money'}`}>{formatINR(Number(p.price))}</span>
                      </button>
                    ))}
                </div>
              )}
              {planErr && <div className="odl-field"><p id="plan-err" role="alert" className="odl-error"><WarningCircle size={16} aria-hidden="true" /><span>{planErr}</span></p></div>}
              <p className="text-base text-muted-foreground">You pay at the front desk.</p>
            </fieldset>
          )}
          <HealthFields
            idPrefix="reg"
            questions={questions}
            values={health}
            errors={healthErrors}
            onChange={(k, v) => { setHealth((p) => ({ ...p, [k]: v })); setHealthErrors((e) => (e[k.replace(/__yn$/, '')] ? { ...e, [k.replace(/__yn$/, '')]: '' } : e)) }}
          />
          {last && <Declaration checked={consent} onChange={(v) => { setConsent(v); if (v) setConsentErr(false) }} error={consentErr} />}
          {failed}
          {last && privacy}
        </div>
        <div className="sticky bottom-0 -mx-4 flex gap-2 border-t bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          {step > 0 && <div className="shrink-0"><button type="button" onClick={() => go(step - 1)} className={btn('secondary', 'cta')}>Back</button></div>}
          <button type="submit" disabled={submit.isPending} className={btn('primary', 'cta', 'min-w-0 flex-1')}>
            {submit.isPending ? <><Spinner />Sending…</> : last ? 'Send form' : 'Next'}
          </button>
        </div>
      </form>
    </main>
  )
}
