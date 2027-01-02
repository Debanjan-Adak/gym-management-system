import { PageHead } from '@/components/kit/PageHead'
import { ChatCircle, Heart, Image, PaperPlaneRight, Trash, UsersThree } from '@phosphor-icons/react'
import { useState, type ReactNode } from 'react'
import { useWide } from '@/lib/useWide'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Window } from '@/components/shared/Window'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'

import { QueryList } from '@/components/shared/QueryState'
import { formatAgo } from '@/lib/format'
import { useAuth } from '@/features/auth/AuthProvider'
import { shortDate as shortDay, shortTime } from '@/lib/short'
import {
  AUDIENCE_LABEL, TYPE_LABEL, useAddComment, useDeleteComment, useDeletePost, useFeed, useModeratePost, usePendingPosts, usePostComments, useToggleVote,
  type FeedPost, type PostComment,
} from './community-api'
import { PhotoPick, PostComposer } from './PostComposer'
import { PostPhoto } from './PostPhoto'
import { buttonRow } from '@/components/shared/Field'
import { btn } from '@/components/shared/styles'


/** The middle column the page's blocks share, so their edges line up. On a PC a post's comments stand beside it:
 *  `pair` is those two tracks. */
const column = 'mx-auto w-full max-w-xl lg:max-w-[56rem] xl:max-w-[62rem]'
const pair = 'lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]'

/** The title and the way in to a new post: one bar, with a photo button that goes straight to the picker. The composer
 *  opens in a window, and the kind is picked there. */
function NewPost({ tabs }: { tabs?: ReactNode }) {
  const { session } = useAuth()
  const [open, setOpen] = useState(false)
  const [photo, setPhoto] = useState<File>()
  const close = () => { setOpen(false); setPhoto(undefined) }
  return (
    <>
      <PageHead title="Community" tabs={tabs} />
      <Window open={open} onClose={close} title="New post" size="lg">
        {open && <PostComposer initialPhoto={photo} onDone={close} />}
      </Window>
      <section aria-label="New post" className={`${column} mb-6 flex items-center gap-2 rounded-[var(--radius-lg)] kit-tone-ink kit-card p-3`}>
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="New post" className="flex min-w-0 flex-1 items-center gap-2 rounded-full text-left sm:gap-3 [&>.avatar]:size-12 max-[22rem]:[&>.avatar]:hidden">
          <Avatar name={session?.user.email} />
          <span className="flex min-h-12 min-w-0 flex-1 items-center rounded-full bg-background px-3 text-base text-muted-foreground sm:px-4"><span className="truncate">What’s on your mind?</span></span>
        </button>
        <PhotoPick iconOnly label="Add a photo" Icon={Image} onFile={(f) => { setPhoto(f); setOpen(true) }} />
      </section>
    </>
  )
}

/** The conversation under a post (beside it on a PC): every comment, newest at the bottom, and one box to add yours. Your own comment can be removed; the front desk can remove any. */
function Comments({ postId, comments, staff, text, setText }: { postId: string; comments: PostComment[]; staff: boolean; text: string; setText: (v: string) => void }) {
  const add = useAddComment()
  const remove = useDeleteComment()
  const [asking, setAsking] = useState<PostComment | null>(null)
  const send = () => {
    const body = text.trim()
    if (!body || add.isPending) return
    add.mutate({ postId, body }, { onSuccess: () => setText('') })
  }
  return (
    <section aria-label="Comments" className="flex flex-col border-t lg:flex-1 lg:border-l lg:border-t-0">
      <ConfirmSheet open={!!asking} title="Delete this comment?" body="It is deleted for good and cannot be brought back." confirmLabel="Delete comment" danger pending={remove.isPending} onConfirm={() => { if (asking) remove.mutate(asking.id); setAsking(null) }} onClose={() => setAsking(null)} />
      <h3 className="hidden px-4 pt-4 text-sm font-bold lg:block">{comments.length === 0 ? 'Comments' : `Comments · ${comments.length}`}</h3>
      {/* On a PC a long list takes the post's height and scrolls; it never makes the card taller than a few comments. */}
      <ul className={`flex max-h-72 flex-col gap-3 overflow-y-auto px-4 py-3 sm:px-6 lg:max-h-none lg:flex-1 lg:px-4 ${comments.length === 0 ? '' : comments.length < 3 ? 'lg:min-h-40 lg:[contain:size]' : 'lg:min-h-64 lg:[contain:size]'}`}>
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
      <form onSubmit={(e) => { e.preventDefault(); send() }} className="flex items-center gap-2 border-t p-3 sm:px-6 lg:px-4">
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
      {add.isError && <p role="alert" className="px-4 pb-3 text-sm text-[var(--danger)] sm:px-6 lg:px-4">The comment did not post. Try again.</p>}
    </section>
  )
}

/** A post reads like a short blog entry: who and when, a headline, the text with Read more past six lines, then
 *  the photo in its own shape. Comments stand beside it on a PC; on a phone they open under it. */
