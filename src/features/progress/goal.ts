// Pure maths and wording for the weight goal. No imports, so it is tested on its own.

const round1 = (n: number) => Math.round(n * 10) / 10

/** "+1.5 kg", "−2 kg", "0 kg". */
export const signed = (n: number, unit: string) => {
  const r = round1(n)
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)} ${unit}`
}

/** How far the way from the first weight to the goal has been walked. Works for goals to lose and to gain;
 *  moving away from the goal stays at 0 and going past it stays at 1. When the first weight already was the goal,
 *  it is full while the weight is on it and empty otherwise. */
export function goalProgress(start: number, current: number, goal: number) {
  const span = round1(goal - start)
  const diff = round1(current - goal)
  const way = Math.sign(span)
  const reached = way === 0 ? diff === 0 : diff * way >= 0
  const fill = reached ? 1 : way === 0 ? 0 : Math.min(1, Math.max(0, (current - start) / (goal - start)))
  const past = reached && diff !== 0
  const text = past ? `${Math.abs(diff)} kg past your ${goal} kg goal`
    : reached ? `At your ${goal} kg goal`
      : `${Math.abs(diff)} kg to your ${goal} kg goal`
  return { fill, reached, text }
}
