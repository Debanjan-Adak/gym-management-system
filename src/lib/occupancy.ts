// How busy the gym is, as a share of its capacity. The thresholds are a product choice; change them here.
export type LevelKey = 'low' | 'mid' | 'high' | 'full'
export type Level = { key: LevelKey; label: string; step: 1 | 2 | 3 | 4 }

export const LEVELS: Level[] = [
  { key: 'low', label: 'Quiet', step: 1 },
  { key: 'mid', label: 'Moderate', step: 2 },
  { key: 'high', label: 'Busy', step: 3 },
  { key: 'full', label: 'Full', step: 4 },
]

export function occupancyLevel(count: number, capacity: number): Level {
  const share = count / capacity
  if (share >= 0.95) return LEVELS[3]
  if (share >= 0.75) return LEVELS[2]
  if (share >= 0.4) return LEVELS[1]
  return LEVELS[0]
}

/** The fill color for a level, from the design tokens (see src/styles/tokens.css). */
export const levelFill = (key: LevelKey) => `var(--occ-${key}-bg)`
