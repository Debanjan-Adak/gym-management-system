/** Each axis turns at most this far, so a corner (both at once) stays at about 6 degrees. */
export const MAX_TILT = 4.2

const clamp = (n: number) => Math.min(1, Math.max(-1, n))

/** Where the pointer is on a card, as -1..1 from its centre, and the angles that turn the card's face towards it.
 *  `x` and `y` are measured from the card's top left corner. */
export function tiltAt(x: number, y: number, width: number, height: number) {
  const nx = width ? clamp((x / width) * 2 - 1) : 0
  const ny = height ? clamp((y / height) * 2 - 1) : 0
  // "+ 0" turns -0 into 0.
  return { nx, ny, rx: -ny * MAX_TILT + 0, ry: nx * MAX_TILT }
}

/** How the phone is held, in degrees: `beta` front to back, `gamma` side to side. */
export type Held = { beta: number; gamma: number }
/** Tipping the phone this far turns the card all the way. */
const FULL_TIP = 20

/** The way the phone is usually held counts as flat: it follows a new grip within a few seconds. A reading that jumps (the phone
 *  passing upright flips its angles) starts afresh. */
export function level(before: Held | null, now: Held): Held {
  if (!before || Math.abs(now.beta - before.beta) > 60 || Math.abs(now.gamma - before.gamma) > 60) return now
  const follow = (a: number, b: number) => a + (b - a) * 0.008
  return { beta: follow(before.beta, now.beta), gamma: follow(before.gamma, now.gamma) }
}

/** Where a tipped phone points on the card, as -1..1 from its centre. */
export const tipAt = (flat: Held, now: Held) => ({ nx: clamp((now.gamma - flat.gamma) / FULL_TIP), ny: clamp((now.beta - flat.beta) / FULL_TIP) })
