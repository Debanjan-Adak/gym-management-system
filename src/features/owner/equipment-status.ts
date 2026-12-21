export const EQUIPMENT_STATUS = { AVAILABLE: 'Available', MAINTENANCE: 'Maintenance', RETIRED: 'Retired' } as const
export type EquipmentStatus = keyof typeof EQUIPMENT_STATUS

/** One pastel per state, ink text on top (the tile set of every owner page). Used for the hero of one machine
 *  and for the round marker in a list row. */
export const STATUS_FILL: Record<EquipmentStatus, string> = {
  AVAILABLE: 'bg-[var(--occ-low-bg)]!',
  MAINTENANCE: 'bg-[var(--ref-orange)]!',
  RETIRED: 'bg-[var(--ref-brown)]!',
}
