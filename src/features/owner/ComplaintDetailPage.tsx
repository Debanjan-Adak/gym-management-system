import { zodResolver } from '@hookform/resolvers/zod'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useForm } from 'react-hook-form'
import { useParams } from 'react-router'
import { z } from 'zod'
import { primaryBtn } from '@/components/shared/Field'
import { RowTag } from '@/components/shared/ListCard'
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

  return (
    // PC: the complaint and its messages on the left, the owner's controls in a panel that stays in view on the right.
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8">
      <div className="min-w-0 lg:col-start-1 lg:row-start-1">
      <h1 className="break-words text-4xl font-black">{c.title}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <RowTag>{STATUS_LABEL[c.status]}</RowTag>
        {VISIBILITY[c.visibility] && <RowTag tone={VISIBILITY[c.visibility].tone}>{VISIBILITY[c.visibility].label}</RowTag>}
        <span className="text-sm text-muted-foreground">
          {CATEGORY_LABEL[c.category]} · {from?.full_name ?? from?.email ?? 'Member'} · {shortDate(c.created_at)}
        </span>
      </div>
      <p className="mt-4 max-w-[65ch] whitespace-pre-wrap">{c.description}</p>
      </div>

      {/* Phones: between the complaint and the messages. PC: the right column, spanning both rows. */}
      <aside className="lg:sticky lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <ManageComplaint key={`${c.status}-${c.visibility}`} id={c.id} status={c.status} visibility={c.visibility} />
      </aside>

      <div className="min-w-0 lg:col-start-1 lg:row-start-2">

      <h2 className="mb-3 mt-8 text-lg font-extrabold">Messages</h2>
      {comments.isPending ? (
        <SkeletonCard className="h-16 rounded-[var(--radius-lg)]" />
      ) : comments.isError ? (
        <p role="alert" className="text-sm">Couldn't load messages</p>
      ) : comments.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No messages yet.</p>
      ) : (
        <ul className="flex flex-col gap-[var(--tile-gap)]">
          {comments.data.map((m) => (
            <li key={m.id} className={`rounded-[var(--radius-lg)] p-4 ${m.created_by === userId ? 'bg-secondary' : 'border bg-card'}`}>
              <p className="text-xs text-muted-foreground">{nameOf(m.created_by)} · {shortDate(m.created_at)}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{m.comment}</p>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleSubmit((v) => add.mutate(v.comment, { onSuccess: () => reset() }))} className="mt-4 flex flex-col gap-3" noValidate>
        <label htmlFor="reply" className="text-sm text-muted-foreground">Reply</label>
        <textarea
          id="reply"
          rows={3}
          maxLength={1000}
          aria-invalid={!!formState.errors.comment}
          className="rounded-full border border-[var(--border-strong)] bg-background px-5 py-3 text-base"
          {...register('comment')}
        />
        {formState.errors.comment && <p role="alert" className="text-sm text-[var(--danger)]">{formState.errors.comment.message}</p>}
        {add.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't send. Try again.</p>}
        <button type="submit" disabled={add.isPending} className={`${primaryBtn} lg:self-start`}>{add.isPending ? <><Spinner />Sending…</> : 'Send reply'}</button>
      </form>
      </div>
    </div>
  )
}
