import { Barbell, FlowerLotus } from '@phosphor-icons/react'

/** Gym = barbell, yoga = lotus, gym + yoga = both. Decorative: the kind is always written next to it. */
export function PlanKindIcon({ kind, size = 18, className = '' }: { kind: string | null | undefined; size?: number; className?: string }) {
  if (!kind) return null
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center gap-0.5 ${className}`}>
      {kind !== 'YOGA' && <Barbell size={size} weight="bold" />}
      {kind !== 'GYM' && <FlowerLotus size={size} weight="bold" />}
    </span>
  )
}
