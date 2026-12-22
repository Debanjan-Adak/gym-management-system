import { ArrowCounterClockwise, ArrowUp, CalendarX, CaretDown, ChartBar, FilePdf, HandPointing, Receipt, Sparkle, Stop, UserMinus, WhatsappLogo, X, type Icon } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/shared/Spinner'
import { useGuide } from '@/features/member/guide/store'
import { asksHow, isHowQuestion, matchTask, OWNER_GUIDES, OWNER_TASKS, type GuideTask } from '@/features/member/guide/tasks'
import { waHref, waShare } from '@/lib/contact'
import { makePdf, plainText } from '@/lib/pdf'
import { shareOrDownload } from '@/lib/share'
import { supabase } from '@/lib/supabase/client'

// markr. Intelligence for the owner: a round button on every owner page opens a chat. It does two things: answers questions
// from the gym's own records (the markr-ai Edge Function streams the reply), and shows where to tap (the guides). The
// conversation is kept for the browser tab only.

type Msg = { role: 'user' | 'assistant'; content: string }
type Table = { id: string; title: string; columns: string[]; rows: (string | number | null)[][]; total: number }
/** One question and what came back. `guide` is the guide it lit up; `list` offers every guide because none matched. */
type Turn = { id: number; q: string; answer: string; tables: Table[]; state: 'reading' | 'writing' | 'done' | 'failed'; error?: string; guide?: string; list?: boolean }

const ASK: { label: string; q: string; Icon: Icon; tone: string }[] = [
  { label: 'Unpaid dues', q: 'Unpaid dues', Icon: Receipt, tone: 'orange' },
  { label: 'Plans ending', q: 'Memberships ending soon', Icon: CalendarX, tone: 'yellow' },
  { label: 'Stopped coming', q: 'Who stopped coming', Icon: UserMinus, tone: 'pink' },
  { label: 'This month', q: 'Analyse the last 30 days', Icon: ChartBar, tone: 'lilac' },
]
const SHOW = ['add-member', 'bill', 'payment', 'remind-ending'].map((id) => OWNER_TASKS.find((t) => t.id === id)!)

const stepsText = (t: GuideTask) => `${t.steps.map((s, i) => `${i + 1}. ${s.text}`).join('\n')}\n\n${t.done}`

const SAVED = 'markr-chat-turns'
const loadSaved = (): Turn[] => { try { const v = JSON.parse(sessionStorage.getItem(SAVED) ?? '[]') as unknown; return Array.isArray(v) ? v as Turn[] : [] } catch { return [] } }

// Which cell names the row, and which one is its figure. The rest go on the line under the name.
const NAMES = ['Name', 'Member', 'Title', 'Trainer', 'Staff']
const FIGURES = ['Balance', 'Amount', 'To pay', 'This period', 'Days left', 'Visits', 'Average', 'Plan ends', 'Status']
function layout(t: Table) {
  const title = Math.max(0, t.columns.findIndex((c) => NAMES.includes(c)))
  const figure = FIGURES.map((f) => t.columns.indexOf(f)).find((i) => i >= 0 && i !== title) ?? -1
  const phone = t.columns.indexOf('Phone')
  return { title, phone, figure, rest: t.columns.map((_, i) => i).filter((i) => i !== title && i !== figure && i !== phone && t.columns[i] !== 'Email') }
}
/** An answer as text for WhatsApp: what was written, then the first records of each list. */
const asText = (turn: Turn) => [plainText(turn.answer), ...turn.tables.filter((t) => t.rows.length).map((t) => {
  const l = layout(t)
  return [`*${t.title}*`, ...t.rows.slice(0, 20).map((r) => `• ${r[l.title] ?? '–'}${l.figure >= 0 ? `: ${r[l.figure] ?? '–'}` : ''}`), ...(t.total > 20 ? [`and ${t.total - 20} more`] : [])].join('\n')
})].filter(Boolean).join('\n\n')

