import { ArrowLeft, Info, PaperPlaneRight } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { useUserId } from '@/features/member/api'
import { formatDateTime } from '@/lib/format'
import { useMarkChatRead, useMessages, useMyChats, useSendMessage } from './chat-api'

/** One chat, live. `base` is /member/chat or /trainer/chat. */
function ChatThread({ base }: { base: string }) {
  const { id = '' } = useParams()
  const userId = useUserId()
  const chats = useMyChats()
  const messages = useMessages(id)
  const send = useSendMessage(id)
  const markRead = useMarkChatRead()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)

  const chat = chats.data?.find((c) => c.conversation_id === id)
  const lastId = messages.data?.at(-1)?.id
  const { mutate: mark } = markRead

  // Mark read and scroll down whenever a new message arrives while the chat is open.
  useEffect(() => {
    if (!lastId) return
    mark(id)
    end.current?.scrollIntoView({ block: 'end' })
  }, [lastId, id, mark])

  const onSubmit = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setError(null)
    send.mutate(body, {
      onSuccess: () => setText(''),
      onError: () => setError('Not sent. Check your internet and try again.'),
    })
  }

  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        <Link to={base} aria-label="Back to chats" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-foreground/10">
          <ArrowLeft size={24} aria-hidden="true" />
        </Link>
        <h1 className="min-w-0 truncate text-2xl font-black">{chat?.other_name ?? 'Chat'}</h1>
      </div>

      <p className="mb-4 flex gap-2 rounded-lg bg-secondary p-3 text-sm">
        <Info size={20} className="shrink-0" aria-hidden="true" />
        Messages are deleted every week. The gym owner can download chat records.
      </p>

      {messages.isPending ? (
        <ListSkeleton rows={4} />
      ) : messages.isError ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border p-5">
          <p className="font-semibold">Couldn't load this chat</p>
          <button onClick={() => messages.refetch()} className="mt-3 rounded-full border px-5 text-sm">Try again</button>
        </div>
      ) : (
        <ol className="flex flex-col gap-2" aria-label="Messages">
          {messages.data.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">No messages yet. Say hello.</li>}
          {messages.data.map((m) => {
            const mine = m.sender_user_id === userId
            return (
              <li key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <p
                  className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2 text-base ${
                    mine ? 'rounded-br-sm bg-accent text-accent-foreground' : 'rounded-bl-sm bg-secondary'
                  }`}
                >
                  {m.deleted_at ? <span className="text-[var(--text-muted)]">Message removed</span> : m.body}
                </p>
                <span className="mt-0.5 px-1 text-xs text-[var(--text-faint)]">{formatDateTime(m.created_at)}</span>
              </li>
            )
          })}
        </ol>
      )}
      <div ref={end} />

      {chat && !chat.can_send ? (
        <p className="mt-4 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          This chat is closed because the training has ended. You can still read it.
        </p>
      ) : (
        <form
          onSubmit={onSubmit}
          className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mt-4 flex items-end gap-2 bg-background py-2 lg:bottom-0"
        >
          <label htmlFor="chat-text" className="sr-only">Message</label>
          <textarea
            id="chat-text"
            rows={1}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) onSubmit(e)
            }}
            placeholder="Write a message"
            className="max-h-40 min-h-12 flex-1 resize-none rounded-3xl border border-[var(--border-strong)] bg-background px-4 py-3 text-base placeholder:text-[var(--text-faint)] focus:border-foreground"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={send.isPending || !text.trim()}
            className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground disabled:opacity-50"
          >
            <PaperPlaneRight size={22} weight="fill" aria-hidden="true" />
          </button>
        </form>
      )}
      {error && <p role="alert" className="mt-1 text-sm text-[var(--danger)]">{error}</p>}
    </>
  )
}

export function MemberChatThread() {
  return <ChatThread base="/member/chat" />
}

export function TrainerChatThread() {
  return <ChatThread base="/trainer/chat" />
}
