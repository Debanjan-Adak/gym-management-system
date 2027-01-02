import { PageHead } from '@/components/kit/PageHead'
import { Photo } from '@/components/shared/Photo'
import { Heart, PaperPlaneRight, Trash, UsersThree } from '@phosphor-icons/react'
import { useState, type ReactNode } from 'react'
import { useWide } from '@/lib/useWide'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Sheet } from '@/components/shared/Sheet'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'

import { QueryList } from '@/components/shared/QueryState'
import { formatAgo } from '@/lib/format'
import { useAuth } from '@/features/auth/AuthProvider'
import { shortDate as shortDay, shortTime } from '@/lib/short'
import {
  AUDIENCE_LABEL, TYPE_LABEL, useAddComment, useDeleteComment, useDeletePost, useFeed, useModeratePost, usePendingPosts, usePostComments, useToggleVote,
  type FeedPost, type PostComment, type PostType,
} from './community-api'
import { KINDS } from './kinds'
import { PostComposer } from './PostComposer'
import { buttonRow } from '@/components/shared/Field'
import { btn } from '@/components/shared/styles'


/** The title and the way in to a new post: the bar to write a notice, or one tap on the kind of post. The composer opens in a window. */
function NewPost({ tabs }: { tabs?: ReactNode }) {
  const { session } = useAuth()
  const [kind, setKind] = useState<PostType | null>(null)
  return (
    <>
      <PageHead title="Community" tabs={tabs} />
      <Sheet open={kind !== null} onClose={() => setKind(null)} title="New post" size="lg">
        {kind && <PostComposer kind={kind} onDone={() => setKind(null)} />}
      </Sheet>
      <section aria-label="New post" className="mb-6 flex flex-col gap-3 rounded-[var(--radius-lg)] kit-tone-ink kit-card p-3">
        <button type="button" onClick={() => setKind('ANNOUNCEMENT')} aria-haspopup="dialog" aria-label="New post" className="flex min-h-12 w-full items-center gap-3 rounded-full text-left">
          <Avatar name={session?.user.email} />
          <span className="flex min-h-12 min-w-0 flex-1 items-center truncate rounded-full bg-background px-4 text-base text-muted-foreground">What’s on your mind?</span>
        </button>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {KINDS.map((k) => (
            <button key={k.type} type="button" onClick={() => setKind(k.type)} aria-haspopup="dialog" className={`kit-tone-${k.tone} kit-card ui-btn flex min-h-12 items-center gap-2 rounded-full px-4 text-left text-base font-bold`}>
              <k.Icon size={24} weight="fill" aria-hidden="true" className="shrink-0" />{TYPE_LABEL[k.type]}
            </button>
          ))}
        </div>
      </section>
    </>
  )
}

