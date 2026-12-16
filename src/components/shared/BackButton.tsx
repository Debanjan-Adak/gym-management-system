import { ArrowLeft } from '@phosphor-icons/react'
import { useLocation, useNavigate } from 'react-router'
import type { Tab } from './BottomTabs'

const canGoBack = () => (window.history.state?.idx ?? 0) > 0 // never leave the app

/** Back, at the top left of phone/tablet screens that are not a tab's own page. Goes back in the app's history,
 *  or (opened from a link) to the tab the page belongs to, else to More. On PC the side rail covers the main pages,
 *  so Back shows only on detail pages (/role/page/id and deeper), which the rail cannot reach. */
export function BackButton({ tabs }: { tabs: Tab[] }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  if (tabs.some((t) => t.to === pathname)) return null

  const detail = pathname.split('/').filter(Boolean).length > 2
  const home = tabs.find((t) => pathname.startsWith(`${t.to}/`)) ?? tabs[tabs.length - 1]
  return (
    <button
      type="button"
      onClick={() => (canGoBack() ? navigate(-1) : navigate(home.to))}
      aria-label="Back"
      data-back
      className={`-ml-3 mb-2 flex h-12 w-fit items-center gap-2 rounded-full px-3 text-base font-semibold transition-colors duration-200 hover:bg-foreground/10 ${detail ? 'lg:-ml-3' : 'lg:hidden'}`}
    >
      <ArrowLeft size={24} weight="bold" aria-hidden="true" />
      Back
    </button>
  )
}
