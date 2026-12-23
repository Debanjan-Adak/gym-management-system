import { ArrowLeft } from '@phosphor-icons/react'
import { useLocation, useNavigate } from 'react-router'
import type { Tab } from './BottomTabs'
import { backTarget, useNavTrail } from './navTrail'

/** Back, at the top left of phone/tablet screens that are not a tab's own page. Goes to the page right before this one
 *  in the same tab's trail, else one level up (rule in navTrail.ts). On PC the side rail covers the main pages,
 *  so Back shows only on detail pages (/role/page/id and deeper), which the rail cannot reach. */
export function BackButton({ tabs }: { tabs: Tab[] }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  useNavTrail(tabs)
  if (tabs.some((t) => t.to === pathname)) return null

  const detail = pathname.split('/').filter(Boolean).length > 2
  return (
    <button
      type="button"
      onClick={() => {
        const to = backTarget(pathname)
        if (to) navigate(to)
      }}
      aria-label="Back"
      data-back={detail ? 'detail' : 'phone'}
      className={`-ml-3 mb-2 flex h-12 w-fit items-center gap-2 rounded-full px-3 text-base font-semibold transition-colors duration-[var(--dur-fast)] hover:bg-foreground/10 ${detail ? 'lg:-ml-3' : 'lg:hidden'}`}
    >
      <ArrowLeft size={24} weight="bold" aria-hidden="true" />
      Back
    </button>
  )
}
