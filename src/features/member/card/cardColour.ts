export const CARD_COLOURS = ['--ref-orange', '--ref-lilac', '--ref-pink', '--ref-yellow', '--ref-blue'] as const

/** A colour token that looks random per person and is always the same for that person (FNV-1a over the user id). */
export function cardColour(userId: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < userId.length; i++) h = Math.imul(h ^ userId.charCodeAt(i), 0x01000193) >>> 0
  return CARD_COLOURS[h % CARD_COLOURS.length]
}
