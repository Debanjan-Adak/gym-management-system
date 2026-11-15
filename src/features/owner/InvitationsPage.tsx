import { zodResolver } from '@hookform/resolvers/zod'
import { Copy } from '@phosphor-icons/react'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field, primaryBtn, SelectField } from '@/components/shared/Field'
import { QueryList } from '@/components/shared/QueryState'
import { appUrl } from '@/lib/app-url'
import { formatDateTime } from '@/lib/format'
import { useCreateInvitation, useInvitations } from './api'

const schema = z
  .object({
    name: z.string().trim().min(2, 'Enter the member name').max(100),
    email: z.string().trim().refine((v) => v === '' || z.email().safeParse(v).success, 'Enter a valid email'),
    phone: z.string().trim().max(20),
    minutes: z.string(),
  })
  .refine((v) => v.email !== '' || v.phone !== '', { path: ['email'], message: 'Enter an email or a phone number' })
type Values = z.infer<typeof schema>

const EXPIRY = [
  { v: '60', l: '1 hour' },
  { v: '1440', l: '1 day' },
  { v: '10080', l: '7 days' },
]
const STATUS: Record<string, string> = { ACTIVE: 'Waiting', REDEEMED: 'Used', REVOKED: 'Cancelled' }

export default function InvitationsPage() {
  const create = useCreateInvitation()
  const list = useInvitations()
  const [link, setLink] = useState<{ url: string; name: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const { register, handleSubmit, reset, formState } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { minutes: '1440' } })

  const onSubmit = (v: Values) =>
    create.mutate(
      { name: v.name, email: v.email, phone: v.phone, minutes: Number(v.minutes) },
      {
        onSuccess: (token) => {
          setLink({ url: `${appUrl}/register/${token}`, name: v.name })
          setCopied(false)
          reset({ name: '', email: '', phone: '', minutes: v.minutes })
        },
      },
    )

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Invitations</h1>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 lg:max-w-xl" noValidate>
        <Field label="Member name" error={formState.errors.name?.message} {...register('name')} />
        <Field label="Email" type="email" inputMode="email" error={formState.errors.email?.message} {...register('email')} />
        <Field label="Phone (optional)" type="tel" inputMode="tel" {...register('phone')} />
        <SelectField label="Link works for" {...register('minutes')}>
          {EXPIRY.map((e) => (
            <option key={e.v} value={e.v}>{e.l}</option>
          ))}
        </SelectField>
        {create.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't create the invitation. Try again.</p>}
        <button type="submit" disabled={create.isPending} className={primaryBtn}>{create.isPending ? 'Creating…' : 'Create invitation'}</button>
      </form>

      {link && (
        <section role="status" className="mt-6 rounded-[var(--radius-lg)] bg-tile-paper p-5 text-tile-paper-fg">
          <p className="font-semibold">Invitation for {link.name}</p>
          <p className="mt-1 text-sm">Shown once. Share the link or let them scan the code.</p>
          <div className="mt-3 flex justify-center rounded-md bg-white p-3">
            <QRCodeSVG value={link.url} size={176} />
          </div>
          <p className="mt-3 break-all rounded-md bg-black/10 p-2 font-mono text-xs">{link.url}</p>
          <button
            type="button"
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-black px-5 text-sm font-semibold text-white"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link.url)
                setCopied(true)
              } catch {
                setCopied(false)
              }
            }}
          >
            <Copy size={18} aria-hidden="true" />
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </section>
      )}

      <h2 className="mb-3 mt-8 text-xl font-bold">Recent invitations</h2>
      <QueryList query={list} emptyTitle="No invitations yet">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)] pc-list">
            {rows.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 rounded-[var(--radius-lg)] border bg-card p-4">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{i.intended_name}</p>
                  <p className="text-xs text-muted-foreground">Expires {formatDateTime(i.expires_at)}</p>
                </div>
                <span className="shrink-0 rounded-full bg-secondary px-3 py-1 font-dot text-sm">{STATUS[i.status] ?? i.status}</span>
              </li>
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}
