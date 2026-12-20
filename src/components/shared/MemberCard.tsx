import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Avatar } from '@/components/shared/ListCard'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { RowMenu } from '@/components/shared/RowMenu'
import { TONE } from '@/components/shared/StatTile'

export type MemberCardTone = 'inside' | 'active' | 'soon' | 'gone' | 'other'
// One colour per state, from the dusk palette: green = in the gym, blue = active, yellow-green = ending soon, orange = expired or blocked, lilac = the rest.
const FILL: Record<MemberCardTone, string> = {
  inside: TONE.duskGreen, active: TONE.duskSteel, soon: TONE.duskOlive, gone: TONE.duskCoral, other: TONE.duskLilac,
}

/** A member on a phone: one soft coloured tile, name and state on top, the facts under them, the figure and the contact
 *  buttons along the bottom, and "..." for everything else. The whole top area opens the profile. */
export function MemberCard({ to, name, avatarPath, phone, state, tone, meta, figure, menu }: {
  to: string; name: string; avatarPath?: string | null; phone: string | null; state: string; tone: MemberCardTone; meta: ReactNode; figure?: ReactNode
  menu: (close: () => void) => ReactNode
}) {
  return (
    <li className={`tile rounded-[var(--radius-lg)] p-4 ${FILL[tone]}`}>
      <div className="flex items-start gap-3">
        <Link to={to} className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar name={name} path={avatarPath} />
          <span className="min-w-0">
            <span className="block break-words text-lg font-extrabold leading-tight">{name}</span>
            <span className="mt-1 inline-block rounded-full bg-black/30 px-3 py-1 text-sm font-bold text-white">{state}</span>
          </span>
        </Link>
        <span className="-mr-2 -mt-2 [&_button]:text-current [&_button:hover]:bg-black/15"><RowMenu label={`Actions for ${name}`}>{menu}</RowMenu></span>
      </div>
      <p className="mt-3 text-base font-semibold [overflow-wrap:anywhere]">{meta}</p>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="min-w-0">{figure}</div>
        <ContactIcons phone={phone} name={name} />
      </div>
    </li>
  )
}
