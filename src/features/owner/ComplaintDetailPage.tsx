import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router'
import { z } from 'zod'
import { primaryBtn } from '@/components/shared/Field'
import { formatDate } from '@/lib/format'
import { useUserId } from '../member/api'
import { CATEGORY_LABEL, STATUS_LABEL, useAddComment, useComplaint, useComplaintComments } from '../member/complaints/api'
import { useDirectory } from './api'

const schema = z.object({ comment: z.string().trim().min(1, 'Write a message').max(1000, 'Keep it under 1000 characters') })
type Values = z.infer<typeof schema>

const VISIBILITY: Record<string, string> = {
  PRIVATE: 'Private: only the member and the gym team can see this.',
  COMMUNITY_PENDING: 'The member asked for this to be shared with other members. It is waiting for your review.',
  COMMUNITY: 'Shared with members.',
}

export default function OwnerComplaintDetailPage() {
  const { id = '' } = useParams()
  const userId = useUserId()
  const complaint = useComplaint(id)
  const comments = useComplaintComments(id)
  const directory = useDirectory()
  const add = useAddComment(id)
  const { register, handleSubmit, reset, formState } = useForm<Values>({ resolver: zodResolver(schema) })

  const back = <Link to="/owner/complaints" className="inline-flex min-h-12 min-w-12 items-center text-sm underline">Back</Link>

  if (complaint.isPending) return <>{back}<div className="h-40 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" /></>
  if (complaint.isError) return <>{back}<p role="alert">Couldn't load this complaint.</p></>
  if (!complaint.data) return <>{back}<p>This complaint isn't available.</p></>

  const c = complaint.data
  const from = directory.data?.get(c.created_by)
  const nameOf = (uid: string) => (uid === userId ? 'You' : (directory.data?.get(uid)?.full_name ?? directory.data?.get(uid)?.email ?? 'Someone'))

  return (
    <>
      {back}
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-3xl font-black">{c.title}</h1>
        <span className="mt-2 shrink-0 rounded-full bg-secondary px-3 py-1 text-xs">{STATUS_LABEL[c.status]}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {CATEGORY_LABEL[c.category]} · {from?.full_name ?? from?.email ?? 'Member'} · {formatDate(c.created_at)}
      </p>
      <p className="mt-4 whitespace-pre-wrap">{c.description}</p>
      <p className="mt-3 text-sm text-muted-foreground">{VISIBILITY[c.visibility]}</p>
      <p className="mt-2 rounded-[var(--radius-lg)] border border-dashed p-3 text-xs text-muted-foreground">
        Changing the status or sharing a complaint with members is not available yet. It needs a database change that has not been made.
      </p>

      <h2 className="mb-3 mt-8 text-xl font-extrabold">Messages</h2>
      {comments.isPending ? (
        <div className="h-16 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" />
      ) : comments.isError ? (
        <p role="alert" className="text-sm">Couldn't load messages.</p>
      ) : comments.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No messages yet.</p>
      ) : (
        <ul className="flex flex-col gap-[var(--tile-gap)]">
          {comments.data.map((m) => (
            <li key={m.id} className={`rounded-[var(--radius-lg)] p-4 ${m.created_by === userId ? 'bg-secondary' : 'border bg-card'}`}>
              <p className="text-xs text-muted-foreground">{nameOf(m.created_by)} · {formatDate(m.created_at)}</p>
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
          className="rounded-md border border-[var(--border-strong)] bg-background px-3 py-3 text-base"
          {...register('comment')}
        />
        {formState.errors.comment && <p role="alert" className="text-sm text-[var(--danger)]">{formState.errors.comment.message}</p>}
        {add.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't send. Please try again.</p>}
        <button type="submit" disabled={add.isPending} className={primaryBtn}>{add.isPending ? 'Sending…' : 'Send reply'}</button>
      </form>
    </>
  )
}
