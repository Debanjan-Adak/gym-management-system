import { NavLink, useLocation } from 'react-router'

export type Section = { title: string; items: { to: string; label: string }[] }

/** Pages that are stages or parts of one job share a place: on each of them a row of tabs links its siblings, so the
 *  menu lists the place once. These top tabs are orange; tabs inside a page (FilterTabs) stay white, so the two levels read apart. Shown only on the listed pages themselves, not on their detail pages. */
export function SectionTabs({ sections }: { sections: Section[] }) {
  const { pathname } = useLocation()
  const section = sections.find((s) => s.items.some((i) => i.to === pathname))
  if (!section) return null
  return (
    <nav aria-label={section.title} className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:px-0">
      <div className="flex w-max gap-1 rounded-3xl bg-secondary p-1">
        {section.items.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            end
            replace
            className={({ isActive }) =>
              `flex h-10 items-center whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors max-sm:px-2.5 ${isActive ? 'bg-accent font-semibold text-accent-foreground' : 'text-muted-foreground hover:text-foreground'}`
            }
          >
            {i.label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
