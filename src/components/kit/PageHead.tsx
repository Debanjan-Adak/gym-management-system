import { Plus, X } from '@phosphor-icons/react'
import { useContext, type ReactNode } from 'react'
import { Link } from 'react-router'
import { BackArrow, useBack } from '@/components/shared/BackButton'
import { SectionTabs } from '@/components/shared/SectionTabs'
import { ShellContext } from '@/components/shared/shell-context'
import { btn } from '@/components/shared/styles'
import { TitleBar } from '@/components/shared/TitleBar'
import { useWide } from '@/lib/useWide'
import { RoundButton, type RoundAction } from './RoundButton'

/** A round button, or with `words` a pill that shows them; `danger` is the solid red one, its icon beside the words (the icon alone
 *  on the narrowest phones). */
type HeadAction = RoundAction & { words?: string; danger?: boolean }

function WordAction({ label, words, danger, Icon, onClick }: HeadAction) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={`ui-btn kit-press inline-flex h-12 min-w-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-base font-bold ${danger ? 'bg-[var(--status-bad)] px-3 min-[400px]:px-4 text-[var(--status-fg)] max-[359px]:size-11 max-[359px]:min-w-11 max-[359px]:px-0' : 'kit-tone-ink kit-card px-3 lg:px-6'}`}>
      {danger && <Icon size={20} weight="bold" aria-hidden="true" />}
      <span className={danger ? 'max-[359px]:sr-only' : ''}>{words}</span>
    </button>
  )
}

export type PageHeadProps = {
  title: string
  /** The + is the page's main action, so it is orange, and on a PC it carries its name. Round buttons on the right, same line as the title (add, filter, search). Two at most on a phone, none on a main tab: the layout puts its bell and the person's picture there. */
  actions?: HeadAction[]
  /** A CalendarButton, first of the round buttons, on a page where one date decides what it shows. */
  calendar?: ReactNode
  /** A "..." menu button, last of the round buttons. */
  menu?: ReactNode
  /** A person's picture, left of their name, on a page about that person. */
  face?: ReactNode
  /** One short fact under the title, on a page about a person. */
  note?: string
  /** Usually <Avatar name={...} path={...} />, or a Link around it. */
  avatar?: ReactNode
  /** A tab strip: under the title on a phone, right of it on a PC. */
  tabs?: ReactNode
  /** While loading, the actions are held as blank circles. The title is real. */
  loading?: boolean
  /** A mode on the page (rows being picked): an X takes the back arrow's place and the corner buttons make way. */
  cancel?: { label: string; onClick: () => void }
}

/** The page's main action: orange, its name in full on a PC, a round + on a phone. */
function MainAction({ label, Icon, to, onClick }: RoundAction) {
  const cls = btn('primary', 'lg', 'kit-press max-lg:size-12 max-lg:px-0 max-lg:[&_svg]:size-6')
  const body = <><Icon weight="bold" aria-hidden="true" /><span className="max-lg:sr-only">{label}</span></>
  return to ? <Link to={to} onClick={onClick} className={cls}>{body}</Link> : <button type="button" onClick={onClick} className={cls}>{body}</button>
}

/**
 * The top of a page: a back arrow (not on a main tab), the title, and on a phone its buttons right on the same line. On a PC the
 * tabs and buttons are at the right end of the title's own line. markr., the bell and the person's picture have nothing beside them, so a title with
 * controls stands on the line under theirs. A long title wraps; the buttons stay put. On a phone the row stays at the top and the title shrinks as the page scrolls. Make it the first element
 * of the page, in a container as tall as the page. The row keeps room for the notification bell.
 *
 * @example
 * <PageHead title="Members" actions={[{ label: 'Add member', Icon: Plus, onClick: openAdd }]} />
 */
