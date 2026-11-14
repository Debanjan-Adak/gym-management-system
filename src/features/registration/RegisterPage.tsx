import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { useParams } from 'react-router'
import { z } from 'zod'
import { Field, primaryBtn } from '@/components/shared/Field'
import { FullScreenMessage } from '@/components/shared/FullScreenMessage'
import { FullScreenSpinner } from '@/components/shared/Spinner'
import { callFunction } from '@/lib/supabase/functions'

type Reply<T> = { success: boolean; error?: string; data?: T }
type Invite = { registration_type: 'MEMBER' | 'TRAINER'; intended_name: string; intended_email: string | null; intended_phone: string | null }

const schema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name').max(100),
  email: z.email('Enter a valid email'),
  phone: z.string().trim().max(20).refine((v) => v === '' || /^[+0-9 ()-]{7,20}$/.test(v), 'Enter a valid phone number'),
})
type Values = z.infer<typeof schema>

function FingerprintTile({ id }: { id: number }) {
  return (
    <section className="rounded-[var(--radius-lg)] bg-tile-paper p-5 text-tile-paper-fg" aria-label={`Your fingerprint ID is ${id}`}>
      <p className="text-sm opacity-70">Your fingerprint ID</p>
      <p className="font-heading text-7xl font-black leading-none">{id}</p>
      <p className="mt-2 text-sm">Tell the front desk this number when they scan your finger</p>
    </section>
  )
}

/** Public registration form, opened from an invitation link or QR code. No account is created here: staff review it first. */
export default function RegisterPage() {
  const { token = '' } = useParams()

  // The form opens, validates the invitation, then asks for this person's fingerprint ID. Asking again returns the same number.
  const setup = useQuery({
    queryKey: ['register', token],
    retry: false,
    staleTime: Infinity,
    queryFn: async () => {
      const valid = await callFunction<Reply<Invite>>('registration-invitation-validate', { method: 'GET', query: { token } })
      if (!valid.data.success || !valid.data.data) throw new Error('invalid')
      const invite = valid.data.data
      if (invite.registration_type !== 'MEMBER') return { invite, fingerprintId: null }
      const fp = await callFunction<Reply<{ fingerprint_id: number }>>('registration-fingerprint', { body: { token } })
      if (!fp.data.success || !fp.data.data) throw new Error('invalid')
      return { invite, fingerprintId: fp.data.data.fingerprint_id }
    },
  })

  const submit = useMutation({
    mutationFn: async (v: Values) => {
      const r = await callFunction<Reply<unknown>>('registration-submit', {
        body: { token, full_name: v.full_name, email: v.email, phone: v.phone, form_data: {} },
      })
      if (!r.data.success) throw new Error(r.data.error ?? 'failed')
    },
  })

  const { register, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    values: setup.data
      ? { full_name: setup.data.invite.intended_name, email: setup.data.invite.intended_email ?? '', phone: setup.data.invite.intended_phone ?? '' }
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
  const { fingerprintId } = setup.data
  if (fingerprintId === null) {
    return <FullScreenMessage title="Not available here"><p className="text-muted-foreground">Trainer sign-up is handled by the gym owner.</p></FullScreenMessage>
  }

  if (submit.isSuccess) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-8">
        <h1 className="text-4xl font-black">Submitted</h1>
        <p className="text-muted-foreground">The gym will review your details. You will get an email to set your password once you are approved.</p>
        <FingerprintTile id={fingerprintId} />
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 py-8">
      <h1 className="text-4xl font-black">Join the gym</h1>
      <FingerprintTile id={fingerprintId} />
      <form onSubmit={handleSubmit((v) => submit.mutate(v))} className="flex flex-col gap-4" noValidate>
        <Field label="Full name" autoComplete="name" error={formState.errors.full_name?.message} {...register('full_name')} />
        <Field label="Email" type="email" inputMode="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
        <Field label="Phone (optional)" type="tel" inputMode="tel" autoComplete="tel" error={formState.errors.phone?.message} {...register('phone')} />
        {submit.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't submit. Check your details and try again.</p>}
        <button type="submit" disabled={submit.isPending} className={primaryBtn}>{submit.isPending ? 'Sending…' : 'Submit'}</button>
      </form>
    </main>
  )
}
