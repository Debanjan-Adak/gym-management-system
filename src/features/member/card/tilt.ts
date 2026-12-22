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
