import { Megaphone, Plus, UsersThree, X } from '@phosphor-icons/react'
import { useState } from 'react'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, ListCard, ListItem, ListRow, RowHead } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { useAuth } from '@/features/auth/AuthProvider'
import { formatAgo, formatDate, formatDateTime } from '@/lib/format'
import {
  AUDIENCE_LABEL, STATUS_LABEL, TYPE_LABEL, useDeletePost, useFeed, useModeratePost, useMyPosts, usePendingPosts, type FeedPost,
} from './community-api'
import { PostComposer } from './PostComposer'

const smallBtn = 'h-10 w-fit rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'

function Header({ open, onToggle, label }: { open: boolean; onToggle: () => void; label: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h1 className="text-4xl font-black">Community</h1>
      <button
        type="button"
        onClick={onToggle}
        aria-label={open ? 'Close' : label}
        aria-expanded={open}
        className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
      >
        {open ? <X size={24} weight="bold" aria-hidden="true" /> : <Plus size={24} weight="bold" aria-hidden="true" />}
      </button>
    </div>
  )
}

function PostItem({ post, staff, owner }: { post: FeedPost; staff: boolean; owner: boolean }) {
  const moderate = useModeratePost()
  const remove = useDeletePost()
  const team = post.author_label === 'Gym team'
  const when = post.published_at ?? ''
  return (
    <ListItem
      avatar={<Avatar>{team ? <Megaphone size={22} /> : <UsersThree size={22} />}</Avatar>}
      who={post.title}
      date={[post.author_label, when && formatDate(when)].filter(Boolean).join(' · ')}
      ago={when && formatAgo(when)}
      aside={<span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">{TYPE_LABEL[post.post_type]}</span>}
      content={post.body ? <p className="whitespace-pre-wrap">{post.body}</p> : undefined}
    >
      {post.imageUrl && <img src={post.imageUrl} alt="" loading="lazy" className="max-h-96 w-full rounded-[var(--radius-lg)] border object-cover" />}
      {(post.expires_at || staff) && (
        <p className="text-xs text-[var(--text-faint)]">
          {staff && AUDIENCE_LABEL[post.audience]}
          {staff && post.expires_at && ' · '}
          {post.expires_at && `Disappears ${formatDateTime(post.expires_at)}`}
        </p>
      )}
      {staff && (
        <div className="flex flex-wrap gap-2">
          <button disabled={moderate.isPending} onClick={() => moderate.mutate({ id: post.id, action: 'archive' })} className={smallBtn}>
            Take down
          </button>
          {owner && (
            <button
              disabled={remove.isPending}
              onClick={() => window.confirm('Delete this post for good?') && remove.mutate(post.id)}
              className={`${smallBtn} text-[var(--danger)]`}
            >
              Delete
            </button>
          )}
        </div>
      )}
    </ListItem>
  )
}

function Feed({ staff, owner }: { staff: boolean; owner: boolean }) {
  const query = useFeed()
  return (
    <QueryList query={query} emptyTitle="No posts yet" emptyHint={staff ? 'Tap + to post a notice or offer.' : undefined}>
      {(rows) => (
        <ListCard>
          {rows.map((p) => <PostItem key={p.id} post={p} staff={staff} owner={owner} />)}
        </ListCard>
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
            <ListItem
              key={p.id}
              avatar={<Avatar><UsersThree size={22} /></Avatar>}
              who={p.title}
              date={`${TYPE_LABEL[p.post_type]} · ${formatDateTime(p.created_at)}`}
              ago={formatAgo(p.created_at)}
              content={p.body ? <p className="whitespace-pre-wrap">{p.body}</p> : undefined}
            >
              <div className="flex flex-wrap gap-2">
                <button disabled={moderate.isPending} onClick={() => moderate.mutate({ id: p.id, action: 'approve' })} className={`${smallBtn} bg-accent text-accent-foreground`}>
                  Approve
                </button>
                <button disabled={moderate.isPending} onClick={() => moderate.mutate({ id: p.id, action: 'reject' })} className={smallBtn}>
                  Reject
                </button>
              </div>
            </ListItem>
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
        <div className="mb-6">
          <PostComposer staff onDone={() => setOpen(false)} />
        </div>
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
        <div className="mb-6">
          <PostComposer staff={false} onDone={() => setOpen(false)} />
        </div>
      )}
      {waiting.length > 0 && (
        <ListCard title="Your posts" className="mb-6">
          {waiting.map((p) => (
            <ListRow key={p.id}>
              <RowHead
                title={p.title}
                aside={<span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">{STATUS_LABEL[p.status]}</span>}
                sub={formatDate(p.created_at)}
              />
            </ListRow>
          ))}
        </ListCard>
      )}
      <Feed staff={false} owner={false} />
    </>
  )
}
