import { ArrowUp } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { Avatar } from '@/components/shared/ListCard'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { useUserId } from '@/features/member/api'
import { useUnsent } from '@/lib/optimistic'
import { sendKey, useMarkChatRead, useMessages, useMyChats, useSendMessage } from './chat-api'

/** One chat, live. Back to the chat list is the layout's Back button. */
function ChatThread() {
  const { id = '' } = useParams()
  const userId = useUserId()
  const chats = useMyChats()
  const messages = useMessages(id)
  const send = useSendMessage(id)
  const markRead = useMarkChatRead()
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)

  const chat = chats.data?.find((c) => c.conversation_id === id)
  const lastId = messages.data?.at(-1)?.id
  const { mutate: mark } = markRead

  // Mark read and scroll down whenever a new message arrives while the chat is open.
  useEffect(() => {
    if (!lastId) return
    mark(id)
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [lastId, id, mark])

  // The box empties at once; the words wait under the thread until they have arrived.
  const onSubmit = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    send.mutate(body)
    setText('')
  }

  const list = messages.data ?? []
  const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
  const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
  // A run: the same sender, the same day, under 5 minutes apart. Bubbles in a run share a flat corner; the time sits under its last one.
  const near = (a?: (typeof list)[number], b?: (typeof list)[number]) =>
    !!a && !!b && a.sender_user_id === b.sender_user_id && dayOf(a.created_at) === dayOf(b.created_at)
    && Math.abs(Date.parse(b.created_at) - Date.parse(a.created_at)) < 5 * 60_000
  const name = chat?.other_name ?? 'Chat'
  // A message that has already come back (the live feed can beat the reply) is not shown a second time.
  const unsent = useUnsent<string>(sendKey(id)).filter((u) => u.failed || !list.some((m) => m.sender_user_id === userId && m.body === u.vars && Date.parse(m.created_at) >= u.at - 5000))
  useEffect(() => {
    if (unsent.length) end.current?.scrollIntoView({ block: 'nearest' })
  }, [unsent.length])

  return (
    <section className="odl-chat-thread" aria-label={`Messages with ${name}`}>
      <div className="odl-card">
        <header className="odl-head">
          <span className="odl-who">
            <Avatar name={name} />
            <span>
              <h1>{name}</h1>
              <small>Messages are deleted every week</small>
            </span>
          </span>
        </header>

        {messages.isPending ? (
          <div className="odl-log"><ListSkeleton rows={4} /></div>
        ) : messages.isLoadingError ? (
          <div className="odl-log" role="alert">
            <p className="font-semibold">Couldn't load this chat</p>
            <button onClick={() => messages.refetch()} className="mt-3 self-start border px-4 text-sm">Try again</button>
          </div>
        ) : (
          <div className="odl-log" role="log" aria-label="Conversation" tabIndex={0}>
            {list.length === 0 && unsent.length === 0 && <p className="odl-day">No messages yet. Say hello.</p>}
            {list.map((m, k) => {
              const prev = list[k - 1]
              const next = list[k + 1]
              const mine = m.sender_user_id === userId
              const joinPrev = near(prev, m)
              const joinNext = near(m, next)
              const pos = joinPrev && joinNext ? 'is-mid' : joinNext ? 'is-first' : joinPrev ? 'is-last' : ''
              const newDay = !prev || dayOf(prev.created_at) !== dayOf(m.created_at)
              return (
                <div key={m.id} style={{ display: 'contents' }}>
                  {newDay && <p className="odl-day">{dayOf(m.created_at)}</p>}
                  <div data-mark={dayOf(m.created_at)} className={`odl-row ${mine ? 'is-out' : 'is-in'} ${joinPrev ? '' : 'is-gap'}`}>
                    <div className="odl-stack">
                      <p className={`odl-msg ${pos} ${m.deleted_at ? 'is-removed' : ''}`}>
                        {!mine && <span className="odl-sr">{name}: </span>}
                        {m.deleted_at ? 'Message removed' : m.body}
                      </p>
                      {!joinNext && <p className="odl-seen">{timeOf(m.created_at)}</p>}
                    </div>
                  </div>
                </div>
              )
            })}
            {unsent.map((u) => (
              <div key={u.id} className="odl-row is-out is-gap">
                <div className="odl-stack">
                  <p className="odl-msg">{u.vars}</p>
                  {u.failed
                    ? <button type="button" onClick={u.again} className="min-h-11 text-base font-bold text-[var(--danger)] underline">Not sent, try again</button>
                    : <p role="status" className="odl-seen">Sending</p>}
                </div>
              </div>
            ))}
            <div ref={end} />
          </div>
        )}

        {chat && !chat.can_send ? (
          <p className="odl-note">This chat is closed because the training has ended. You can still read it.</p>
        ) : (
          <form className="odl-composer" onSubmit={onSubmit}>
            <label className="odl-sr" htmlFor="chat-text">Message</label>
            <textarea
              id="chat-text"
              rows={1}
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) onSubmit(e)
              }}
              placeholder="Message…"
              enterKeyHint="send"
              autoComplete="off"
            />
            <button type="submit" className="odl-send" aria-label="Send" disabled={!text.trim()}>
              <ArrowUp size={20} weight="bold" aria-hidden="true" />
            </button>
          </form>
        )}
      </div>
    </section>
  )
}

export function MemberChatThread() {
  return <ChatThread />
}

export function TrainerChatThread() {
  return <ChatThread />
}
