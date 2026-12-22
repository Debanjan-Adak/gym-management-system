export const EQUIPMENT_STATUS = { AVAILABLE: 'Working', MAINTENANCE: 'Repair', RETIRED: 'Retired' } as const
export type EquipmentStatus = keyof typeof EQUIPMENT_STATUS

/** The status pill of a machine, the same on every equipment screen. */
export const STATUS_TONE = { AVAILABLE: 'good', MAINTENANCE: 'warn', RETIRED: 'neutral' } as const

/** An issue's priority as a pill: capitalised, loud only when it is high. */
export const priorityPill = (p: string) => ({
  label: p.charAt(0) + p.slice(1).toLowerCase(),
  tone: p === 'CRITICAL' ? 'bad' as const : p === 'HIGH' ? 'warn' as const : 'neutral' as const,
})
