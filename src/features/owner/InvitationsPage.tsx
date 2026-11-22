import { zodResolver } from '@hookform/resolvers/zod'
import { Copy } from '@phosphor-icons/react'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field, primaryBtn, SelectField } from '@/components/shared/Field'
import { CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { AddAction, EmptyAdd } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { QueryList } from '@/components/shared/QueryState'
import { appUrl } from '@/lib/app-url'
import { shortDate, shortTime } from '@/lib/short'
import { useCreateInvitation, useInvitations } from './api'

const schema = z
  .object({
    name: z.string().trim().min(2, 'Enter the name').max(100),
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
  const [params] = useSearchParams()
  const [type, setType] = useState<'MEMBER' | 'TRAINER'>(params.get('type') === 'trainer' ? 'TRAINER' : 'MEMBER')
  const [adding, setAdding] = useState(params.get('add') === '1')
  const { register, handleSubmit, reset, formState } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { minutes: '1440' } })

  const onSubmit = (v: Values) =>
    create.mutate(
      { name: v.name, email: v.email, phone: v.phone, minutes: Number(v.minutes), type },
      {
        onSuccess: (token) => {
          setLink({ url: `${appUrl}/register/${token}`, name: v.name })
          setCopied(false)
          setAdding(false)
          reset({ name: '', email: '', phone: '', minutes: v.minutes })
        },
      },
    )

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Invitations</h1>

      {adding && (
      <OpensHere>
      <form onSubmit={handleSubmit(onSubmit)} className="mb-4 flex flex-col gap-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:max-w-xl" noValidate>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-muted-foreground">Joining as</span>
          <FilterTabs label="Joining as" value={type} onChange={setType} tabs={[{ id: 'MEMBER', label: 'Member' }, { id: 'TRAINER', label: 'Trainer' }]} />
          {type === 'TRAINER' && <p className="text-xs text-muted-foreground">Only the owner can approve a trainer. Their fingerprint is added like a member's.</p>}
        </div>
        <Field label={type === 'TRAINER' ? 'Trainer name' : 'Member name'} error={formState.errors.name?.message} {...register('name')} />
        <Field label="Email" type="email" inputMode="email" error={formState.errors.email?.message} {...register('email')} />
        <Field label="Phone (optional)" type="tel" inputMode="tel" {...register('phone')} />
        <SelectField label="Link works for" {...register('minutes')}>
          {EXPIRY.map((e) => (
            <option key={e.v} value={e.v}>{e.l}</option>
          ))}
        </SelectField>
        {create.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't create the invitation. Try again.</p>}
        <button type="submit" disabled={create.isPending} className={primaryBtn}>{create.isPending ? 'Creating…' : 'Create invitation'}</button>
        <button type="button" onClick={() => setAdding(false)} className="h-12 rounded-full border px-5 text-sm font-medium hover:bg-foreground/10">Cancel</button>
      </form>
      </OpensHere>
      )}

      {link && (
        <section role="status" className="mb-4 rounded-[var(--radius-lg)] bg-tile-paper p-5 text-tile-paper-fg">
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

      {list.data?.length === 0 && !adding ? (
        <EmptyAdd label="New invitation" hint="No invitations yet." onClick={() => setAdding(true)} />
      ) : (
        <QueryList query={list} emptyTitle="No invitations yet">
          {(rows) => (
            <ListCard title="Recent" actions={!adding && <AddAction label="New invitation" onClick={() => setAdding(true)} />}>
              {rows.map((i) => (
                <CompactRow
                  key={i.id}
                  title={i.intended_name}
                  tag={<RowTag tone={i.status === 'REDEEMED' ? 'good' : i.status === 'REVOKED' ? 'warn' : 'neutral'}>{STATUS[i.status] ?? i.status}</RowTag>}
                  meta={`${i.registration_type === 'TRAINER' ? 'Trainer · ' : ''}${i.status === 'ACTIVE' ? 'Expires' : 'Expired'} ${shortDate(i.expires_at)}, ${shortTime(i.expires_at)}`}
                />
              ))}
            </ListCard>
          )}
        </QueryList>
      )}
    </>
  )
}
