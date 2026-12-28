// What the board says about the member's own place. Pure, so it can be tested.

export type BoardRow = { rank: number; previous_rank: number | null; value: number; display_name: string; is_me: boolean }

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** The member next above: how many days ahead, and their first name. Null at the top or off the board. */
export function nextAbove(rows: BoardRow[]): { by: number; name: string } | null {
  const me = rows.find((r) => r.is_me)
  const next = me && rows.filter((r) => r.value > me.value).at(-1)
  return me && next ? { by: next.value - me.value, name: next.display_name.split(' ')[0] } : null
}

/** The Home tile: the place held now, and who to catch. */
export function challenge(rows: BoardRow[], yoga = false): { headline: string; rank: number | null } {
  const me = rows.find((r) => r.is_me)
  const go = yoga ? 'Come to class' : 'Visit today'
  if (!me) return { headline: rows.length > 0 ? `${go}\nto join them` : `${go}\nand go first`, rank: null }
  const next = nextAbove(rows)
  return {
    headline: next ? `${days(next.by)} behind ${next.name}` : 'You are in first place',
    rank: me.rank,
  }
}
