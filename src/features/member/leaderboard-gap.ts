// What the board says about the member's own place. Pure, so it can be tested.

export type BoardRow = { rank: number; previous_rank: number | null; value: number; display_name: string; is_me: boolean }

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** The member next above: how many days ahead, and their first name. Null at the top or off the board. */
export function nextAbove(rows: BoardRow[]): { by: number; name: string } | null {
  const me = rows.find((r) => r.is_me)
  const next = me && rows.filter((r) => r.value > me.value).at(-1)
  return me && next ? { by: next.value - me.value, name: next.display_name.split(' ')[0] } : null
}

/** The Home slide's words: who to catch, then the place held now and how far it moved. */
export function challenge(rows: BoardRow[], yoga = false): { headline: string; place: string | null } {
  const me = rows.find((r) => r.is_me)
  const go = yoga ? 'Come to class' : 'Visit today'
  if (!me) return { headline: rows.length > 0 ? `${go}\nto join them` : `${go}\nand go first`, place: null }
  const next = nextAbove(rows)
  const moved = me.previous_rank == null ? 0 : me.previous_rank - me.rank
  return {
    headline: next ? `${days(next.by)} behind ${next.name}` : 'You are in first place',
    place: `Your place: ${me.rank}${moved ? `, ${moved > 0 ? 'up' : 'down'} ${Math.abs(moved)}` : ''}`,
  }
}
