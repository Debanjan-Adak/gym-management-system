import { ArrowLeft } from '@phosphor-icons/react'
import { useContext } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { titleFor } from '@/app/page-titles'
import type { Tab } from './BottomTabs'
import { backTarget, useNavTrail } from './navTrail'
import { ShellContext } from './shell-context'
import { StaleLine } from './StaleLine'
import { TitleBar } from './TitleBar'

/** Whether the page has a Back: not on a main tab, nor outside the signed-in app. On PC the side rail covers the main pages,
 *  so Back shows only on detail pages (/role/page/id and deeper), which the rail cannot reach. */
export function useBack(): false | 'phone' | 'detail' {
  const { pathname } = useLocation()
  const shell = useContext(ShellContext)
  if (!shell || shell.tabs.some((t) => t.to === pathname)) return false
  return pathname.split('/').filter(Boolean).length > 2 ? 'detail' : 'phone'
}

/** The arrow at the left of a page's title. Goes to the page right before this one in the same tab's trail, else one level
 *  up (rule in navTrail.ts). */
export function BackArrow({ on }: { on: 'phone' | 'detail' }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => {
        const to = backTarget(pathname)
        if (to) navigate(to)
      }}
      aria-label="Back"
      title="Back"
      className={`-ml-3 grid size-12 shrink-0 place-items-center rounded-full transition-colors duration-[var(--dur-fast)] hover:bg-foreground/10 ${on === 'detail' ? '' : 'lg:hidden'}`}
    >
      <ArrowLeft size={24} weight="bold" aria-hidden="true" />
    </button>
  )
}

/** The arrow and the kind of page ("Member") for a page that draws no title row of its own, such as a profile that opens on the
 *  person. index.css hides it when the page has a PageHead. */
export function BackRow({ tabs }: { tabs: Tab[] }) {
  const { pathname } = useLocation()
  const on = useBack()
  useNavTrail(tabs)
  if (!on) return null
  return (
    <div data-back={on} className={`max-lg:contents lg:mb-2 lg:items-center ${on === 'detail' ? 'lg:flex' : 'lg:hidden'}`}>
      <TitleBar>
        <div className="back-row flex min-h-12 items-center gap-1">
          <BackArrow on={on} />
          <p className="title-text text-3xl font-extrabold leading-none lg:text-base">{titleFor(pathname).split(' | ')[0]}</p>
        </div>
      </TitleBar>
      <StaleLine />
    </div>
  )
}
