import * as React from 'react'
import { ArrowUp, Check, ChevronRight, Sparkles, Square } from 'lucide-react'

// Adapted from the "thinking prompt input" reference: a controlled conversation view with a composer.
// Changes: the Think toggle is optional (showThink), and answers render light formatting
// (heading lines, "- " bullets, numbered lines, **bold**) instead of bare paragraphs.

export type ThinkingStatus = 'idle' | 'thinking' | 'answering' | 'done'
export type ThinkingStep = { id: string; text: string; status?: 'active' | 'complete' }
export type ThinkingSubmitOptions = { think: boolean }
export type ThinkingPromptInputProps = {
  status?: ThinkingStatus
  prompt?: string
  steps?: ThinkingStep[]
  answer?: string
  elapsedSeconds?: number
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  think?: boolean
  defaultThink?: boolean
  onThinkChange?: (think: boolean) => void
  showThink?: boolean
  onSubmit?: (value: string, options: ThinkingSubmitOptions) => void
  onStop?: () => void
  placeholder?: string
  followUpPlaceholder?: string
  answerNote?: string
  /** Shown above the composer (e.g. quick prompts). */
  composerTop?: React.ReactNode
  /** Shown in the reply above the written answer (e.g. data tables). */
  answerTop?: React.ReactNode
  disabled?: boolean
  className?: string
}

const EMPTY_STEPS: ThinkingStep[] = []
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

/** **bold** inside a line. */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : part,
  )
}

