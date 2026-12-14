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
  const menu = staff && (
    <RowMenu label={`Actions for ${post.title}`}>
      {(close) => (
        <>
          <MenuItem disabled={moderate.isPending} onClick={() => { close(); moderate.mutate({ id: post.id, action: 'archive' }) }}>Take down</MenuItem>
          {owner && <MenuItem danger disabled={remove.isPending} onClick={() => { close(); if (window.confirm('Delete this post for good?')) remove.mutate(post.id) }}>Delete post</MenuItem>}
        </>
      )}
    </RowMenu>
  )
  const extra = [staff ? AUDIENCE_LABEL[post.audience] : null, post.expires_at ? `disappears ${shortDay(post.expires_at)}, ${shortTime(post.expires_at)}` : null].filter(Boolean).join(' · ')
  return (
    <CompactRow
      avatar={<Avatar>{team ? <Megaphone size={22} /> : <UsersThree size={22} />}</Avatar>}
      title={post.title}
      tag={<RowTag>{TYPE_LABEL[post.post_type]}</RowTag>}
      meta={[post.author_label, when && shortDate(when)].filter(Boolean).join(' · ')}
      value={menu || undefined}
      below={
        (post.body || post.imageUrl || extra) && (
          <>
            {post.body && <p className="line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">{post.body}</p>}
            {post.imageUrl && <img src={post.imageUrl} alt="" loading="lazy" className="max-h-96 w-full rounded-[var(--radius-lg)] border object-cover" />}
            {extra && <p className="text-xs text-[var(--text-faint)]">{extra}</p>}
          </>
        )
      }
    />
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
