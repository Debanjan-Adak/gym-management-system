import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { useParams } from 'react-router'
import { z } from 'zod'
import { Field, primaryBtn } from '@/components/shared/Field'
import { FullScreenMessage } from '@/components/shared/FullScreenMessage'
import { FullScreenSpinner } from '@/components/shared/Spinner'
import { normalizeIndianPhone } from '@/lib/contact'
import { callFunction } from '@/lib/supabase/functions'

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
})
type Values = z.infer<typeof schema>

/** "Strength, Yoga , cardio" -> ["Strength", "Yoga", "cardio"] */
const list = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 20)

// The fingerprint ID is given by the reader after approval, so the form never asks for one.
function FingerprintTile() {
  return (
    <section className="rounded-[var(--radius-lg)] bg-tile-paper p-5 text-tile-paper-fg">
      <p className="text-sm opacity-70">Your fingerprint</p>
      <p className="mt-1 text-base">After the gym approves you, put your finger on the reader at the front desk. Your account is made then.</p>
    </section>
  )
}

/** Public sign-up, opened from an invitation link or QR code. A member link shows the member form, a trainer link the
 *  trainer application. Nobody types these details for them: the person fills them in here. */
export default function RegisterPage() {
  const { token = '' } = useParams()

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

  const submit = useMutation({
    mutationFn: async (v: Values) => {
      const r = await callFunction<Reply<unknown>>('registration-submit', {
        body: {
          token, full_name: v.full_name, email: v.email, phone: normalizeIndianPhone(v.phone),
          form_data: v.date_of_birth ? { date_of_birth: v.date_of_birth } : {},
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
  })

  const { register, handleSubmit, formState, setError } = useForm<Values>({
    resolver: zodResolver(schema),
    values: setup.data
      ? {
          // Only real names and contacts staff may have typed; never a placeholder label.
          full_name: /^(member|trainer) invite$/i.test(setup.data.invite.intended_name.trim()) ? '' : setup.data.invite.intended_name,
          email: setup.data.invite.intended_email ?? '',
          phone: setup.data.invite.intended_phone?.replace(/^\+91/, '') ?? '',
          date_of_birth: '', experience_years: '', specializations: '', qualifications: '', bio: '',
        }
      : undefined,
  })

  const onSubmit = (v: Values) => {
    if (trainer) {
      if (!/^\d{1,2}$/.test(v.experience_years.trim())) return setError('experience_years', { message: 'Enter your years of experience (0 to 99)' })
      if (list(v.specializations).length === 0) return setError('specializations', { message: 'Write at least one, e.g. Strength, Weight loss' })
    }
    submit.mutate(v)
  }

  if (setup.isPending) return <FullScreenSpinner />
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

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 py-8">
      <div>
        <p className="text-sm font-semibold text-muted-foreground">{trainer ? 'Trainer application' : 'New member'}</p>
        <h1 className="text-4xl font-black">{trainer ? 'Apply as a trainer' : 'Join the gym'}</h1>
      </div>
      <FingerprintTile />
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <Field label="Full name" autoComplete="name" error={formState.errors.full_name?.message} {...register('full_name')} />
        <Field label="Email" type="email" inputMode="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
        <Field label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="10 digits" error={formState.errors.phone?.message} {...register('phone')} />
        <Field label="Date of birth (optional)" type="date" error={formState.errors.date_of_birth?.message} {...register('date_of_birth')} />

        {trainer && (
          <>
            <h2 className="mt-2 text-lg font-extrabold">About your training</h2>
            <Field label="Years of experience" type="number" inputMode="numeric" min={0} max={99} error={formState.errors.experience_years?.message} {...register('experience_years')} />
            <Field label="What you train" placeholder="e.g. Strength, Weight loss, Yoga" error={formState.errors.specializations?.message} {...register('specializations')} />
            <Field label="Certificates and courses (optional)" placeholder="e.g. ACE Personal Trainer, First aid" error={formState.errors.qualifications?.message} {...register('qualifications')} />
            <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
              About you (optional)
              <textarea rows={4} maxLength={600} className="rounded-md border border-[var(--border-strong)] bg-background p-3 text-base text-foreground" {...register('bio')} />
            </label>
          </>
        )}

        {submit.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't submit. Check your details and try again.</p>}
        <button type="submit" disabled={submit.isPending} className={primaryBtn}>{submit.isPending ? 'Sending…' : trainer ? 'Send application' : 'Submit'}</button>
      </form>
    </main>
  )
}
