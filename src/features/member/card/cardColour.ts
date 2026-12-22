export const CARD_COLOURS = ['--ref-orange', '--ref-lilac', '--ref-pink', '--ref-yellow', '--ref-blue'] as const

/** The names a member can pick (profiles.card_colour): each is the token's own name. */
export const COLOUR_NAMES = CARD_COLOURS.map((c) => c.slice('--ref-'.length))

/** The colour the member picked. Until they pick, a colour token that looks random per person and is always the same for that person (FNV-1a over the user id). */
export function cardColour(userId: string, picked?: string | null) {
  if (picked && COLOUR_NAMES.includes(picked)) return `--ref-${picked}`
  let h = 0x811c9dc5
  for (let i = 0; i < userId.length; i++) h = Math.imul(h ^ userId.charCodeAt(i), 0x01000193) >>> 0
  return CARD_COLOURS[h % CARD_COLOURS.length]
}
