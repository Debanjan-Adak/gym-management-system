import { NavLink, useLocation } from 'react-router'
import { useWide } from '@/lib/useWide'
import { countBadge, underlineTab } from './styles'

export type Section = { title: string; items: { to: string; label: string; /** Things waiting there. Hidden at 0. */ count?: number; /** Left out of the tabs on a phone, where it is reached from its own tile or More. */ wideOnly?: boolean }[] }

/** Pages that are stages or parts of one job share a place: on each of them a row of tabs links its siblings, so the
 *  menu lists the place once. These top tabs are plain text with a 2px underline; tabs inside a page (FilterTabs) are a solid inverse pill. The accent
 *  always means an action, so it is not used to show where you are. Shown only on the listed pages themselves, not on their detail pages. */
export function SectionTabs({ sections, endRef }: { sections: Section[]; /** The right end of the line, for the page's buttons on a PC. */ endRef?: (el: HTMLElement | null) => void }) {
  const { pathname } = useLocation()
  const wide = useWide()
  const section = sections.find((s) => s.items.some((i) => i.to === pathname))
  if (!section) return null
  const phone = section.items.filter((i) => !i.wideOnly)
  // Five names fill a phone's width; fewer start at the left edge, 24px apart, in the same place on every sibling page.
  const full = phone.length > 4
  const here = section.items.find((i) => i.to === pathname)
  return (
    <nav aria-label={section.title} className={`mb-4 ${here?.wideOnly ? 'max-lg:hidden' : ''} ${endRef ? 'flex min-h-12 flex-wrap items-center gap-x-2 gap-y-2' : ''}`}>
      <div className={`flex flex-wrap lg:gap-1 ${full ? 'max-lg:justify-between' : 'max-lg:-mx-2 max-lg:gap-x-2'}`}>
        {section.items.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            end
            // On a phone each tab is a step Back can take; on a PC the browser's Back leaves the whole place.
            replace={wide}
            className={({ isActive }) =>
              `${underlineTab(isActive)} ${full ? 'max-lg:min-w-11 max-lg:justify-center max-lg:px-1' : 'max-lg:px-2'} ${endRef ? 'lg:max-xl:!px-2' : ''} ${i.wideOnly ? 'max-lg:hidden' : ''}`
            }
          >
            {i.label}
            {/* No room beside five names; the count is on the bottom bar there. */}
            {!!i.count && <span className={`${countBadge} ${full ? 'max-lg:hidden' : ''}`}>{i.count}<span className="sr-only"> waiting</span></span>}
          </NavLink>
        ))}
      </div>
      {endRef && <div ref={endRef} className="ml-auto flex items-center gap-2 empty:hidden" />}
    </nav>
  )
}