/** The conversation beside a post: every comment, newest at the bottom, and one box to add yours. Your own comment can be removed; the front desk can remove any. */
function Comments({ postId, comments, staff }: { postId: string; comments: PostComment[]; staff: boolean }) {
  const add = useAddComment()
  const remove = useDeleteComment()
  const [text, setText] = useState('')
  const [asking, setAsking] = useState<PostComment | null>(null)
  const send = () => {
    const body = text.trim()
    if (!body || add.isPending) return
    add.mutate({ postId, body }, { onSuccess: () => setText('') })
  }
  return (
    <section aria-label="Comments" className="flex min-h-0 flex-col border-t lg:border-l lg:border-t-0">
      <ConfirmSheet open={!!asking} title="Delete this comment?" body="It is deleted for good and cannot be brought back." confirmLabel="Delete comment" danger pending={remove.isPending} onConfirm={() => { if (asking) remove.mutate(asking.id); setAsking(null) }} onClose={() => setAsking(null)} />
      <h3 className="px-4 py-3 text-sm font-bold sm:px-4">{comments.length === 0 ? 'Comments' : `Comments · ${comments.length}`}</h3>
      <ul className="flex max-h-72 min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-3 sm:px-4 lg:max-h-none">
        {comments.length === 0 && <li className="text-sm text-muted-foreground">No comments yet. Say something.</li>}
        {comments.map((c) => (
          <li key={c.id} className="flex items-start gap-3">
            <Avatar name={c.author_label} />
            <div className="min-w-0 flex-1">
              <p className="text-sm"><span className="font-bold">{c.author_label}</span> <span className="whitespace-pre-wrap break-words text-[var(--text-muted)]">{c.body}</span></p>
              <p className="text-sm text-muted-foreground">{formatAgo(c.created_at)}</p>
            </div>
            {(c.mine || staff) && (
              <button type="button" aria-label="Delete this comment" disabled={remove.isPending} aria-haspopup="dialog" onClick={() => setAsking(c)} className={btn('quiet', 'icon', 'shrink-0')}>
                <Trash size={18} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => { e.preventDefault(); send() }} className="flex items-center gap-2 border-t p-3 sm:px-4">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          aria-label="Write a comment"
          placeholder="Add a comment"
          className="h-11 min-w-0 flex-1 rounded-full border bg-background px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button type="submit" aria-label="Post comment" disabled={!text.trim() || add.isPending} className={btn(text.trim() ? 'primary' : 'secondary', 'icon', 'shrink-0')}>
          <PaperPlaneRight size={18} weight="bold" aria-hidden="true" />
        </button>
      </form>
      {add.isError && <p role="alert" className="px-4 pb-3 text-sm text-[var(--danger)]">The comment did not post. Try again.</p>}
    </section>
  )
}

/** A post reads like a short blog entry: the photo whole (never cropped, its own blur fills the frame), then
 *  type and date, a headline, and the full text with Read more past six lines. */
function PostItem({ post, staff, owner, comments }: { post: FeedPost; staff: boolean; owner: boolean; comments: PostComment[] }) {
  const vote = useToggleVote()
  const moderate = useModeratePost()
  const remove = useDeletePost()
  const [more, setMore] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const team = post.author_label === 'Gym team'
  const when = post.published_at ?? ''
  const long = (post.body?.length ?? 0) > 320 || (post.body?.split('\n').length ?? 0) > 6
  const extra = [staff ? AUDIENCE_LABEL[post.audience] : null, post.expires_at ? `Disappears ${shortDay(post.expires_at)}, ${shortTime(post.expires_at)}` : null].filter(Boolean).join(' · ')
  return (
    <article data-mark={when ? shortDay(when) : undefined} className="grid overflow-hidden rounded-[var(--radius-lg)] kit-tone-ink kit-card lg:grid-cols-[minmax(0,1fr)_22rem]">
     <ConfirmSheet open={askDelete} title="Delete this post?" body="It is deleted for good and cannot be brought back." confirmLabel="Delete post" danger pending={remove.isPending} onConfirm={() => { remove.mutate(post.id); setAskDelete(false) }} onClose={() => setAskDelete(false)} />
     <div className="min-w-0">
      <div className="flex items-center gap-3 p-4 pb-2 sm:px-6">
        <Avatar name={post.author_label} />
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-2">
            <span className="truncate font-bold">{post.author_label}</span>
            {!team && <RowTag>{TYPE_LABEL[post.post_type]}</RowTag>}
          </p>
          <p className="text-sm text-muted-foreground">{when ? formatAgo(when) : ''}</p>
        </div>
        {staff && (
          <RowMenu label={`Actions for ${post.title}`}>
            {(close) => (
              <>
                <MenuItem disabled={moderate.isPending} onClick={() => { close(); moderate.mutate({ id: post.id, action: 'archive' }) }}>Take down</MenuItem>
                {owner && <MenuItem danger disabled={remove.isPending} onClick={() => { close(); setAskDelete(true) }}>Delete post</MenuItem>}
              </>
            )}
          </RowMenu>
        )}
      </div>
      <div className="px-4 pb-3 sm:px-6">
        <h2 className="text-balance break-words text-lg font-extrabold leading-snug">{post.title}</h2>
        {post.body && (
          <>
            <p className={`mt-1 whitespace-pre-wrap text-base leading-relaxed text-[var(--text-muted)] ${long && !more ? 'line-clamp-6' : ''}`}>{post.body}</p>
            {long && (
              <button type="button" aria-expanded={more} onClick={() => setMore((m) => !m)} className="-ml-3 mt-1 min-h-11 rounded-full px-3 text-sm font-semibold underline underline-offset-4 hover:bg-foreground/10">
                {more ? 'Show less' : 'Read more'}
              </button>
            )}
          </>
        )}
      </div>
      {post.imageUrl && (
        <div className="relative aspect-[16/10] overflow-hidden bg-secondary">
          <img src={post.imageUrl} alt="" aria-hidden="true" loading="lazy" decoding="async" className="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-2xl" />
          <Photo zoom src={post.imageUrl} alt="" loading="lazy" className="relative size-full object-contain" />
        </div>
      )}
      <div className="px-4 pb-3 sm:px-6">
        <button
          type="button"
          disabled={staff}
          aria-pressed={post.i_voted}
          aria-label={post.i_voted ? 'Unlike this post' : 'Like this post'}
          onClick={() => vote.mutate({ postId: post.id, voted: post.i_voted })}
          className={btn('quiet', 'sm', '-ml-3 disabled:hover:bg-transparent')}
        >
          <Heart key={String(post.i_voted)} size={22} weight={post.i_voted ? 'fill' : 'regular'} aria-hidden="true" className={post.i_voted ? 'heart-pop text-[var(--danger)]' : ''} />
          <span className="tabular-nums">{post.vote_count}</span>
        </button>
      </div>
      {extra && <p className="px-4 py-3 text-sm text-muted-foreground sm:px-6">{extra}</p>}
     </div>
      <Comments postId={post.id} comments={comments} staff={staff} />
    </article>
  )
}

function Feed({ staff, owner }: { staff: boolean; owner: boolean }) {
  const query = useFeed()
  const comments = usePostComments((query.data ?? []).map((p) => p.id))
  return (
    <QueryList query={query} emptyTitle="No posts yet" emptyHint={staff ? 'Pick a kind above to write the first one.' : undefined}>
      {(rows) => (
        <div className="flex flex-col gap-6">
          {rows.map((p) => <PostItem key={p.id} post={p} staff={staff} owner={owner} comments={comments.data?.get(p.id) ?? []} />)}
        </div>
      )}
    </QueryList>
  )
}

function PendingPosts() {
  const query = usePendingPosts(true)
  const moderate = useModeratePost()
  const [asking, setAsking] = useState<{ id: string; action: 'approve' | 'reject' } | null>(null)
  return (
    <>
    <ConfirmSheet open={!!asking} title={asking?.action === 'approve' ? 'Publish this post?' : 'Reject this post?'} body="The person who wrote it gets a notification." confirmLabel={asking?.action === 'approve' ? 'Approve' : 'Reject'} danger={asking?.action === 'reject'} pending={moderate.isPending} onConfirm={() => { if (asking) moderate.mutate(asking); setAsking(null) }} onClose={() => setAsking(null)} />
    <QueryList query={query} emptyTitle="Nothing waiting for review">
      {(rows) => (
        <ListCard>
          {rows.map((p) => (
            <CompactRow
              key={p.id}
              avatar={<Avatar><UsersThree size={22} /></Avatar>}
              title={p.title}
              tag={<RowTag>{TYPE_LABEL[p.post_type]}</RowTag>}
              meta={`${shortDay(p.created_at)}, ${shortTime(p.created_at)}`}
              below={
                <>
                  {p.body && <p className="line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">{p.body}</p>}
                  <div className={buttonRow}>
                    <button disabled={moderate.isPending} onClick={() => setAsking({ id: p.id, action: 'approve' })} className={btn('primary', 'lg', 'w-fit')}>
                      Approve
                    </button>
                    <button disabled={moderate.isPending} onClick={() => setAsking({ id: p.id, action: 'reject' })} className={btn('secondary', 'lg', 'w-fit')}>
                      Reject
                    </button>
                  </div>
                </>
              }
            />
          ))}
        </ListCard>
      )}
    </QueryList>
    </>
  )
}

/** Owner and front desk: post, review member posts, take posts down. */
export function StaffCommunityPage() {
  const { roles } = useAuth()
  const owner = roles.includes('OWNER')
  const wide = useWide()
  const [tab, setTab] = useState<'feed' | 'review'>('feed')
  const pending = usePendingPosts(true)
  const tabs = <FilterTabs label="Show" value={tab} onChange={setTab} tabs={[{ id: 'feed', label: 'Live posts' }, { id: 'review', label: 'To review', waiting: pending.data?.length }]} />
  return (
    <>
      <NewPost tabs={wide ? tabs : undefined} />
      {!wide && <div className="mb-4">{tabs}</div>}
      {tab === 'feed' ? <Feed staff owner={owner} /> : <PendingPosts />}
    </>
  )
}

/** Trainers: post, read the feed, like and comment. Taking posts down stays with the owner and front desk. */
export function TrainerCommunityPage() {
  return (
    <>
      <NewPost />
      <Feed staff={false} owner={false} />
    </>
  )
}

/** Members: read the feed, like posts and comment. Only the gym team posts. */
export function MemberCommunityPage() {
  return (
    <>
      <PageHead title="Community" />
      <Feed staff={false} owner={false} />
    </>
  )
}
