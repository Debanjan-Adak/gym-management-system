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

/** The leaderboard card at the top of Home, which changes with the member's place: first, in the top three, moved since the last
 *  board, holding, or not on it yet. */
export type Standing = {
  kind: 'first' | 'podium' | 'up' | 'down' | 'steady' | 'none'
  rank: number | null
  /** Places moved since the last board, up is positive. */
  moved: number
  line: string
}
export function standing(rows: BoardRow[], yoga = false): Standing {
  const { headline, rank } = challenge(rows, yoga)
  const me = rows.find((r) => r.is_me)
  if (!me || rank === null) return { kind: 'none', rank: null, moved: 0, line: headline }
  const moved = me.previous_rank == null ? 0 : me.previous_rank - me.rank
  if (rank === 1) {
    const second = rows.find((r) => !r.is_me)
    const by = second ? me.value - second.value : 0
    const name = second?.display_name.split(' ')[0]
    return { kind: 'first', rank, moved, line: !second ? 'Nobody else is on the board' : by > 0 ? `${days(by)} ahead of ${name}` : `Level with ${name}` }
  }
  return { kind: rank <= 3 ? 'podium' : moved > 0 ? 'up' : moved < 0 ? 'down' : 'steady', rank, moved, line: headline }
}