export function PageHead({ title, actions = [], calendar, menu, face, note, avatar, tabs, loading, cancel }: PageHeadProps) {
  // One long word ("Registrations") would break in the middle beside two round buttons.
  const long = title.split(' ').some((w) => w.length > 11)
  const back = useBack()
  const shell = useContext(ShellContext)
  const sections = shell?.sections
  const wide = useWide()
  // Beside a back arrow the title is a size smaller on a phone, and a control such as the month goes on its own line.
  // Buttons with words, or a mode, take more of the row: a smaller title on narrow phones, and there the corner makes way too.
  const worded = actions.some((a) => a.words)
  const size = cancel || worded ? 'text-2xl lg:text-4xl max-[399px]:text-xl' : back ? (title.length > 13 || (long && actions.length > 0) ? 'text-2xl lg:text-4xl' : 'text-3xl lg:text-4xl max-[359px]:text-2xl') : long ? 'text-3xl lg:text-4xl' : 'text-4xl'
  const under = !!back && !wide
  // A long word beside the calendar and the corner button needs a smaller size on the narrowest phones, or it breaks in two.
  const tight = !!calendar && title.length > 8
  const buttons = (actions.length > 0 || calendar || menu) && (
    <>
      {calendar}
      {actions.map((a) => loading
        ? <span key={a.label} aria-hidden="true" className="skeleton size-12 rounded-full" />
        : a.words
          ? <WordAction key={a.label} {...a} />
          : a.Icon === Plus
          ? <MainAction key={a.label} {...a} />
          : <RoundButton key={a.label} {...a} className={`kit-tone-ink kit-card ${cancel ? 'max-[359px]:size-11' : ''}`} />)}
      {menu}
    </>
  )
  const controls = wide && !!(tabs || buttons || avatar)
  return (
    <header data-controls={controls ? '' : undefined} className="max-lg:contents lg:mb-4">
      <TitleBar>
      <div data-selecting={cancel ? '' : undefined} data-worded={worded ? '' : undefined} className={`title-row flex items-start gap-3 lg:flex-wrap ${cancel ? 'max-[399px]:gap-2' : worded ? 'min-[400px]:max-lg:pr-[var(--bell-room,0px)]' : 'max-lg:pr-[var(--bell-room,0px)]'}`}>
        {cancel && <span className="-mr-2 flex shrink-0"><button type="button" onClick={cancel.onClick} aria-label={cancel.label} title={cancel.label} className="-ml-3 grid size-12 shrink-0 place-items-center rounded-full hover:bg-foreground/10 max-[359px]:size-11"><X size={24} weight="bold" aria-hidden="true" /></button></span>}
        {!cancel && back && <span className={`-mr-2 flex shrink-0 ${back === 'phone' ? 'lg:hidden' : ''}`}><BackArrow on={back} /></span>}
        {face && <span className="flex min-h-12 shrink-0 items-center">{face}</span>}
        <h1 className={`flex min-h-12 min-w-0 flex-1 lg:flex-auto flex-col justify-center break-words font-extrabold leading-none ${size} ${tight ? 'title-tight max-[359px]:text-xl' : ''}`}><span className="title-text">{title}</span>{note && <span className="title-note mt-1 text-base font-semibold leading-6 tracking-normal text-muted-foreground">{note}</span>}</h1>
        {!wide && (buttons || (avatar && !under)) && (
          <div className="flex min-h-12 shrink-0 items-center gap-2">
            {buttons}
            {!under && avatar}
          </div>
        )}
        {controls && (
          <div className="ml-auto flex min-h-12 min-w-0 flex-wrap items-center justify-end gap-2 [&_nav]:mb-0">
            {tabs}
            {buttons}
            {avatar}
          </div>
        )}
      </div>
      </TitleBar>
      <p className="title-summary lg:hidden" />
      {sections && !wide && <SectionTabs sections={sections} />}
      {under && avatar && <div className="mb-4 flex">{avatar}</div>}
      {tabs && !wide && <div className="mb-4 min-w-0">{tabs}</div>}
    </header>
  )
}
