import { ArrowCounterClockwise, FilePdf, Sparkle, X } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { ThinkingPromptInput, type ThinkingStatus, type ThinkingStep } from '@/components/ui/thinking-prompt-input'
import { makePdf, plainText } from '@/lib/pdf'
import { shareOrDownload } from '@/lib/share'
import { supabase } from '@/lib/supabase/client'
import { useGuide } from '@/features/member/guide/store'
import { asksHow, isHowQuestion, matchTask, OWNER_TASKS, type GuideTask } from '@/features/member/guide/tasks'

// markr. Intelligence for the owner: a floating button on every owner page opens a chat about the gym's own figures.
// The markr-ai Edge Function reads the figures for the chosen period and streams the answer back. Not saved (for now):
// the conversation lives until the page reloads or "New chat".

type Period = '30d' | '90d' | '6m' | '1y'
const PERIODS: { id: Period; label: string; short: string; prompt: string }[] = [
  { id: '30d', label: 'Last 30 days', short: '30d', prompt: 'Analyse the last 30 days' },
  { id: '90d', label: 'Last 90 days', short: '90d', prompt: 'Analyse the last 90 days' },
  { id: '6m', label: 'Last 6 months', short: '6m', prompt: 'Analyse the last 6 months' },
  { id: '1y', label: 'Last year', short: '1y', prompt: 'Analyse the last year' },
]
type Msg = { role: 'user' | 'assistant'; content: string }
const SUGGESTIONS = ['Memberships ending soon', 'Unpaid dues', 'Who stopped coming']
type Table = { id: string; title: string; columns: string[]; rows: (string | number | null)[][]; total: number }

/** The steps of a guide as written text, so the chat keeps them after the highlights are gone. */
const stepsText = (t: GuideTask) => `**${t.label}**\n\n${t.steps.map((s, i) => `${i + 1}. ${s.text}`).join('\n')}\n\n${t.done}`

// The conversation is kept for the browser tab (sessionStorage), so a reload or a guide does not lose it.
const SAVED = 'markr-chat'
type Saved = { prompt: string; answer: string; tables: Table[]; history: Msg[] }
const loadSaved = (): Saved | null => { try { return JSON.parse(sessionStorage.getItem(SAVED) ?? 'null') as Saved | null } catch { return null } }

