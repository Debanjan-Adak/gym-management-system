import { Heart, UsersThree } from '@phosphor-icons/react'
import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { formatAgo } from '@/lib/format'
import { useFeed } from './community-api'

/** Home widget: the newest posts from the gym team. Opens the Community page, where members like and comment. */
export function CommunityCard({ className = 'col-span-2 lg:col-span-4' }: { className?: string }) {
  const feed = useFeed()
  if (feed.isError) return null // a failed load should not push an error onto Home
  const rows = (feed.data ?? []).slice(0, 3)
  return (
    <div className={`${className} [&>*]:h-full`}>
      <ListCard title="Community" empty={!feed.isPending && rows.length === 0 ? 'No posts yet' : undefined}>
        {rows.map((p) => (
          <CompactRow
            key={p.id}
            to="/member/community"
            avatar={<Avatar name={p.author_label}><UsersThree size={22} /></Avatar>}
            title={p.title}
            meta={`${p.author_label}${p.published_at ? ` · ${formatAgo(p.published_at)}` : ''}`}
            value={<span className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums"><Heart size={18} weight={p.i_voted ? 'fill' : 'regular'} aria-hidden="true" />{p.vote_count}</span>}
          />
        ))}
      </ListCard>
    </div>
  )
}
