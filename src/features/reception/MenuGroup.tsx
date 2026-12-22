import type { Icon } from '@phosphor-icons/react'
import { Row, RowGroup } from '@/components/kit'

export type MenuLink = { to: string; label: string; Icon: Icon }

/** One group of links on a More page. */
export function MenuGroup({ title, links, className }: { title: string; links: MenuLink[]; className?: string }) {
  return (
    <RowGroup title={title} className={className}>
      {links.map((l) => <Row key={l.to} title={l.label} icon={l.Icon} to={l.to} />)}
    </RowGroup>
  )
}