/** The rows the database returned, as they are (the AI only summarises them). */
function DataTables({ tables }: { tables: Table[] }) {
  if (tables.length === 0) return null
  return (
    <div className="mt-3 flex flex-col gap-3">
      {tables.map((t) => (
        <section key={t.id} aria-label={t.title} className="overflow-hidden rounded-[var(--radius-md)] border">
          <h3 className="border-b bg-[var(--surface-2)] px-3 py-2 text-sm font-semibold">{t.title}</h3>
          {t.rows.length === 0 ? (
            <p className="px-3 py-3 text-sm text-muted-foreground">Nothing found</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="bg-background">
                  <tr>{t.columns.map((c) => <th key={c} scope="col" className="whitespace-nowrap border-b px-3 py-2 font-semibold text-muted-foreground">{c}</th>)}</tr>
                </thead>
                <tbody>
                  {t.rows.map((row, i) => (
                    <tr key={i} className="border-b border-border/60 last:border-0">
                      {row.map((cell, j) => <td key={j} className={`px-3 py-2 ${j === 0 ? 'font-medium' : ''} ${String(cell ?? '').length > 28 ? 'min-w-48' : 'whitespace-nowrap'}`}>{cell ?? '–'}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {t.total > t.rows.length && <p className="border-t px-3 py-2 text-xs text-muted-foreground">Showing {t.rows.length} of {t.total}</p>}
        </section>
      ))}
    </div>
  )
}

/** Opens the chat from anywhere (e.g. the Overview tile). */
export const openMarkr = () => window.dispatchEvent(new Event('markr:open'))

export function MarkrChat() {
  const [open, setOpen] = useState(false)
  const period: Period = '30d'
  const saved = useRef(loadSaved()).current
  const [status, setStatus] = useState<ThinkingStatus>(saved?.answer ? 'done' : 'idle')
  const [prompt, setPrompt] = useState(saved?.prompt ?? '')
  const [answer, setAnswer] = useState(saved?.answer ?? '')
  const [steps, setSteps] = useState<ThinkingStep[]>([])
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [tables, setTables] = useState<Table[]>(saved?.tables ?? [])
  const history = useRef<Msg[]>(saved?.history ?? [])
  const lastQuestion = useRef<string | null>(null)
  const abort = useRef<AbortController | null>(null)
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
    closeBtn.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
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
  // Seconds counter while it works.
  useEffect(() => {
    if (status !== 'thinking' && status !== 'answering') return
    const started = Date.now() - elapsed * 1000
    const t = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 250)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  const startGuide = useGuide((g) => g.start)
  const [noMatch, setNoMatch] = useState(false)
  // Keep a guide's steps in the chat as text, then light them up on the page.
  const showTask = (task: GuideTask, text: string) => {
    const written = stepsText(task)
    history.current = [...history.current, { role: 'user', content: text }, { role: 'assistant', content: written }]
    setError(null); setNoMatch(false); setPrompt(text); setTables([]); setSteps([]); setAnswer(written); setStatus('done')
    setOpen(false); window.setTimeout(() => startGuide(task), 250)
  }
  const ask = useCallback(async (text: string, p: Period = period) => {
    // "How do I make a bill?": light up the buttons instead of sending it to the figures.
    const task = asksHow(text) ? matchTask(text, OWNER_TASKS) : null
    setNoMatch(false)
    if (task) { showTask(task, text); return }
    if (isHowQuestion(text)) {
      // A how-to I have no steps for: say so, instead of letting the figures answer it with nonsense.
      setError(null); setPrompt(text); setTables([]); setSteps([]); setStatus('done')
      setAnswer("I don't have steps for that exact thing. Pick the closest one and I will light up where to tap.")
      setNoMatch(true)
      return
    }
    const label = PERIODS.find((x) => x.id === p)!.label.toLowerCase()
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setError(null)
    setPrompt(text)
    lastQuestion.current = text
    setAnswer('')
    setTables([])
    setElapsed(0)
    setSteps([{ id: 'read', text: `Reading the gym's figures for the ${label}`, status: 'active' }])
    setStatus('thinking')
    history.current = [...history.current, { role: 'user', content: text }]
    let got = ''
    let raw = ''
    let header = false
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session) throw new Error('Sign in again')
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/markr-ai`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${data.session.access_token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ period: p, messages: history.current }),
      })
      if (!res.ok || !res.body || !res.headers.get('content-type')?.startsWith('text/plain')) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j.error ?? 'markr. Intelligence could not answer. Try again.')
      }
      const reader = res.body.getReader()
      const dec = new TextDecoder()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        raw += dec.decode(value, { stream: true })
        // First line: the tables from the database. Everything after it: the written summary.
        if (!header) {
          const nl = raw.indexOf('\n')
          if (nl < 0) continue
          header = true
          try { setTables((JSON.parse(raw.slice(0, nl)) as { tables: Table[] }).tables ?? []) } catch { /* no tables */ }
          raw = raw.slice(nl + 1)
          setSteps([
            { id: 'read', text: `Looked up the gym's records for the ${label}`, status: 'complete' },
            { id: 'write', text: 'Summarising', status: 'complete' },
          ])
          setStatus('answering')
        }
        got = raw
        setAnswer(got)
      }
      if (!header) throw new Error('markr. Intelligence could not answer. Try again.')
      history.current = [...history.current, { role: 'assistant', content: got || 'Here are the records.' }]
      setStatus('done')
    } catch (e) {
      if (ctrl.signal.aborted) {
        if (header) history.current = [...history.current, { role: 'assistant', content: got || 'Here are the records.' }]
        setStatus(header ? 'done' : 'idle')
        return
      }
      history.current = history.current.slice(0, -1) // the question was not answered
      setError(e instanceof Error ? e.message : 'markr. Intelligence could not answer. Try again.')
      setStatus(header ? 'done' : 'idle')
    }
  }, [period])

  // Save the finished conversation.
  useEffect(() => {
    if (status !== 'done') return
    try { sessionStorage.setItem(SAVED, JSON.stringify({ prompt, answer, tables, history: history.current } satisfies Saved)) } catch { /* storage full */ }
  }, [status, prompt, answer, tables])

  const reset = () => {
    abort.current?.abort()
    history.current = []
    sessionStorage.removeItem(SAVED)
    setStatus('idle'); setPrompt(''); setAnswer(''); setSteps([]); setTables([]); setError(null)
  }


  // The last answer as a PDF: the share sheet on phones (WhatsApp and the rest), a download elsewhere.
  const [pdfBusy, setPdfBusy] = useState(false)
  const sharePdf = async () => {
    setPdfBusy(true)
    try {
      const label = PERIODS.find((x) => x.id === period)!.label
      const blob = await makePdf('markr. Intelligence', `${prompt} · ${label}`, [
        ...(answer.trim() ? [{ kind: 'text' as const, text: plainText(answer) }] : []),
        ...tables.map((t) => ({ kind: 'table' as const, title: t.title, columns: t.columns, rows: t.rows })),
      ])
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
      await shareOrDownload(blob, `markr-${day}.pdf`, { title: 'markr. Intelligence' })
    } catch {
      setError('Couldn’t make the PDF. Try again.')
    } finally {
      setPdfBusy(false)
    }
  }
  const chips = (
    <div className="mb-3 flex flex-col gap-2">
      {error && (
        <p role="alert" className="flex items-center gap-2 text-sm text-[var(--danger)]">
          <span className="min-w-0 flex-1">{error}</span>
          {lastQuestion.current && <button type="button" onClick={() => void ask(lastQuestion.current!)} className="min-h-11 shrink-0 rounded-full border px-3 font-semibold text-foreground hover:bg-foreground/10">Try again</button>}
        </p>
      )}
      {noMatch && status === 'done' && (
        <div className="flex max-h-52 flex-wrap gap-2 overflow-y-auto">
          {OWNER_TASKS.map((t) => (
            <button key={t.id} type="button" onClick={() => showTask(t, t.label)} className="min-h-11 rounded-full border border-accent px-3.5 text-sm font-medium hover:bg-foreground/10">{t.label}</button>
          ))}
        </div>
      )}
      {status === 'idle' && (
        <div className="flex flex-wrap gap-2">
          {OWNER_TASKS.slice(0, 5).map((t) => (
            <button key={t.id} type="button" onClick={() => showTask(t, t.label)} className="min-h-11 rounded-full border border-accent px-3.5 text-sm font-medium hover:bg-foreground/10">{t.label}</button>
          ))}
          {SUGGESTIONS.map((q) => (
            <button key={q} type="button" onClick={() => void ask(q)} className="min-h-11 rounded-full bg-[var(--surface-2)] px-3.5 text-sm hover:bg-foreground/10">{q}</button>
          ))}
        </div>
      )}
    </div>
  )

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open markr. Intelligence"
        className={`fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom)+0.75rem)] right-4 z-40 grid size-14 place-items-center rounded-full bg-accent text-accent-foreground shadow-lg shadow-black/40 transition-transform duration-200 hover:scale-105 active:scale-95 lg:bottom-6 lg:right-6 ${open ? 'pointer-events-none opacity-0' : ''}`}
      >
        <Sparkle size={26} weight="fill" aria-hidden="true" />
      </button>

      {open && createPortal(
        <>
          <div aria-hidden="true" onClick={() => setOpen(false)} className="fixed inset-0 z-[60]" />
          <section
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label="markr. Intelligence"
            style={keyboardH ? { bottom: 'auto', height: `calc(${keyboardH}px - max(env(safe-area-inset-top), 0.75rem))` } : undefined}
            className="sheet fixed inset-x-0 bottom-0 top-[max(env(safe-area-inset-top),0.75rem)] z-[61] flex flex-col rounded-t-[var(--radius-lg)] border border-b-0 bg-background lg:inset-x-auto lg:bottom-6 lg:right-6 lg:top-auto lg:h-[min(760px,calc(100dvh-3rem))] lg:w-[440px] lg:rounded-[var(--radius-lg)] lg:border-b"
          >
            <header onPointerDown={dragStart} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={dragEnd} className="relative flex touch-none items-center gap-2 border-b px-4 pb-2 pt-4 lg:touch-auto lg:pt-2">
              <span aria-hidden="true" className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-foreground/25 lg:hidden" />
              <Sparkle size={20} weight="fill" className="text-accent" aria-hidden="true" />
              <h2 className="min-w-0 flex-1 truncate text-lg font-black">markr. Intelligence</h2>
              {status === 'done' && (answer.trim() || tables.length > 0) && (
                <button type="button" onClick={() => void sharePdf()} disabled={pdfBusy} aria-label="Share as PDF" className="grid size-11 place-items-center rounded-full hover:bg-foreground/10 disabled:opacity-50">
                  <FilePdf size={20} aria-hidden="true" />
                </button>
              )}
              {status !== 'idle' && (
                <button type="button" onClick={reset} aria-label="New chat" className="grid size-11 place-items-center rounded-full hover:bg-foreground/10">
                  <ArrowCounterClockwise size={20} aria-hidden="true" />
                </button>
              )}
              <button ref={closeBtn} type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid size-11 place-items-center rounded-full hover:bg-foreground/10">
                <X size={20} weight="bold" aria-hidden="true" />
              </button>
            </header>
            <div className="flex min-h-0 flex-1 flex-col p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {status === 'idle' && (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                  <Sparkle size={40} weight="fill" className="text-accent" aria-hidden="true" />
                  <p className="text-2xl font-black">How is the gym doing?</p>
                </div>
              )}
              {/* Idle: just the quick prompts and the input under the greeting. Talking: the conversation fills the panel. */}
              <div className={status === 'idle' ? 'shrink-0' : 'flex min-h-0 flex-1 flex-col'}>
                <ThinkingPromptInput
                  status={status}
                  prompt={prompt}
                  steps={steps}
                  answer={answer}
                  elapsedSeconds={elapsed}
                  showThink={false}
                  onSubmit={(text) => void ask(text)}
                  onStop={() => abort.current?.abort()}
                  placeholder="Ask, or say what to do: make a bill…"
                  followUpPlaceholder="Ask a follow-up"
                  composerTop={chips}
                  answerTop={<DataTables tables={tables} />}
                />
              </div>
            </div>
          </section>
        </>,
        document.body,
      )}
    </>
  )
}
