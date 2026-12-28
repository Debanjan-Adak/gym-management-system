import { Barbell, Bicycle, Boat, PersonSimpleRun, PersonSimpleWalk, Wrench, type Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Photo } from '@/components/shared/Photo'
import { tagCls } from '@/components/shared/styles'
import { equipmentImageUrl } from '@/features/public/api'
import { EQUIPMENT_STATUS, STATUS_TONE, type EquipmentStatus } from './equipment-status'
import { equipmentKind, equipmentStock, type EquipmentKind } from './equipment-picture'

const ICON: Record<EquipmentKind, Icon> = { treadmill: PersonSimpleRun, cycle: Bicycle, cross: PersonSimpleWalk, rowing: Boat, dumbbell: Barbell, cable: Barbell, bench: Barbell, press: Barbell, other: Wrench }

/** One machine, known at a glance: its picture, its name (numbered when another has the same) and its state. */
export function EquipmentCard({ item: e, number, menu }: { item: { id: string; name: string; category: string | null; status: EquipmentStatus; image_path: string | null }; number?: number; menu: ReactNode }) {
  const src = equipmentImageUrl(e.image_path ?? equipmentStock(e.name, e.category))
  const Kind = ICON[equipmentKind(e.name, e.category)]
  const name = number ? `${e.name} #${number}` : e.name
  return (
    <li className="kit-tone-ink kit-card relative flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-lg)]">
      <Link to={e.id} className="kit-press flex min-w-0 flex-1 flex-col">
        {src
          ? <Photo src={src} alt="" loading="lazy" className={`aspect-square w-full object-cover ${e.status === 'RETIRED' ? 'grayscale' : ''}`} />
          : <span className="grid aspect-square w-full place-items-center bg-foreground/10"><Kind size={64} weight="fill" aria-hidden="true" /></span>}
        <span className="flex flex-1 flex-col items-start gap-2 p-3">
          <span className="line-clamp-2 break-words text-base font-bold leading-6">{name}</span>
          <span className={tagCls(STATUS_TONE[e.status])}>{EQUIPMENT_STATUS[e.status]}</span>
        </span>
      </Link>
      <span className="absolute right-2 top-2 rounded-full bg-[var(--tile-ink)]">{menu}</span>
    </li>
  )
}
