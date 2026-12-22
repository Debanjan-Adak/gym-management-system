import { Barbell, FlowerLotus, type Icon, type IconProps } from '@phosphor-icons/react'

/** Gym = barbell, yoga = lotus, gym + yoga = both. Decorative: the kind is always written next to it. */
export function PlanKindIcon({ kind, size = 18, className = '' }: { kind: string | null | undefined; size?: number; className?: string }) {
  if (!kind) return null
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center gap-1 ${className}`}>
      {kind !== 'YOGA' && <Barbell size={size} weight="bold" />}
      {kind !== 'GYM' && <FlowerLotus size={size} weight="bold" />}
    </span>
  )
}

const GymAndYoga = ({ className = '', ...p }: IconProps) => <span className={`inline-flex gap-1 ${className}`}><Barbell {...p} /><FlowerLotus {...p} /></span>
/** The same, for a card's icon slot. */
export const PLAN_ICON: Record<string, Icon> = { GYM: Barbell, YOGA: FlowerLotus, GYM_YOGA: GymAndYoga as Icon }
