import { useNavigate } from 'react-router'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatAgo } from '@/lib/format'
import { useMyChats, useOpenChat, type ChatRow } from './chat-api'

function StartButton({ row, base }: { row: ChatRow; base: string }) {
  const open = useOpenChat()
  const navigate = useNavigate()
  return (
    <button
      disabled={open.isPending}
      onClick={() => open.mutate(row.other_user_id, { onSuccess: (id) => navigate(`${base}/${id}`) })}
      className="h-10 w-fit rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground disabled:opacity-50"
    >
      {open.isPending ? 'Opening…' : 'Send a message'}
    </button>
  )
}

/** Chats between a trainer and their members. `base` is /member/chat or /trainer/chat. */
function ChatList({ base, emptyTitle }: { base: string; emptyTitle: string }) {
  const query = useMyChats()
  return (
    <>
      <h1 className="mb-1 text-4xl font-black">Chat</h1>
      <p className="mb-4 text-sm text-muted-foreground">Messages are deleted every week.</p>
      <QueryList query={query} emptyTitle={emptyTitle}>
        {(rows) => (
          <ListCard>
            {rows.map((c) => (
              <ListItem
                key={c.other_user_id}
                to={c.conversation_id ? `${base}/${c.conversation_id}` : undefined}
                avatar={<Avatar name={c.other_name} />}
                who={c.other_name}
                date={c.last_body ? <span className="line-clamp-1">{c.last_body}</span> : c.conversation_id ? 'No messages yet' : undefined}
                ago={c.last_at ? formatAgo(c.last_at) : undefined}
                aside={
                  c.unread_count > 0 ? (
                    <span className="grid min-w-7 place-items-center rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground" aria-label={`${c.unread_count} unread`}>
                      {c.unread_count}
                    </span>
                  ) : undefined
                }
              >
                {!c.conversation_id && <StartButton row={c} base={base} />}
              </ListItem>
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
