import { CaretRight, Compass, PaperPlaneRight } from '@phosphor-icons/react'
import { useState } from 'react'
import { Sheet } from '@/components/shared/Sheet'
import { useYogaOnly } from '../api'
import { GUIDE_TASKS, matchTask, type GuideTask } from './tasks'
import { useGuide } from './store'

type Line = { from: 'me' | 'bot'; text: string }

/** The member's helper. Say what you want to do and it shows you, step by step, by lighting up the buttons to tap. */
export function GuideChat() {
  const yoga = useYogaOnly()
  const tasks = yoga ? GUIDE_TASKS.filter((t) => !t.gymOnly) : GUIDE_TASKS
  const start = useGuide((s) => s.start)
  const active = useGuide((s) => !!s.task)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [lines, setLines] = useState<Line[]>([])

  const run = (t: GuideTask, said?: string) => {
    setLines((l) => [...l, { from: 'me', text: said ?? t.label }, { from: 'bot', text: `Okay. I will light up what to tap.` }])
    setOpen(false)
    window.setTimeout(() => start(t), 250)
  }
  const send = (e: React.FormEvent) => {
    e.preventDefault()
    const said = text.trim()
    if (!said) return
    setText('')
    const t = matchTask(said, tasks)
    if (t) return run(t, said)
    setLines((l) => [...l, { from: 'me', text: said }, { from: 'bot', text: 'I can show you how to do these. Pick one.' }])
  }

  return (
    <>
      {!active && (
        <button
          type="button"
          aria-label="Guide me"
          onClick={() => setOpen(true)}
          className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom)+0.75rem)] right-4 z-40 grid size-14 place-items-center rounded-full bg-accent text-accent-foreground shadow-lg shadow-black/40 transition-transform duration-200 hover:scale-105 active:scale-95 lg:bottom-6 lg:right-6"
        >
          <Compass size={28} weight="fill" aria-hidden="true" />
        </button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Guide me">
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
              <Compass size={22} weight="fill" aria-hidden="true" />
            </span>
            <div className="rounded-2xl rounded-tl-md bg-secondary px-4 py-3">
              <p className="font-semibold">What do you want to do?</p>
              <p className="mt-0.5 text-sm text-muted-foreground">Pick one, or type it. I light up what to tap, one step at a time.</p>
            </div>
          </div>
          {lines.slice(-4).map((l, i) => (
            <p key={i} className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${l.from === 'me' ? 'self-end rounded-br-md bg-accent text-accent-foreground' : 'self-start rounded-bl-md bg-secondary'}`}>{l.text}</p>
          ))}
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {tasks.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => run(t)} className="flex min-h-12 w-full items-center justify-between gap-2 rounded-full border bg-card px-5 text-left text-sm font-medium transition-colors hover:bg-foreground/10">
                  {t.label}
                  <CaretRight size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={send} className="flex items-center gap-2 border-t pt-4">
            <input
              aria-label="Say what you want to do"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="For example: when does my plan end"
              maxLength={120}
              className="h-12 min-w-0 flex-1 rounded-full border bg-background px-5 text-base focus:border-foreground"
            />
            <button type="submit" aria-label="Send" className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
              <PaperPlaneRight size={22} weight="fill" aria-hidden="true" />
            </button>
          </form>
        </div>
      </Sheet>
    </>
  )
}
