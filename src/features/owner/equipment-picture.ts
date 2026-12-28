// Which picture stands for a machine that has no photo of its own.

export type EquipmentKind = 'treadmill' | 'cycle' | 'cross' | 'rowing' | 'dumbbell' | 'cable' | 'bench' | 'press' | 'other'

// Order matters: "flat bench press" is a bench, "cable crossover" is not a cross trainer.
const STOCK: [RegExp, string][] = [
  [/treadmill/, 'treadmill'],
  [/ellipti|cross[- ]?train/, 'cross-trainer'],
  [/rower|rowing/, 'rowing'],
  [/cycl|bike|spin/, 'cycling'],
  [/assist.*(pull|chin)|pull[- ]?up assist/, 'assisted-pullup'],
  [/calf/, 'calf-raise'],
  [/\bhip|abduct|adduct/, 'hip-machine'],
  [/lat ?(pull)|pull[- ]?down/, 'lat-pulldown'],
  [/leg ?press/, 'leg-press'],
  [/(overhead|shoulder|military) ?press/, 'overhead-press'],
  [/pec ?(deck|fly)|chest ?fly|butterfly/, 'chest-fly'],
  [/cable|crossover|functional trainer/, 'cable-crossover'],
  [/smith/, 'smith'],
  [/flat ?bench|bench ?press/, 'flat-bench'],
]
const KINDS: [RegExp, EquipmentKind][] = [
  [/treadmill/, 'treadmill'], [/ellipti|cross[- ]?train/, 'cross'], [/rower|rowing/, 'rowing'], [/cycl|bike|spin/, 'cycle'],
  [/dumb ?bell|kettle ?bell|barbell|weights?\b|plates?\b/, 'dumbbell'], [/cable|pulley|crossover/, 'cable'], [/bench/, 'bench'], [/press/, 'press'],
]

/** The name decides; the category is only asked when the name says nothing. */
function first<T>(table: [RegExp, T][], name: string, category: string | null) {
  for (const text of [name, category ?? '']) {
    const hit = table.find(([re]) => re.test(text.toLowerCase()))
    if (hit) return hit[1]
  }
  return null
}

export function equipmentStock(name: string, category: string | null) {
  const file = first(STOCK, name, category)
  return file ? `/equipment/${file}.webp` : null
}

export const equipmentKind = (name: string, category: string | null): EquipmentKind => first(KINDS, name, category) ?? 'other'

/** 1, 2, 3 for machines that share a name, so two cards never read the same. */
export function equipmentNumbers(items: { id: string; name: string; created_at: string }[]) {
  const byName = new Map<string, typeof items>()
  for (const e of items) {
    const k = e.name.trim().toLowerCase()
    byName.set(k, [...(byName.get(k) ?? []), e])
  }
  const out = new Map<string, number>()
  for (const same of byName.values()) {
    if (same.length < 2) continue
    same.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)).forEach((e, i) => out.set(e.id, i + 1))
  }
  return out
}
