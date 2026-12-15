import { Megaphone, Plus, UsersThree, X } from '@phosphor-icons/react'
import { useState } from 'react'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { shortDate } from '@/features/member/dates'
import { QueryList } from '@/components/shared/QueryState'
import { useAuth } from '@/features/auth/AuthProvider'
import { shortDate as shortDay, shortTime } from '@/lib/short'
import {
  AUDIENCE_LABEL, STATUS_LABEL, TYPE_LABEL, useDeletePost, useFeed, useModeratePost, useMyPosts, usePendingPosts, type FeedPost,
} from './community-api'
import { PostComposer } from './PostComposer'
import { buttonRow } from '@/components/shared/Field'

const smallBtn = 'h-12 w-fit rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'

function Header({ open, onToggle, label }: { open: boolean; onToggle: () => void; label: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
      <h1 className="text-4xl font-black">Community</h1>
      <button
        type="button"
        onClick={onToggle}
        aria-label={open ? 'Close' : label}
        aria-expanded={open}
        className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--markr)] text-[var(--occ-fg)]"
      >
        {open ? <X size={24} weight="bold" aria-hidden="true" /> : <Plus size={24} weight="bold" aria-hidden="true" />}
      </button>
    </div>
  )
}

/** A post reads like a short blog entry: the photo whole (never cropped, its own blur fills the frame), then
 *  type and date, a headline, and the full text with Read more past six lines. */
function PostItem({ post, staff, owner }: { post: FeedPost; staff: boolean; owner: boolean }) {
  const moderate = useModeratePost()
  const remove = useDeletePost()
  const [more, setMore] = useState(false)
  const team = post.author_label === 'Gym team'
  const when = post.published_at ?? ''
  const long = (post.body?.length ?? 0) > 320 || (post.body?.split('\n').length ?? 0) > 6
  const extra = [staff ? AUDIENCE_LABEL[post.audience] : null, post.expires_at ? `disappears ${shortDay(post.expires_at)}, ${shortTime(post.expires_at)}` : null].filter(Boolean).join(' · ')
  return (
    <article className="overflow-hidden rounded-[var(--radius-lg)] border bg-card">
      {post.imageUrl && (
        <div className="relative aspect-[16/10] overflow-hidden bg-secondary">
          <img src={post.imageUrl} alt="" aria-hidden="true" className="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-2xl" />
          <img src={post.imageUrl} alt="" loading="lazy" className="relative size-full object-contain" />
        </div>
      )}
      <div className="p-4 sm:p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
            {team ? <Megaphone size={16} aria-hidden="true" /> : <UsersThree size={16} aria-hidden="true" />}
            {TYPE_LABEL[post.post_type]}
          </span>
          <span aria-hidden="true">·</span>
          <span className="min-w-0 truncate">{[post.author_label, when && shortDate(when)].filter(Boolean).join(' · ')}</span>
          {staff && (
            <span className="-my-2 ml-auto">
              <RowMenu label={`Actions for ${post.title}`}>
                {(close) => (
                  <>
                    <MenuItem disabled={moderate.isPending} onClick={() => { close(); moderate.mutate({ id: post.id, action: 'archive' }) }}>Take down</MenuItem>
                    {owner && <MenuItem danger disabled={remove.isPending} onClick={() => { close(); if (window.confirm('Delete this post for good?')) remove.mutate(post.id) }}>Delete post</MenuItem>}
                  </>
                )}
              </RowMenu>
            </span>
          )}
        </div>
        <h2 className="mt-2 text-balance text-2xl font-extrabold leading-tight sm:text-3xl">{post.title}</h2>
        {post.body && (
          <>
            <p className={`mt-3 whitespace-pre-wrap text-base leading-relaxed text-[var(--text-muted)] ${long && !more ? 'line-clamp-6' : ''}`}>{post.body}</p>
            {long && (
              <button type="button" aria-expanded={more} onClick={() => setMore((m) => !m)} className="-ml-3 mt-1 min-h-11 rounded-full px-3 text-sm font-semibold underline underline-offset-4 hover:bg-foreground/10">
                {more ? 'Show less' : 'Read more'}
              </button>
            )}
          </>
        )}
        {extra && <p className="mt-3 text-xs text-[var(--text-faint)]">{extra}</p>}
      </div>
    </article>
  )
}

function Feed({ staff, owner }: { staff: boolean; owner: boolean }) {
  const query = useFeed()
  return (
    <QueryList query={query} emptyTitle="No posts yet" emptyHint={staff ? 'Tap + to post a notice or offer.' : undefined}>
      {(rows) => (
        <div className="mx-auto flex max-w-2xl flex-col gap-5">
          {rows.map((p) => <PostItem key={p.id} post={p} staff={staff} owner={owner} />)}
        </div>
      )}
    </QueryList>
  )
}

function PendingPosts() {
  const query = usePendingPosts(true)
  const moderate = useModeratePost()
  return (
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
                    <button disabled={moderate.isPending} onClick={() => moderate.mutate({ id: p.id, action: 'approve' })} className={`${smallBtn} bg-accent text-accent-foreground`}>
                      Approve
                    </button>
                    <button disabled={moderate.isPending} onClick={() => moderate.mutate({ id: p.id, action: 'reject' })} className={`${smallBtn}`}>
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
  )
}

/** Owner and front desk: post, review member posts, take posts down. */
export function StaffCommunityPage() {
  const { roles } = useAuth()
  const owner = roles.includes('OWNER')
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'feed' | 'review'>('feed')
  const pending = usePendingPosts(true)
  return (
    <>
      <Header open={open} onToggle={() => setOpen((o) => !o)} label="New post" />
      {open && (
        <OpensHere><div className="mb-6">
          <PostComposer staff onDone={() => setOpen(false)} />
        </div></OpensHere>
      )}
      <div className="mb-4 overflow-x-auto">
        <FilterTabs
          label="Show"
          value={tab}
          onChange={setTab}
          tabs={[{ id: 'feed', label: 'Live posts' }, { id: 'review', label: 'To review', count: pending.data?.length ?? 0 }]}
        />
      </div>
      {tab === 'feed' ? <Feed staff owner={owner} /> : <PendingPosts />}
    </>
  )
}

/** Members and trainers: read the feed, send a text post for review, see what happened to their posts. */
export function MemberCommunityPage() {
  const [open, setOpen] = useState(false)
  const mine = useMyPosts()
  const waiting = (mine.data ?? []).filter((p) => p.status !== 'PUBLISHED').slice(0, 5)
  return (
    <>
      <Header open={open} onToggle={() => setOpen((o) => !o)} label="Write a post" />
      {open && (
        <OpensHere><div className="mb-6">
          <PostComposer staff={false} onDone={() => setOpen(false)} />
        </div></OpensHere>
      )}
      {waiting.length > 0 && (
        <ListCard title="Your posts" className="mb-6">
          {waiting.map((p) => (
            <CompactRow
              key={p.id}
              avatar={<Avatar><UsersThree size={22} /></Avatar>}
              title={p.title}
              tag={<RowTag tone="warn">{STATUS_LABEL[p.status]}</RowTag>}
              meta={shortDate(p.created_at)}
            />
          ))}
        </ListCard>
      )}
      <Feed staff={false} owner={false} />
    </>
  )
}