/** The records as they came from the database, one row each: a name, its figure, the rest under it. People with a number can be messaged. */
function Records({ table }: { table: Table }) {
  const [all, setAll] = useState(false)
  const l = layout(table)
  const rows = all ? table.rows : table.rows.slice(0, 5)
  return (
    <section aria-label={table.title} className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
      <h3 className="text-base font-extrabold">{table.title}</h3>
      {rows.length === 0 && <p className="mt-2 text-base text-muted-foreground">Nothing found</p>}
      <ul className="mt-2 divide-y divide-border">
        {rows.map((r, i) => {
          const wa = l.phone >= 0 ? waHref(String(r[l.phone] ?? '')) : null
          const line = l.rest.filter((j) => r[j] !== null && r[j] !== '' && r[j] !== 0).map((j) => `${table.columns[j]} ${r[j]}`).join(' · ')
          return (
            <li key={i} className="flex min-h-14 items-center gap-2 py-2">
              <span className="min-w-0 flex-1">
                <span className="block break-words text-base font-bold">{r[l.title] ?? '–'}</span>
                {line && <span className="block text-sm text-muted-foreground">{line}</span>}
              </span>
              {l.figure >= 0 && <span className="shrink-0 text-right text-base font-bold tabular-nums">{r[l.figure] ?? '–'}{table.columns[l.figure] === 'Days left' ? ' days' : ''}</span>}
              {wa && <a href={wa} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${r[l.title] ?? 'this person'}`} className="grid size-12 shrink-0 place-items-center rounded-full text-[var(--success)] hover:bg-foreground/10"><WhatsappLogo size={24} weight="fill" aria-hidden="true" /></a>}
            </li>
          )
        })}
      </ul>
      {table.rows.length > 5 && <button type="button" onClick={() => setAll((v) => !v)} className={btn('secondary', 'md', 'mt-2 w-full')}>{all ? 'Show fewer' : `Show all ${table.rows.length}`}</button>}
      {all && table.total > table.rows.length && <p className="mt-2 text-sm text-muted-foreground">The first {table.rows.length} of {table.total}</p>}
    </section>
  )
}

const bold = (text: string) => text.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.length > 4 && p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p))
/** The written part: paragraphs, bullets, numbered steps and short headings. */
function Written({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-2 break-words text-base leading-6">
      {text.split('\n').map((l) => l.trim()).filter(Boolean).map((t, i): ReactNode => {
        const step = /^(\d+)[.)]\s+(.*)$/.exec(t)
        if (step) return <p key={i} className="flex items-start gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-accent-foreground">{step[1]}</span><span className="min-w-0">{bold(step[2])}</span></p>
        const bullet = /^[-*•]\s+(.*)$/.exec(t)
        if (bullet) return <p key={i} className="flex items-start gap-3"><span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-accent" /><span className="min-w-0">{bold(bullet[1])}</span></p>
        if (/^#{1,4}\s/.test(t) || /^\*\*[^*]+\*\*:?$/.test(t)) return <p key={i} className="font-extrabold">{bold(t.replace(/^#{1,4}\s*/, ''))}</p>
        return <p key={i}>{bold(t)}</p>
      })}
    </div>
  )
}

/** Every guide, under headings that open one at a time. */
function AllGuides({ onPick }: { onPick: (t: GuideTask) => void }) {
  return (
    <div className="flex flex-col gap-2">
      {OWNER_GUIDES.map((g) => (
        <details key={g.title} name="markr-guides" className="group kit-tone-ink kit-card rounded-[var(--radius-lg)]">
          <summary className="flex h-14 cursor-pointer list-none items-center justify-between px-4 text-base font-bold [&::-webkit-details-marker]:hidden">
            {g.title}<CaretDown size={18} weight="bold" aria-hidden="true" className="transition-transform duration-[var(--dur-fast)] group-open:rotate-180" />
          </summary>
          <ul className="px-2 pb-2">
            {g.tasks.map((t) => <li key={t.id}><button type="button" onClick={() => onPick(t)} className="flex min-h-12 w-full items-center rounded-[var(--radius-md)] px-2 text-left text-base hover:bg-foreground/10">{t.label}</button></li>)}
          </ul>
        </details>
      ))}
    </div>
  )
}

/** Opens the chat from anywhere (e.g. the Overview tile). */
export const openMarkr = () => window.dispatchEvent(new Event('markr:open'))

export function MarkrChat() {
  const [open, setOpen] = useState(false)
  const [turns, setTurns] = useState<Turn[]>(loadSaved)
  const [text, setText] = useState('')
  const [guides, setGuides] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const startGuide = useGuide((g) => g.start)
  const abort = useRef<AbortController | null>(null)
  const thread = useRef<HTMLDivElement>(null)
  const last = turns.at(-1)
  const busy = last?.state === 'reading' || last?.state === 'writing'
  const closeBtn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  const drag = useRef<{ y: number; dy: number } | null>(null)
  const slide = (dy: number, animate: boolean) => {
    const el = panel.current
    if (!el) return
    el.style.transition = animate ? 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none'
    el.style.transform = dy ? `translateY(${dy}px)` : ''
  }
  const dragStart = (e: ReactPointerEvent) => {
    if (window.matchMedia('(min-width: 1024px)').matches || (e.target as HTMLElement).closest('button')) return
    drag.current = { y: e.clientY, dy: 0 }
    if (panel.current) panel.current.style.animation = 'none'
  }
  const dragMove = (e: ReactPointerEvent) => {
    if (!drag.current) return
    drag.current.dy = Math.max(0, e.clientY - drag.current.y)
    if (drag.current.dy > 4) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    slide(drag.current.dy, false)
  }
  const dragEnd = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.dy > 100) setOpen(false)
    else slide(0, true)
  }

  useEffect(() => {
    const onOpen = () => setOpen(true)
    window.addEventListener('markr:open', onOpen)
    return () => window.removeEventListener('markr:open', onOpen)
  }, [])
  useEffect(() => {
    if (!open) return
    const back = document.activeElement as HTMLElement | null
    const root = document.getElementById('root')
    if (root) root.inert = true
    closeBtn.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('keydown', esc); if (root) root.inert = false; back?.focus?.() }
  }, [open])
  // Phones: keep the panel above the on-screen keyboard (the visual viewport shrinks, the layout one does not).
  const [keyboardH, setKeyboardH] = useState<number | null>(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!open || !vv) return
    const update = () => setKeyboardH(window.innerWidth < 1024 ? vv.height + vv.offsetTop : null)
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update) }
  }, [open])
  // A new question comes to the top of the thread, so its answer is read from the start.
  const lastId = last?.id
  useEffect(() => {
    if (!open || !lastId) return
    thread.current?.querySelector(`[data-turn="${lastId}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [open, lastId])
  useEffect(() => {
    if (busy) return
    try { sessionStorage.setItem(SAVED, JSON.stringify(turns.slice(-20))) } catch { /* storage full */ }
  }, [turns, busy])

  const patch = (id: number, p: Partial<Turn>) => setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...p } : t)))
  const add = (t: Omit<Turn, 'id' | 'tables'>) => {
    const id = Date.now()
    setTurns((all) => [...all, { tables: [], ...t, id }])
    setGuides(false)
    return id
  }
  const light = (task: GuideTask) => { setOpen(false); window.setTimeout(() => startGuide(task), 250) }
  // The steps stay in the chat as text; the page lights them up.
  const show = (task: GuideTask, q = task.label) => { add({ q, answer: stepsText(task), state: 'done', guide: task.id }); light(task) }

  const ask = async (q: string) => {
    if (busy) return
    const task = asksHow(q) ? matchTask(q, OWNER_TASKS) : null
    if (task) return show(task, q)
    // A how-to with no guide: say so, instead of letting the records answer it with nonsense.
    if (isHowQuestion(q)) return void add({ q, answer: 'I have no steps for that one. Here is everything I can show you.', state: 'done', list: true })
    const history: Msg[] = [
      ...turns.filter((t) => t.state === 'done').flatMap((t): Msg[] => [{ role: 'user', content: t.q }, { role: 'assistant', content: t.answer || 'Here are the records.' }]),
      { role: 'user', content: q },
    ]
    const id = add({ q, answer: '', state: 'reading' })
    const ctrl = new AbortController()
    abort.current = ctrl
    let raw = ''
    let header = false
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session) throw new Error('Sign in again')
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/markr-ai`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${data.session.access_token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ period: '30d', messages: history }),
      })
      if (!res.ok || !res.body || !res.headers.get('content-type')?.startsWith('text/plain')) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j.error ?? 'No answer came back. Try again.')
      }
      const reader = res.body.getReader()
      const dec = new TextDecoder()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        raw += dec.decode(value, { stream: true })
        // First line: the records from the database. Everything after it: the written summary.
        if (!header) {
          const nl = raw.indexOf('\n')
          if (nl < 0) continue
          header = true
          let tables: Table[] = []
          try { tables = (JSON.parse(raw.slice(0, nl)) as { tables?: Table[] }).tables ?? [] } catch { /* no records */ }
          raw = raw.slice(nl + 1)
          patch(id, { tables, state: 'writing' })
        }
        patch(id, { answer: raw })
      }
      if (!header) throw new Error('No answer came back. Try again.')
      patch(id, { state: 'done' })
    } catch (e) {
      if (ctrl.signal.aborted) return header ? patch(id, { state: 'done' }) : patch(id, { state: 'failed', error: 'Stopped' })
      const offline = e instanceof TypeError
      patch(id, { state: 'failed', error: offline ? 'No connection. Check the internet and try again.' : e instanceof Error ? e.message : 'No answer came back. Try again.' })
    }
  }
  const retry = (t: Turn) => { setTurns((all) => all.filter((x) => x.id !== t.id)); void ask(t.q) }
  const send = () => { const q = text.trim(); if (!q || busy) return; setText(''); void ask(q) }
  const reset = () => { abort.current?.abort(); setTurns([]); setGuides(false) }

  const sharePdf = async (t: Turn) => {
    setPdfBusy(true)
    try {
      const blob = await makePdf('markr. Intelligence', t.q, [
        ...(t.answer.trim() ? [{ kind: 'text' as const, text: plainText(t.answer) }] : []),
        ...t.tables.map((x) => ({ kind: 'table' as const, title: x.title, columns: x.columns, rows: x.rows })),
      ])
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
      await shareOrDownload(blob, `markr-${day}.pdf`, { title: 'markr. Intelligence' })
    } catch {
      patch(t.id, { error: 'Couldn’t make the PDF. Try again.' })
    } finally {
      setPdfBusy(false)
    }
  }

  const start = (
    <div className="flex flex-col gap-6">
      <section aria-label="Ask about the gym">
        <h3 className="mb-2 text-lg font-extrabold">Ask about the gym</h3>
        <div className="grid grid-cols-2 gap-2">
          {ASK.map(({ label, q, Icon: I, tone }) => (
            <button key={label} type="button" onClick={() => void ask(q)} className={`kit-tone-${tone} kit-card kit-openable flex min-h-28 flex-col justify-between gap-2 rounded-[var(--radius-lg)] p-4 text-left`}>
              <span className="text-base font-bold leading-5">{label}</span>
              <I size={32} weight="fill" className="kit-icon" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
      <section aria-label="Show me how">
        <h3 className="mb-2 text-lg font-extrabold">Show me how</h3>
        {guides ? <AllGuides onPick={show} /> : (
          <div className="flex flex-col gap-2">
            {SHOW.map((t) => (
              <button key={t.id} type="button" onClick={() => show(t)} className="kit-tone-ink kit-card kit-openable flex min-h-14 items-center gap-3 rounded-[var(--radius-lg)] px-4 text-left text-base font-bold">
                <HandPointing size={24} weight="fill" className="kit-icon shrink-0 text-accent" aria-hidden="true" />{t.label}
              </button>
            ))}
            <button type="button" onClick={() => setGuides(true)} className={btn('secondary', 'lg', 'w-full')}>All guides</button>
          </div>
        )}
      </section>
    </div>
  )

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open markr. Intelligence"
        className={`fixed bottom-[calc(max(env(safe-area-inset-bottom),1rem)+0.5rem)] right-4 z-40 grid size-12 max-[350px]:bottom-[calc(max(env(safe-area-inset-bottom),1rem)+5rem)] lg:size-14 place-items-center rounded-full bg-accent text-accent-foreground shadow-lg shadow-black/40 transition-transform duration-[var(--dur-fast)] hover:scale-105 active:scale-95 lg:bottom-6 lg:right-6 ${open ? 'pointer-events-none opacity-0' : ''}`}
      >
        <Sparkle size={26} weight="fill" aria-hidden="true" />
      </button>

      {open && createPortal(
        <>
          <div aria-hidden="true" onClick={() => setOpen(false)} className="sheet-scrim fixed inset-0 z-[60] bg-black/60" />
          <section
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label="markr. Intelligence"
            style={keyboardH ? { bottom: 'auto', height: `calc(${keyboardH}px - max(env(safe-area-inset-top), 0.75rem))` } : undefined}
            className="sheet fixed inset-x-0 bottom-0 top-[max(env(safe-area-inset-top),0.75rem)] z-[61] flex flex-col overflow-hidden rounded-t-[var(--radius-lg)] border border-b-0 bg-background lg:inset-x-auto lg:bottom-6 lg:right-6 lg:top-auto lg:h-[min(760px,calc(100dvh-3rem))] lg:w-[480px] lg:rounded-[var(--radius-lg)] lg:border-b"
          >
            <header onPointerDown={dragStart} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={dragEnd} className="relative flex touch-none items-center gap-1 border-b px-4 pb-2 pt-4 lg:touch-auto lg:pt-2">
              <span aria-hidden="true" className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-foreground/30 lg:hidden" />
              <h2 className="min-w-0 flex-1 truncate text-xl font-black">Ask markr.</h2>
              {turns.length > 0 && (
                <button type="button" onClick={reset} className={btn('secondary', 'md')}><ArrowCounterClockwise weight="bold" aria-hidden="true" />New chat</button>
              )}
              <button ref={closeBtn} type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid size-12 shrink-0 place-items-center rounded-full"><X size={20} weight="bold" aria-hidden="true" /></button>
            </header>

            <div ref={thread} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
              {turns.length === 0 ? start : (
                <ol className="flex flex-col gap-8" aria-label="Conversation">
                  {turns.map((t) => {
                    const task = t.guide ? OWNER_TASKS.find((x) => x.id === t.guide) : undefined
                    return (
                      <li key={t.id} data-turn={t.id} className="page-in flex scroll-mt-4 flex-col gap-4">
                        <p className="ml-auto max-w-[85%] break-words rounded-[var(--radius-lg)] bg-secondary px-4 py-3 text-base font-semibold">{t.q}</p>
                        {t.state === 'reading' && <p className="flex items-center gap-3 text-base text-muted-foreground"><Spinner size={24} label="" />Reading the gym’s records</p>}
                        {t.answer.trim() && <Written text={t.answer} />}
                        {t.tables.map((x) => <Records key={x.id} table={x} />)}
                        {t.list && <AllGuides onPick={show} />}
                        {t.error && <p role="alert" className="text-base text-[var(--danger)]">{t.error}</p>}
                        {t.state === 'failed' && <button type="button" disabled={busy} onClick={() => retry(t)} className={btn('secondary', 'lg', 'self-start')}>Try again</button>}
                        {t.state === 'done' && task && <button type="button" onClick={() => light(task)} className={btn('primary', 'lg', 'self-start')}><HandPointing weight="fill" aria-hidden="true" />Show me again</button>}
                        {t.state === 'done' && !task && !t.list && (
                          <div className="flex flex-wrap gap-2">
                            <a href={waShare(asText(t))} target="_blank" rel="noreferrer" className={btn('secondary', 'lg')}><WhatsappLogo weight="fill" aria-hidden="true" />WhatsApp</a>
                            <button type="button" disabled={pdfBusy} onClick={() => void sharePdf(t)} className={btn('secondary', 'lg')}><FilePdf weight="fill" aria-hidden="true" />{pdfBusy ? 'Making it' : 'PDF'}</button>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); send() }} className="border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="flex items-end gap-2 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-card p-1 pl-4 focus-within:border-foreground">
                <textarea
                  aria-label="Ask a question, or say what you want to do" placeholder={turns.length ? 'Ask something else' : 'Ask, or say what to do'}
                  rows={1} value={text} onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }}
                  className="max-h-32 min-w-0 flex-1 resize-none self-center bg-transparent py-2 text-base outline-none [field-sizing:content] placeholder:text-muted-foreground"
                />
                {busy
                  ? <button type="button" aria-label="Stop" onClick={() => abort.current?.abort()} className={btn('primary', 'icon')}><Stop size={20} weight="fill" aria-hidden="true" /></button>
                  : <button type="submit" aria-label="Send" disabled={!text.trim()} className={btn('primary', 'icon')}><ArrowUp size={20} weight="bold" aria-hidden="true" /></button>}
              </div>
            </form>
            <p className="sr-only" role="status">{last?.state === 'reading' ? 'Reading the gym’s records' : last?.state === 'done' ? 'Answer ready' : ''}</p>
          </section>
        </>,
        document.body,
      )}
    </>
  )
}
