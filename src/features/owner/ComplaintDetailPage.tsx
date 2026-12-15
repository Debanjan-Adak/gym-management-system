import { zodResolver } from '@hookform/resolvers/zod'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useForm } from 'react-hook-form'
import { useParams } from 'react-router'
import { z } from 'zod'
import { Avatar, RowTag } from '@/components/shared/ListCard'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { PaperPlaneRight } from '@phosphor-icons/react'
import { shortDate } from '@/lib/short'
import { useUserId } from '../member/api'
import { CATEGORY_LABEL, STATUS_LABEL, useAddComment, useComplaint, useComplaintComments } from '../member/complaints/api'
import { useDirectory } from './api'
import { ManageComplaint } from './ManageComplaint'
import { Spinner } from '@/components/ui/spinner'

const schema = z.object({ comment: z.string().trim().min(1, 'Write a message').max(1000, 'Keep it under 1000 characters') })
type Values = z.infer<typeof schema>

// Who can see it, as a tag next to the status (no explanation line).
const VISIBILITY: Record<string, { label: string; tone: 'neutral' | 'good' | 'warn' }> = {
  PRIVATE: { label: 'Private', tone: 'neutral' },
  COMMUNITY_PENDING: { label: 'Share requested', tone: 'warn' },
  COMMUNITY: { label: 'Shared with members', tone: 'good' },
}

export default function OwnerComplaintDetailPage() {
  const { id = '' } = useParams()
  const userId = useUserId()
  const complaint = useComplaint(id)
  const comments = useComplaintComments(id)
  const directory = useDirectory()
  const add = useAddComment(id)
  const { register, handleSubmit, reset, formState } = useForm<Values>({ resolver: zodResolver(schema) })


  if (complaint.isPending) return <SkeletonCard className="h-40 rounded-[var(--radius-lg)]" />
  if (complaint.isError) return <p role="alert">Couldn't load this complaint</p>
  if (!complaint.data) return <p>This complaint isn't available.</p>

  const c = complaint.data
  const from = directory.data?.get(c.created_by)
  const nameOf = (uid: string) => (uid === userId ? 'You' : (directory.data?.get(uid)?.full_name ?? directory.data?.get(uid)?.email ?? 'Someone'))

  const person = from
  return (
    // Bento, so nothing hides below the fold: the complaint and the conversation on the left, who raised it and the
    // owner's controls stacked on the right (they stay in view).
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start [&>*]:min-w-0">
      <div className="flex flex-col gap-4">
        <section className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <RowTag tone={c.status === 'RESOLVED' ? 'good' : c.status === 'REJECTED' ? 'bad' : c.status === 'SUBMITTED' ? 'warn' : 'info'}>{STATUS_LABEL[c.status]}</RowTag>
            {VISIBILITY[c.visibility] && <RowTag tone={VISIBILITY[c.visibility].tone}>{VISIBILITY[c.visibility].label}</RowTag>}
            <RowTag>{CATEGORY_LABEL[c.category]}</RowTag>
            <span className="text-sm font-medium text-[var(--text-muted)]">{shortDate(c.created_at)}</span>
          </div>
          <h1 className="mt-3 break-words text-2xl font-black leading-tight lg:text-3xl">{c.title}</h1>
          <p className="mt-3 max-w-[65ch] whitespace-pre-wrap text-[var(--text)]">{c.description}</p>
        </section>

        <section aria-labelledby="msgs" className="flex flex-col rounded-[var(--radius-lg)] border bg-card">
          <h2 id="msgs" className="px-4 pt-4 text-lg font-extrabold lg:px-5">Messages{comments.data ? ` (${comments.data.length})` : ''}</h2>
          {comments.isPending ? (
            <SkeletonCard className="m-4 h-16 rounded-[var(--radius-lg)]" />
          ) : comments.isError ? (
            <p role="alert" className="p-4 text-sm">Couldn't load messages</p>
          ) : comments.data.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground lg:px-5">No messages yet</p>
          ) : (
            <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto px-4 py-3 lg:px-5">
              {comments.data.map((m) => {
                const mine = m.created_by === userId
                return (
                  <li key={m.id} className={`max-w-[85%] rounded-[var(--radius-lg)] px-4 py-2.5 ${mine ? 'self-end bg-[var(--success)] text-black' : 'self-start bg-secondary'}`}>
                    <p className={`text-xs font-bold ${mine ? 'text-black/70' : 'text-[var(--text-muted)]'}`}>{nameOf(m.created_by)} · {shortDate(m.created_at)}</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-[0.9375rem] font-medium">{m.comment}</p>
                  </li>
                )
              })}
            </ul>
          )}
          <form onSubmit={handleSubmit((v) => add.mutate(v.comment, { onSuccess: () => reset() }))} className="border-t p-3 lg:p-4" noValidate>
            <div className="flex items-end gap-2">
              <label htmlFor="reply" className="sr-only">Reply</label>
              <textarea
                id="reply"
                rows={1}
                maxLength={1000}
                placeholder="Write a reply"
                aria-invalid={!!formState.errors.comment}
                className="min-h-12 min-w-0 flex-1 resize-none rounded-[1.5rem] border border-[var(--border-strong)] bg-background px-5 py-3 text-base"
                {...register('comment')}
              />
              <button type="submit" disabled={add.isPending} aria-label="Send reply" className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground disabled:opacity-50">
                {add.isPending ? <Spinner /> : <PaperPlaneRight size={22} weight="fill" aria-hidden="true" />}
              </button>
            </div>
            {formState.errors.comment && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{formState.errors.comment.message}</p>}
            {add.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn't send. Try again.</p>}
          </form>
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
        <section aria-label="Raised by" className="rounded-[var(--radius-lg)] border bg-card p-4">
          <p className="mb-2 text-sm font-bold text-[var(--text-muted)]">Raised by</p>
          <div className="flex items-center gap-3">
            <Avatar name={person?.full_name ?? person?.email} />
            <p className="min-w-0 flex-1 truncate font-bold">{person?.full_name ?? person?.email ?? 'Member'}</p>
            <ContactIcons phone={person?.phone ?? null} name={person?.full_name} />
          </div>
        </section>
        <ManageComplaint key={`${c.status}-${c.visibility}`} id={c.id} status={c.status} visibility={c.visibility} />
      </aside>
    </div>
  )
}
