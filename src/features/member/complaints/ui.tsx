import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle, ChatCircleText, PaperPlaneRight, XCircle } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ListRow, RowTag, type Tone } from '@/components/shared/ListCard'
import { btn } from '@/components/shared/styles'
import { shortAgo, shortDate } from '@/lib/short'
import { useUnsent } from '@/lib/optimistic'
import { commentKey, STATUS_LABEL, useAddComment, useComplaintComments, type Status } from './api'

// Shared by the member and owner complaint screens, so a complaint looks the same to both.

/** Still being worked on; everything else is closed (resolved or not accepted). */
export const OPEN = new Set<Status>(['SUBMITTED', 'UNDER_REVIEW', 'IN_PROGRESS'])
export const isOpen = (s: Status) => OPEN.has(s)

/** Open complaints first; the list order (newest first) is kept inside each group. */
export const openFirst = <T extends { status: Status }>(rows: T[]) =>
  [...rows].sort((a, b) => Number(isOpen(b.status)) - Number(isOpen(a.status)))

const TONE: Record<Status, Tone> = { SUBMITTED: 'warn', UNDER_REVIEW: 'info', IN_PROGRESS: 'info', RESOLVED: 'good', REJECTED: 'bad' }
export function StatusTag({ status }: { status: Status }) {
  return <RowTag tone={TONE[status]}>{STATUS_LABEL[status]}</RowTag>
}

/** The filled icon at the start of a row: reads as open, resolved or not accepted before the tag is read. */
export function StatusCircle({ status }: { status: Status }) {
  const Icon = status === 'RESOLVED' ? CheckCircle : status === 'REJECTED' ? XCircle : ChatCircleText
  return (
    <Icon size={28} weight="fill" aria-hidden="true" className={`shrink-0 ${isOpen(status) ? 'text-foreground' : 'text-muted-foreground'}`} />
  )
}

const HERO_FILL = (s: Status) => (isOpen(s) ? 'bg-[var(--ref-lilac)]' : s === 'RESOLVED' ? 'bg-[var(--ref-blue)]' : 'bg-[var(--ref-brown)]')
const SHARE: Record<string, string> = { COMMUNITY_PENDING: 'Share requested', COMMUNITY: 'Shared with members' }

/** The subject of a complaint as one pastel tile: status first, then the title and what was said. `children` is the tile's foot. */
export function ComplaintHero({ status, visibility, title, description, createdAt, resolvedAt, children }: {
  status: Status; visibility: string; title: string; description: string; createdAt: string; resolvedAt?: string | null; children?: ReactNode
}) {
  return (
    <section className={`tile-hero flex flex-col gap-3 rounded-[var(--radius-lg)] p-4 text-[var(--occ-fg)] lg:p-6 ${HERO_FILL(status)}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusTag status={status} />
          {SHARE[visibility] && <RowTag>{SHARE[visibility]}</RowTag>}
        </div>
        <p className="text-sm font-semibold">{status === 'RESOLVED' && resolvedAt ? `Resolved ${shortDate(resolvedAt)}` : shortDate(createdAt)}</p>
      </div>
      <h1 className="break-words text-2xl font-black leading-tight lg:text-3xl">{title}</h1>
      <p className="max-w-[65ch] whitespace-pre-wrap text-base font-medium">{description}</p>
      {children}
    </section>
  )
}

const schema = z.object({ comment: z.string().trim().min(1, 'Write a message').max(1000, 'Keep it under 1000 characters') })
type Values = z.infer<typeof schema>

/** The conversation on a complaint, then one box to add to it. `nameOf` says who wrote each message. */
export function ComplaintThread({ id, nameOf }: { id: string; nameOf: (userId: string) => string }) {
  const comments = useComplaintComments(id)
  const add = useAddComment(id)
  const unsent = useUnsent<string>(commentKey(id))
  const { register, handleSubmit, reset, formState } = useForm<Values>({ resolver: zodResolver(schema) })
  return (
    <section aria-labelledby="msgs" className="rounded-[var(--radius-lg)] bg-[var(--surface)] p-3">
      <h2 id="msgs" className="px-1 pb-3 pt-1 text-lg font-extrabold leading-none">Messages</h2>
      {comments.isPending ? (
        <div className="skeleton h-16 rounded-[1.25rem]" role="status" aria-busy="true" aria-label="Loading messages" />
      ) : comments.isLoadingError ? (
        <p role="alert" className="py-4 text-center text-sm">Couldn't load messages</p>
      ) : comments.data.length === 0 && unsent.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No messages yet</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {comments.data.map((m) => (
            <ListRow key={m.id}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="min-w-0 truncate font-bold">{nameOf(m.created_by)}</p>
                <p className="shrink-0 text-sm font-medium text-[var(--text-muted)]">{shortAgo(m.created_at)}</p>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-base">{m.comment}</p>
            </ListRow>
          ))}
          {unsent.map((u) => (
            <ListRow key={u.id}>
              <p className="whitespace-pre-wrap text-base">{u.vars}</p>
              {u.failed
                ? <button type="button" onClick={u.again} className="min-h-11 text-base font-bold text-[var(--danger)] underline">Not sent, try again</button>
                : <p role="status" className="text-base text-[var(--text-muted)]">Sending</p>}
            </ListRow>
          ))}
        </ul>
      )}
      <form onSubmit={handleSubmit((v) => { add.mutate(v.comment); reset() })} className="mt-3" noValidate>
        <div className="flex items-end gap-2">
          <label htmlFor="reply" className="sr-only">Message</label>
          <textarea
            id="reply"
            rows={1}
            maxLength={1000}
            placeholder="Write a message"
            aria-invalid={!!formState.errors.comment}
            className="min-h-12 min-w-0 flex-1 resize-none rounded-[1.5rem] border border-[var(--border-strong)] bg-background px-4 py-3 text-base"
            {...register('comment')}
          />
          <button type="submit" aria-label="Send message" className={btn('primary', 'icon', 'shrink-0 size-12')}>
            <PaperPlaneRight size={22} weight="fill" aria-hidden="true" />
          </button>
        </div>
        {formState.errors.comment && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{formState.errors.comment.message}</p>}
      </form>
    </section>
  )
}
