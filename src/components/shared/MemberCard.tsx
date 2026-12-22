import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { Avatar, RowTag } from '@/components/shared/ListCard'
import { RowMenu } from '@/components/shared/RowMenu'

export type MemberCardTone = 'inside' | 'active' | 'soon' | 'gone' | 'other'
const TAG: Record<MemberCardTone, 'good' | 'warn' | 'bad' | 'neutral'> = { inside: 'good', active: 'good', soon: 'warn', gone: 'bad', other: 'neutral' }

/** A member on a phone: one dark bar like the list rows in the references. Round avatar, name, state as a solid tag, one
 *  line of facts, the figure at the right, and "..." for call, WhatsApp and the rest. The bar opens the profile. */
export function MemberCard({ to, name, avatarPath, state, tone, meta, figure, menu }: {
  to: string; name: string; avatarPath?: string | null; phone?: string | null; state: string; tone: MemberCardTone; meta: ReactNode; figure?: ReactNode
  menu: (close: () => void) => ReactNode
}) {
  return (
    <li className="flex items-center gap-1 rounded-[1.25rem] bg-[var(--surface-2)] py-2 pl-3 pr-1 has-[a:active]:brightness-125">
      <NavLink to={to} viewTransition className="flex min-h-14 min-w-0 flex-1 items-center gap-3">
        {({ isTransitioning }) => (
          <>
            <span className={`shrink-0 rounded-full ${isTransitioning ? 'vt-face' : ''}`}><Avatar name={name} path={avatarPath} /></span>
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className={`min-w-0 break-words text-lg font-bold leading-snug ${isTransitioning ? 'vt-name' : ''}`}>{name}</span>
                {state && <RowTag tone={TAG[tone]}>{state}</RowTag>}
              </span>
              <span className="mt-1 block text-sm font-medium text-[var(--text-muted)] [overflow-wrap:anywhere]">{meta}</span>
            </span>
            {figure && <span className="shrink-0 text-right">{figure}</span>}
          </>
        )}
      </NavLink>
      <RowMenu label={`Actions for ${name}`}>{menu}</RowMenu>
    </li>
  )
}