/** One answer line: a heading, a bullet, a numbered step or a paragraph. */
function AnswerLine({ line, cursor }: { line: string; cursor: React.ReactNode }) {
  const t = line.trim()
  const bullet = t.match(/^[-*•]\s+(.*)$/)
  const numbered = t.match(/^(\d+)[.)]\s+(.*)$/)
  const heading = !bullet && !numbered && (/^\*\*[^*]+\*\*:?$/.test(t) || (/:$/.test(t) && t.length < 60) || /^#{1,4}\s/.test(t))
  if (heading) return <p className="pt-1 font-semibold">{inline(t.replace(/^#{1,4}\s*/, ''))}{cursor}</p>
  if (bullet) return <p className="relative pl-4 before:absolute before:left-0.5 before:top-[0.7em] before:size-1.5 before:rounded-full before:bg-current before:opacity-60">{inline(bullet[1])}{cursor}</p>
  if (numbered) return <p className="relative pl-5"><span className="absolute left-0 tabular-nums text-muted-foreground">{numbered[1]}.</span>{inline(numbered[2])}{cursor}</p>
  return <p>{inline(t)}{cursor}</p>
}

/** Controlled conversation UI. Supply public progress summaries and your own response stream. */
export function ThinkingPromptInput({
  status = 'idle',
  prompt = '',
  steps = EMPTY_STEPS,
  answer = '',
  elapsedSeconds = 0,
  value,
  defaultValue = '',
  onValueChange,
  think,
  defaultThink = true,
  onThinkChange,
  showThink = true,
  onSubmit,
  onStop,
  placeholder = 'Ask anything',
  followUpPlaceholder = 'Ask a follow-up',
  answerNote,
  composerTop,
  answerTop,
  disabled = false,
  className = '',
}: ThinkingPromptInputProps) {
  const [draft, setDraft] = React.useState(defaultValue)
  const [localThink, setLocalThink] = React.useState(defaultThink)
  const [expanded, setExpanded] = React.useState(false)
  const [reduced, setReduced] = React.useState(true)
  const transcript = React.useRef<HTMLDivElement | null>(null)
  const transcriptBody = React.useRef<HTMLDivElement | null>(null)
  const textarea = React.useRef<HTMLTextAreaElement | null>(null)
  const question = React.useRef<HTMLDivElement | null>(null)
  const shimmer = React.useRef<HTMLSpanElement | null>(null)
  const inputRect = React.useRef<DOMRect | null>(null)
  const previousTurn = React.useRef({ status, prompt })
  const regionId = React.useId()
  const inputValue = value ?? draft
  const thinkingEnabled = think ?? localThink
  const busy = status === 'thinking' || status === 'answering'
  const open = status === 'thinking' || expanded
  const seconds = Number.isFinite(elapsedSeconds) ? Math.max(0, Math.round(elapsedSeconds)) : 0
  const inputPlaceholder = status === 'idle' ? placeholder : followUpPlaceholder
  const paragraphs = answer.split('\n').filter((l) => l.trim())
  const lastBoundary = [...answer.matchAll(/[.!?](?=\s|$)|\n/g)].at(-1)
  const completeAnswer = status === 'done' ? answer : answer.slice(0, lastBoundary ? (lastBoundary.index ?? 0) + 1 : 0).trim()

  function scrollToLatest() {
    const panel = transcript.current
    if (panel) panel.scrollTop = panel.scrollHeight
  }

  React.useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  React.useEffect(() => {
    if (status === 'thinking' || status === 'idle') setExpanded(false)
  }, [status])

  // The question bubble flies from the composer into the transcript.
  React.useLayoutEffect(() => {
    const previous = previousTurn.current
    previousTurn.current = { status, prompt }
    const newTurn = status !== 'idle' && (previous.status === 'idle' || previous.prompt !== prompt || (previous.status === 'done' && busy))
    const from = inputRect.current
    const bubble = question.current
    const panel = transcript.current
    if (!newTurn || !from || !bubble || !panel || reduced) return
    let disposed = false
    let animation: Animation | null = null
    queueMicrotask(() => {
      if (disposed || typeof bubble.animate !== 'function') return
      const to = bubble.getBoundingClientRect()
      if (!to.width || !to.height) return
      panel.style.overflow = 'visible'
      animation = bubble.animate([
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
        { transform: 'translate(0px, 0px) scale(1, 1)' },
      ], { duration: 560, easing: EASE })
      animation.onfinish = () => { panel.style.overflow = ''; scrollToLatest() }
    })
    return () => { disposed = true; animation?.cancel(); panel.style.overflow = '' }
  }, [status, prompt, busy, reduced])

  // Only the composer grows for multiline drafts; the transcript remains above it.
  React.useLayoutEffect(() => {
    const input = textarea.current
    if (!input) return
    let disposed = false
    let animation: Animation | null = null
    queueMicrotask(() => {
      if (disposed) return
      const before = input.getBoundingClientRect().height
      input.style.height = 'auto'
      const height = Math.max(showThink ? 64 : 24, Math.min(input.scrollHeight, 120))
      input.style.height = `${height}px`
      if (!reduced && Math.abs(before - height) > 1 && typeof input.animate === 'function') {
        animation = input.animate([{ height: `${before}px` }, { height: `${height}px` }], { duration: 200, easing: EASE })
      }
      const rect = input.getBoundingClientRect()
      const style = getComputedStyle(input)
      const left = Number.parseFloat(style.paddingLeft)
      const top = Number.parseFloat(style.paddingTop)
      inputRect.current = new DOMRect(rect.left + left, rect.top + top, rect.width - left - Number.parseFloat(style.paddingRight), height - top - Number.parseFloat(style.paddingBottom))
    })
    return () => { disposed = true; animation?.cancel() }
  }, [inputValue, reduced, showThink])

  React.useLayoutEffect(() => {
    const panel = transcript.current
    const body = transcriptBody.current
    if (!panel || !body) return
    let disposed = false
    const scrollToBottom = () => { if (!disposed) scrollToLatest() }
    queueMicrotask(scrollToBottom)
    const observer = new ResizeObserver(scrollToBottom)
    observer.observe(body)
    observer.observe(panel)
    return () => { disposed = true; observer.disconnect() }
  }, [status, prompt, steps, answer, answerNote, open])

  React.useEffect(() => {
    const element = shimmer.current
    if (status !== 'thinking' || reduced || !element) return
    let disposed = false
    let animation: Animation | null = null
    queueMicrotask(() => {
      if (disposed || typeof element.animate !== 'function') return
      animation = element.animate([{ backgroundPosition: '100% 0' }, { backgroundPosition: '0% 0' }], { duration: 1800, iterations: Infinity, easing: 'linear' })
    })
    return () => { disposed = true; animation?.cancel() }
  }, [status, reduced])

  React.useLayoutEffect(() => {
    const body = transcriptBody.current
    if (!body || !open || reduced) return
    let disposed = false
    const animations: Animation[] = []
    queueMicrotask(() => {
      if (disposed) return
      body.querySelectorAll('[data-step]').forEach((row, index) => {
        if (!(row instanceof HTMLElement) || row.dataset.entered || typeof row.animate !== 'function') return
        row.dataset.entered = 'true'
        animations.push(row.animate([
          { opacity: 0, transform: 'translateY(10px)' },
          { opacity: 1, transform: 'translateY(0px)' },
        ], { duration: 420, delay: index * 45, easing: EASE, fill: 'backwards' }))
      })
    })
    return () => { disposed = true; animations.forEach((a) => a.cancel()) }
  }, [status, steps, open, reduced])

  function changeValue(next: string) {
    if (value === undefined) setDraft(next)
    onValueChange?.(next)
  }

  function submit() {
    const message = inputValue.trim()
    if (!message || busy || disabled || !onSubmit) return
    onSubmit(message, { think: thinkingEnabled })
    changeValue('')
  }

  const cursor = <span data-cursor aria-hidden="true" className="ml-1 inline-block h-3.5 w-1 translate-y-0.5 rounded-full bg-accent motion-safe:animate-pulse" />

  return (
    <div data-slot="thinking-prompt-input" data-state={status} className={`flex h-full min-h-0 w-full flex-col text-foreground ${className}`}>
      {status !== 'idle' && (
        <div ref={transcript} data-transcript role="region" aria-label="Conversation" tabIndex={0} className="mb-4 min-h-0 flex-1 overflow-y-auto rounded-lg outline-none [overflow-anchor:none] focus-visible:ring-2 focus-visible:ring-ring">
          <div ref={transcriptBody} className="space-y-5 px-1 py-1">
            <div ref={question} data-question className="ml-auto w-fit max-w-[94%] origin-top-left rounded-2xl rounded-br-sm bg-muted px-3.5 py-2.5 text-sm leading-5 text-foreground">
              <p className="break-words">{prompt}</p>
            </div>
            <div data-assistant className="min-w-0">
              {(steps.length > 0 || status === 'thinking') && (
                <>
                  <button
                    type="button"
                    data-thought-toggle
                    aria-expanded={open}
                    aria-controls={regionId}
                    disabled={status === 'thinking'}
                    onClick={() => setExpanded(!expanded)}
                    className={`flex max-w-full items-center gap-2 rounded-full text-xs outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring ${status === 'thinking' ? 'h-7 w-full text-muted-foreground' : 'min-h-11 border border-border bg-muted/60 px-3.5 text-muted-foreground hover:bg-muted hover:text-foreground'}`}
                  >
                    <Sparkles className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
                    {status === 'thinking' ? (
                      <span ref={shimmer} data-shimmer className={reduced ? 'text-muted-foreground' : 'bg-[linear-gradient(90deg,var(--color-muted-foreground)_0%,var(--color-muted-foreground)_42%,var(--color-foreground)_50%,var(--color-muted-foreground)_58%,var(--color-muted-foreground)_100%)] bg-[length:250%_100%] bg-clip-text text-transparent'}>Reading your figures</span>
                    ) : <span>Took {seconds}s</span>}
                    {status === 'thinking' ? <span className="ml-auto font-mono text-[11px] tabular-nums text-muted-foreground">{seconds}s</span> : <ChevronRight className={`size-3.5 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} aria-hidden="true" />}
                  </button>
                  <div id={regionId} data-reasoning hidden={!open} className="pt-3">
                    <ol className="relative ml-[7px] border-l border-border pl-5">
                      {steps.map((step) => (
                        <li key={step.id} data-step={step.id} className="relative flex min-h-9 items-center gap-3 py-2 text-xs leading-5">
                          <span className="absolute -left-[26px] flex size-[11px] items-center justify-center rounded-full bg-background ring-4 ring-background">
                            {step.status === 'complete' ? <Check className="size-3 text-foreground" aria-label="Complete" /> : <span className="size-1.5 rounded-full bg-accent motion-safe:animate-pulse" aria-label="In progress" />}
                          </span>
                          <span className={step.status === 'active' ? 'text-foreground' : 'text-muted-foreground'}>{step.text}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </>
              )}
              {answerTop}
              {(status === 'answering' || status === 'done') && (
                <div data-answer role="region" aria-label="AI summary" aria-live="off" className="relative mt-4 space-y-2 break-words rounded-[var(--radius-md)] border border-dashed border-border py-3 pl-9 pr-3 text-sm leading-6 text-foreground">
                  <Sparkles className="absolute left-3 top-4 size-3.5 text-accent" aria-hidden="true" />
                  {paragraphs.map((p, i) => (
                    <AnswerLine key={i} line={p} cursor={status === 'answering' && i === paragraphs.length - 1 ? cursor : null} />
                  ))}
                  {status === 'answering' && paragraphs.length === 0 && cursor}
                  {answerNote && status === 'done' && <p className="text-[11px] leading-4 text-muted-foreground">{answerNote}</p>}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {composerTop}
      <form
        data-composer
        className={`group relative mt-auto shrink-0 border border-border bg-card shadow-lg shadow-black/20 transition-[border-color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease-out)] hover:border-foreground/30 focus-within:border-foreground/50 focus-within:shadow-black/30 ${showThink ? 'rounded-3xl p-4' : 'flex items-end gap-2 rounded-[1.5rem] py-1.5 pl-4 pr-1.5'}`}
        onSubmit={(event) => { event.preventDefault(); submit() }}
        onClick={(event) => { if (event.target === event.currentTarget) textarea.current?.focus() }}
      >
        <textarea
          ref={textarea}
          aria-label={inputPlaceholder}
          placeholder={inputPlaceholder}
          value={inputValue}
          disabled={disabled}
          rows={showThink ? 2 : 1}
          onChange={(event) => changeValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              submit()
            }
          }}
          className={`block w-full resize-none bg-transparent text-base leading-6 text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-50 ${showThink ? 'h-16 min-h-16 p-1' : 'min-h-6 flex-1 self-center py-2.5'}`}
        />
        <div className={showThink ? 'mt-3 flex items-center justify-between' : 'shrink-0'}>
          {showThink && (
            <button
              type="button"
              aria-pressed={thinkingEnabled}
              disabled={disabled || busy}
              onClick={() => {
                if (think === undefined) setLocalThink(!thinkingEnabled)
                onThinkChange?.(!thinkingEnabled)
              }}
              className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${thinkingEnabled ? 'border-primary/15 bg-primary/5 text-foreground' : 'border-border bg-card text-muted-foreground'}`}
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              Think
              {thinkingEnabled && <Check className="size-3" aria-hidden="true" />}
            </button>
          )}
          <button
            type={busy ? 'button' : 'submit'}
            data-stop={busy ? '' : undefined}
            aria-label={busy ? 'Stop' : 'Send'}
            onClick={busy ? (event) => { event.preventDefault(); onStop?.() } : undefined}
            disabled={disabled || (busy ? !onStop : !inputValue.trim() || !onSubmit)}
            className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground outline-none transition-[opacity,transform] duration-[var(--dur-fast)] hover:brightness-110 active:scale-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-30"
          >
            <span aria-hidden="true" className={`absolute inset-0 flex items-center justify-center transition-[opacity,scale] duration-[var(--dur-fast)] motion-reduce:transition-none ${busy ? 'scale-75 opacity-0' : 'scale-100 opacity-100'}`}><ArrowUp className="size-5" strokeWidth={2.25} /></span>
            <span aria-hidden="true" className={`absolute inset-0 flex items-center justify-center transition-[opacity,scale] duration-[var(--dur-fast)] motion-reduce:transition-none ${busy ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`}><Square className="size-3.5 fill-current" /></span>
          </button>
        </div>
      </form>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{status === 'thinking' ? `Thinking. ${steps.at(-1)?.text ?? ''}` : completeAnswer}</div>
    </div>
  )
}
