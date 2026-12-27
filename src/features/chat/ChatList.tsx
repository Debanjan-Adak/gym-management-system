import { PageHead } from '@/components/kit/PageHead'
import { useNavigate } from 'react-router'
import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { agoShort } from '@/features/member/dates'
import { useMyChats, useOpenChat, type ChatRow } from './chat-api'
import { Spinner } from '@/components/ui/spinner'
import { btn, countBadge } from '@/components/shared/styles'

function StartButton({ row, base }: { row: ChatRow; base: string }) {
  const open = useOpenChat()
  const navigate = useNavigate()
  return (
    <button
      disabled={open.isPending}
      onClick={() => open.mutate(row.other_user_id, { onSuccess: (id) => navigate(`${base}/${id}`) })}
      className={btn('primary', 'sm', 'w-fit')}
    >
      {open.isPending ? <><Spinner />Opening…</> : 'Message'}
    </button>
  )
}

/** Chats between a trainer and their members. `base` is /member/chat or /trainer/chat. */
function ChatList({ base, emptyTitle }: { base: string; emptyTitle: string }) {
  const query = useMyChats()
  return (
    <>
      <PageHead title="Chat" />
      <p className="mb-4 text-sm text-muted-foreground">Messages are deleted every week.</p>
      <QueryList query={query} emptyTitle={emptyTitle}>
        {(rows) => (
          <ListCard>
            {rows.map((c) => (
              <CompactRow
                key={c.other_user_id}
                to={c.conversation_id ? `${base}/${c.conversation_id}` : undefined}
                avatar={<Avatar name={c.other_name} />}
                title={c.other_name}
                tag={c.unread_count > 0 ? <span className={countBadge} aria-label={`${c.unread_count} unread`}>{c.unread_count}</span> : undefined}
                meta={c.last_body ?? (c.conversation_id ? 'No messages yet' : 'No chat started')}
                value={!c.conversation_id ? <StartButton row={c} base={base} /> : c.last_at ? <span className="text-xs text-[var(--text-faint)]">{agoShort(c.last_at)}</span> : undefined}
              />
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}

export function MemberChatList() {
  return <ChatList base="/member/chat" emptyTitle="You do not have a trainer yet" />
}

export function TrainerChatList() {
  return <ChatList base="/trainer/chat" emptyTitle="You have no clients yet" />
}
