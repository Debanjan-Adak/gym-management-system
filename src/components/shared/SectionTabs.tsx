import { NavLink, useLocation } from 'react-router'
import { countBadge, underlineTab } from './styles'

export type Section = { title: string; items: { to: string; label: string; /** Things waiting there. Hidden at 0. */ count?: number; /** Left out of the tabs on a phone, where it is reached from its own tile or More. */ wideOnly?: boolean }[] }

/** Pages that are stages or parts of one job share a place: on each of them a row of tabs links its siblings, so the
 *  menu lists the place once. These top tabs are plain text with a 2px underline; tabs inside a page (FilterTabs) are a solid inverse pill. The accent
 *  always means an action, so it is not used to show where you are. Shown only on the listed pages themselves, not on their detail pages. */
export function SectionTabs({ sections }: { sections: Section[] }) {
  const { pathname } = useLocation()
  const section = sections.find((s) => s.items.some((i) => i.to === pathname))
  if (!section) return null
  const phone = section.items.filter((i) => !i.wideOnly)
  const here = section.items.find((i) => i.to === pathname)
  return (
    <nav aria-label={section.title} className={`mb-4 ${here?.wideOnly ? 'max-lg:hidden' : ''}`}>
      <div className={`flex flex-wrap lg:gap-1 ${phone.length > 4 ? 'max-lg:justify-between' : 'max-lg:justify-center'}`}>
        {section.items.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            end
            replace
            className={({ isActive }) =>
              `${underlineTab(isActive)} ${phone.length > 4 ? 'max-lg:px-1' : 'max-lg:px-2'} ${i.wideOnly ? 'max-lg:hidden' : ''}`
            }
          >
            {i.label}
            {/* Five names fill a phone's width; the count is on the bottom bar there. */}
            {!!i.count && <span className={`${countBadge} ${phone.length > 4 ? 'max-lg:hidden' : ''}`}>{i.count}<span className="sr-only"> waiting</span></span>}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
