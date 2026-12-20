import { zodResolver } from '@hookform/resolvers/zod'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useForm } from 'react-hook-form'
import { useParams } from 'react-router'
import { z } from 'zod'
import { primaryBtn } from '@/components/shared/Field'
import { useUserId } from '../api'
import { formatDate } from '@/lib/format'
import { CATEGORY_LABEL, STATUS_LABEL, useAddComment, useComplaint, useComplaintComments } from './api'
import { MemberActionTaken } from '@/features/owner/ComplaintAction'
import { Spinner } from '@/components/ui/spinner'
import { RowTag } from '@/components/shared/ListCard'

const schema = z.object({ comment: z.string().trim().min(1, 'Write a message').max(1000, 'Keep it under 1000 characters') })
type Values = z.infer<typeof schema>

export default function ComplaintDetailPage() {
  const { id = '' } = useParams()
  const userId = useUserId()
  const complaint = useComplaint(id)
  const comments = useComplaintComments(id)
  const add = useAddComment(id)
  const { register, handleSubmit, reset, formState } = useForm<Values>({ resolver: zodResolver(schema) })


  if (complaint.isPending) return <SkeletonCard className="h-40 rounded-[var(--radius-lg)]" />
  if (complaint.isError) return <p role="alert">Couldn't load this complaint</p>
  if (!complaint.data) return <p>This complaint isn't available.</p>

  const c = complaint.data
  const mine = c.created_by === userId
  const visibilityNote =
    c.visibility === 'PRIVATE' ? 'Private: only you and the gym team can see this.'
    : c.visibility === 'COMMUNITY_PENDING' ? 'Waiting for the owner to review before it is shared.'
    : 'Shared with members.'

  const onSubmit = (v: Values) => add.mutate(v.comment, { onSuccess: () => reset() })

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h1 className="min-w-0 break-words text-4xl font-black">{c.title}</h1>
        <span className="mt-2 shrink-0"><RowTag tone={c.status === 'RESOLVED' ? 'good' : c.status === 'REJECTED' ? 'warn' : 'neutral'}>{STATUS_LABEL[c.status]}</RowTag></span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {CATEGORY_LABEL[c.category]} · {formatDate(c.created_at)}
        {c.resolved_at && ` · Resolved ${formatDate(c.resolved_at)}`}
      </p>
      <p className="mt-4 whitespace-pre-wrap">{c.description}</p>
      <p className="mt-3 text-sm text-muted-foreground">{visibilityNote}</p>
      <MemberActionTaken id={c.id} mine={mine} />

      <h2 className="mb-3 mt-8 text-lg font-extrabold">Messages</h2>
      {comments.isPending ? (
        <SkeletonCard className="h-16 rounded-[var(--radius-lg)]" />
      ) : comments.isError ? (
        <p role="alert" className="text-sm">Couldn't load messages</p>
      ) : comments.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No messages yet.</p>
      ) : (
        <ul className="flex flex-col gap-[var(--tile-gap)]">
          {comments.data.map((m) => {
            const own = m.created_by === userId
            // Names are not readable under RLS; on your own complaint, anyone else is the gym team.
            const who = own ? 'You' : mine && c.visibility !== 'COMMUNITY' ? 'Gym team' : 'Member or gym team'
            return (
              <li key={m.id} className={`rounded-[var(--radius-lg)] p-4 ${own ? 'bg-secondary' : 'border bg-card'}`}>
                <p className="text-xs text-muted-foreground">{who} · {formatDate(m.created_at)}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{m.comment}</p>
              </li>
            )
          })}
        </ul>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 flex flex-col gap-3" noValidate>
        <label htmlFor="comment" className="text-sm text-muted-foreground">Add a message</label>
        <textarea
          id="comment"
          rows={3}
          maxLength={1000}
          aria-invalid={!!formState.errors.comment}
          className="rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-background px-4 py-3 text-base"
          {...register('comment')}
        />
        {formState.errors.comment && <p role="alert" className="text-sm text-[var(--danger)]">{formState.errors.comment.message}</p>}
        {add.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't send. Try again.</p>}
        <button type="submit" disabled={add.isPending} className={primaryBtn}>{add.isPending ? <><Spinner />Sending…</> : 'Send message'}</button>
      </form>
    </>
  )
}
