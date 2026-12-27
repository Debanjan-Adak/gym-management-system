import { Plus } from '@phosphor-icons/react'
import { useContext, type ReactNode } from 'react'
import { Link } from 'react-router'
import { BackArrow, useBack } from '@/components/shared/BackButton'
import { SectionTabs } from '@/components/shared/SectionTabs'
import { ShellContext } from '@/components/shared/shell-context'
import { btn } from '@/components/shared/styles'
import { TitleBar } from '@/components/shared/TitleBar'
import { useWide } from '@/lib/useWide'
import { RoundButton, type RoundAction } from './RoundButton'

export type PageHeadProps = {
  title: string
  /** The + is the page's main action, so it is orange, and on a PC it carries its name. Round buttons on the right, same line as the title (add, filter, search). Two at most on a phone, none on a main tab: the layout puts its bell and the person's picture there. */
  actions?: RoundAction[]
  /** A CalendarButton, first of the round buttons, on a page where one date decides what it shows. */
  calendar?: ReactNode
  /** A person's picture, left of their name, on a page about that person. */
  face?: ReactNode
  /** One short fact under the title, on a page about a person. */
  note?: string
  /** Usually <Avatar name={...} path={...} />, or a Link around it. */
  avatar?: ReactNode
  /** A tab strip, on its own line under the title. */
  tabs?: ReactNode
  /** While loading, the actions are held as blank circles. The title is real. */
  loading?: boolean
}

/** The page's main action: orange, its name in full on a PC, a round + on a phone. */
function MainAction({ label, Icon, to, onClick }: RoundAction) {
  const cls = btn('primary', 'lg', 'kit-press max-lg:size-12 max-lg:px-0 max-lg:[&_svg]:size-6')
  const body = <><Icon weight="bold" aria-hidden="true" /><span className="max-lg:sr-only">{label}</span></>
  return to ? <Link to={to} onClick={onClick} className={cls}>{body}</Link> : <button type="button" onClick={onClick} className={cls}>{body}</button>
}

/**
 * The top of a page: a back arrow (not on a main tab), the title, round buttons right on the same line. A long title wraps; the
 * buttons stay put. On a phone the row stays at the top and the title shrinks as the page scrolls. Make it the first element
 * of the page, in a container as tall as the page. The row keeps room for the notification bell.
 *
 * @example
 * <PageHead title="Members" actions={[{ label: 'Add member', Icon: Plus, onClick: openAdd }]} />
 */
export function PageHead({ title, actions = [], calendar, face, note, avatar, tabs, loading }: PageHeadProps) {
  // One long word ("Registrations") would break in the middle beside two round buttons.
  const long = title.split(' ').some((w) => w.length > 11)
  const back = useBack()
  const sections = useContext(ShellContext)?.sections
  const wide = useWide()
  // Beside a back arrow the title is a size smaller on a phone, and a control such as the month goes on its own line.
  const size = back ? (title.length > 12 ? 'text-2xl lg:text-4xl' : 'text-3xl lg:text-4xl') : long ? 'text-3xl lg:text-4xl' : 'text-4xl'
  const under = !!back && !wide
  // A long word beside the calendar and the corner button needs a smaller size on the narrowest phones, or it breaks in two.
  const tight = !!calendar && title.length > 8
  return (
    <header className="max-lg:contents lg:mb-4 lg:flex lg:flex-col lg:gap-4">
      <TitleBar>
      <div className="title-row flex items-start gap-3 max-lg:pr-[var(--bell-room,0px)]">
        {back && <span className={`-mr-2 flex shrink-0 ${back === 'phone' ? 'lg:hidden' : ''}`}><BackArrow on={back} /></span>}
        {face && <span className="flex min-h-12 shrink-0 items-center">{face}</span>}
        <h1 className={`flex min-h-12 min-w-0 flex-1 flex-col justify-center break-words font-extrabold leading-none ${size} ${tight ? 'title-tight max-[359px]:text-xl' : ''}`}><span className="title-text">{title}</span>{note && <span className="title-note mt-1 text-base font-semibold leading-6 tracking-normal text-muted-foreground">{note}</span>}</h1>
        {(actions.length > 0 || calendar || (avatar && !under)) && (
          <div className="flex min-h-12 shrink-0 items-center gap-2">
            {calendar}
            {actions.map((a) => loading
              ? <span key={a.label} aria-hidden="true" className="skeleton size-12 rounded-full" />
              : a.Icon === Plus
                ? <MainAction key={a.label} {...a} />
                : <RoundButton key={a.label} {...a} className="kit-tone-ink kit-card" />)}
            {!under && avatar}
          </div>
        )}
      </div>
      </TitleBar>
      <p className="title-summary lg:hidden" />
      {sections && !wide && <SectionTabs sections={sections} />}
      {under && avatar && <div className="mb-4 flex">{avatar}</div>}
      {tabs && <div className="min-w-0 max-lg:mb-4">{tabs}</div>}
    </header>
  )
}
