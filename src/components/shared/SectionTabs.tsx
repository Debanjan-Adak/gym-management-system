import { NavLink, useLocation } from 'react-router'
import { countBadge, underlineTab } from './styles'

export type Section = { title: string; items: { to: string; label: string; /** Things waiting there. Hidden at 0. */ count?: number }[] }

/** Pages that are stages or parts of one job share a place: on each of them a row of tabs links its siblings, so the
 *  menu lists the place once. These top tabs are plain text with a 2px underline; tabs inside a page (FilterTabs) are a solid inverse pill. The accent
 *  always means an action, so it is not used to show where you are. Shown only on the listed pages themselves, not on their detail pages. */
export function SectionTabs({ sections }: { sections: Section[] }) {
  const { pathname } = useLocation()
  const section = sections.find((s) => s.items.some((i) => i.to === pathname))
  if (!section) return null
  return (
    <nav aria-label={section.title} className="mb-4">
      <div className={`flex flex-wrap lg:gap-1 ${section.items.length > 4 ? 'max-lg:justify-between' : 'max-lg:justify-center'}`}>
        {section.items.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            end
            replace
            className={({ isActive }) =>
              `${underlineTab(isActive)} ${section.items.length > 4 ? 'max-lg:px-1' : 'max-lg:px-2'}`
            }
          >
            {i.label}
            {/* Five names fill a phone's width; the count is on the bottom bar there. */}
            {!!i.count && <span className={`${countBadge} ${section.items.length > 4 ? 'max-lg:hidden' : ''}`}>{i.count}<span className="sr-only"> waiting</span></span>}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