function PostItem({ post, staff, owner, comments }: { post: FeedPost; staff: boolean; owner: boolean; comments: PostComment[] }) {
  const vote = useToggleVote()
  const moderate = useModeratePost()
  const remove = useDeletePost()
  const [more, setMore] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const wide = useWide()
  const [talk, setTalk] = useState(false)
  const [draft, setDraft] = useState('')
  const team = post.author_label === 'Gym team'
  const when = post.published_at ?? ''
  const long = (post.body?.length ?? 0) > 320 || (post.body?.split('\n').length ?? 0) > 6
  const extra = [staff ? AUDIENCE_LABEL[post.audience] : null, post.expires_at ? `Disappears ${shortDay(post.expires_at)}, ${shortTime(post.expires_at)}` : null].filter(Boolean).join(' · ')
  return (
    <article data-mark={when ? shortDay(when) : undefined} className={`${pair} overflow-hidden rounded-[var(--radius-lg)] kit-tone-ink kit-card`}>
     <ConfirmSheet open={askDelete} title="Delete this post?" body="It is deleted for good and cannot be brought back." confirmLabel="Delete post" danger pending={remove.isPending} onConfirm={() => { remove.mutate(post.id); setAskDelete(false) }} onClose={() => setAskDelete(false)} />
     <div className="min-w-0">
      <div className="flex items-center gap-3 p-4 pb-2 sm:px-6">
        <Avatar name={post.author_label} />
        <div className="@container min-w-0 flex-1">
          <p className="truncate font-bold">{post.author_label}</p>
          {/* The name has its own line. The kind sits by the date, or under it where the two do not fit. */}
          <div className="flex flex-col items-start text-sm text-muted-foreground @min-[16rem]:min-h-8 @min-[16rem]:flex-row @min-[16rem]:items-center @min-[16rem]:gap-2">
            <span>{when ? formatAgo(when) : ''}</span>
            {!team && <RowTag>{TYPE_LABEL[post.post_type]}</RowTag>}
          </div>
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
      {post.imageUrl && <div className="px-4 pb-2 sm:px-6"><PostPhoto zoom src={post.imageUrl} /></div>}
      <div className="flex flex-wrap items-center gap-x-2 px-4 pb-3 sm:px-6">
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
        {!wide && (
          <button type="button" aria-expanded={talk} onClick={() => setTalk((t) => !t)} className={btn('quiet', 'sm')}>
            <ChatCircle size={22} weight={talk ? 'fill' : 'regular'} aria-hidden="true" />
            <span className="tabular-nums">{comments.length === 0 ? 'Comment' : comments.length === 1 ? '1 comment' : `${comments.length} comments`}</span>
          </button>
        )}
        {extra && <p className="w-full text-sm text-muted-foreground sm:ml-auto sm:w-auto">{extra}</p>}
      </div>
     </div>
      {(wide || talk) && <div className="flex min-w-0 flex-col"><Comments postId={post.id} comments={comments} staff={staff} text={draft} setText={setDraft} /></div>}
    </article>
  )
}

function Feed({ staff, owner }: { staff: boolean; owner: boolean }) {
  const query = useFeed()
  const comments = usePostComments((query.data ?? []).map((p) => p.id))
  return (
    <div className={column}>
    <QueryList query={query} emptyTitle="No posts yet" emptyHint={staff ? 'Tap the bar above to write the first one.' : undefined}>
      {(rows) => (
        <div className="flex flex-col gap-6">
          {rows.map((p) => <PostItem key={p.id} post={p} staff={staff} owner={owner} comments={comments.data?.get(p.id) ?? []} />)}
        </div>
      )}
    </QueryList>
    </div>
  )
}

function PendingPosts() {
  const query = usePendingPosts(true)
  const moderate = useModeratePost()
  const [asking, setAsking] = useState<{ id: string; action: 'approve' | 'reject' } | null>(null)
  return (
    <div className={column}>
    <ConfirmSheet open={!!asking} title={asking?.action === 'approve' ? 'Publish this post?' : 'Reject this post?'} body="The person who wrote it gets a notification." confirmLabel={asking?.action === 'approve' ? 'Approve' : 'Reject'} danger={asking?.action === 'reject'} pending={moderate.isPending} onConfirm={() => { if (asking) moderate.mutate(asking); setAsking(null) }} onClose={() => setAsking(null)} />
    <QueryList query={query} emptyTitle="Nothing waiting for review">
      {(rows) => (
        <ListCard>
          {rows.map((p) => (
            <CompactRow
              key={p.id}
              avatar={<Avatar><UsersThree size={22} /></Avatar>}
              title={p.title}
              meta={<span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span>{shortDay(p.created_at)}, {shortTime(p.created_at)}</span><RowTag>{TYPE_LABEL[p.post_type]}</RowTag></span>}
              below={
                <>
                  {p.body && <p className="line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">{p.body}</p>}
                  {p.imageUrl && <PostPhoto zoom src={p.imageUrl} />}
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
    </div>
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
