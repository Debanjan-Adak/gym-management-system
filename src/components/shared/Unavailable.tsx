import { troubleOf, UNAVAILABLE_TITLE } from '@/lib/trouble'
import { FullScreenMessage } from './FullScreenMessage'
import { primaryBtn } from './Field'
import { btn } from './styles'

const WORDS = {
  unavailable: [UNAVAILABLE_TITLE, 'Your records are safe.'],
  offline: ['No connection', 'Check your internet and try again.'],
  other: ["Couldn't load this", ''],
} as const

/** Why something did not load, and Try again. The one screen for a server that is down, a phone offline and any other failed load.
 *  `page` fills the screen; otherwise it is a card in the place of what did not load. */
export function Unavailable({ error, onRetry, page }: { error: unknown; onRetry: () => void; page?: boolean }) {
  const [title, line] = WORDS[troubleOf(error)]
  const body = (
    <>
      {line && <p className="text-base text-muted-foreground">{line}</p>}
      <button type="button" onClick={onRetry} className={page ? primaryBtn : `${btn('secondary', 'md')} self-start`}>Try again</button>
    </>
  )
  if (page) return <FullScreenMessage title={title}><div role="alert" className="flex flex-col gap-4">{body}</div></FullScreenMessage>
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-[var(--radius-lg)] border p-4">
      <p className="text-base font-semibold">{title}</p>
      {body}
    </div>
  )
}
