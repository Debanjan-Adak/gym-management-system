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
})
type Values = z.infer<typeof schema>

// The fingerprint ID is given by the reader after approval, so the form no longer asks for one.
function FingerprintTile() {
  return (
    <section className="rounded-[var(--radius-lg)] bg-tile-paper p-5 text-tile-paper-fg">
      <p className="text-sm opacity-70">Your fingerprint</p>
      <p className="mt-1 text-base">Press REGISTER on the reader after the front desk approves you.</p>
    </section>
  )
}

/** Public registration form, opened from an invitation link or QR code. No account is created here: staff review it first. */
export default function RegisterPage() {
  const { token = '' } = useParams()

  // The form opens and validates the invitation.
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

  const submit = useMutation({
    mutationFn: async (v: Values) => {
      const r = await callFunction<Reply<unknown>>('registration-submit', {
        body: {
          token, full_name: v.full_name, email: v.email, phone: normalizeIndianPhone(v.phone),
          form_data: v.date_of_birth ? { date_of_birth: v.date_of_birth } : {},
        },
      })
      if (!r.data.success) throw new Error(r.data.error ?? 'failed')
    },
  })

  const { register, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    values: setup.data
      ? { full_name: setup.data.invite.intended_name, email: setup.data.invite.intended_email ?? '', phone: setup.data.invite.intended_phone?.replace(/^\+91/, '') ?? '', date_of_birth: '' }
      : undefined,
  })

  if (setup.isPending) return <FullScreenSpinner />
  if (setup.isError) {
    return (
      <FullScreenMessage title="Link not valid">
        <p className="text-muted-foreground">This link has expired or was already used. Ask the front desk for a new one.</p>
      </FullScreenMessage>
    )
  }
  if (setup.data.invite.registration_type !== 'MEMBER') {
    return <FullScreenMessage title="Not available here"><p className="text-muted-foreground">Trainer sign-up is handled by the gym owner.</p></FullScreenMessage>
  }

  if (submit.isSuccess) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-8">
        <h1 className="text-4xl font-black">Submitted</h1>
        <p className="text-muted-foreground">The gym will review your details. You will get an email to set your password once you are approved.</p>
        <FingerprintTile />
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 py-8">
      <h1 className="text-4xl font-black">Join the gym</h1>
      <FingerprintTile />
      <form onSubmit={handleSubmit((v) => submit.mutate(v))} className="flex flex-col gap-4" noValidate>
        <Field label="Full name" autoComplete="name" error={formState.errors.full_name?.message} {...register('full_name')} />
        <Field label="Email" type="email" inputMode="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
        <Field label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="10 digits" error={formState.errors.phone?.message} {...register('phone')} />
        <Field label="Date of birth (optional)" type="date" error={formState.errors.date_of_birth?.message} {...register('date_of_birth')} />
        {submit.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't submit. Check your details and try again.</p>}
        <button type="submit" disabled={submit.isPending} className={primaryBtn}>{submit.isPending ? 'Sending…' : 'Submit'}</button>
      </form>
    </main>
  )
}
