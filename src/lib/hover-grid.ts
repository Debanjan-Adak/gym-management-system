// Tile grids that make room for the tile under the pointer: its column(s) widen and the other columns narrow by the
// same amount, so the grid keeps its overall width and every tile keeps its shape (no scaling, no overlap).
// Opt in with the class `tile-grid` on a CSS grid of tiles. Only a tile with something more to say grows: it must hold
// a `.tile-more` line or a `.tile-panel` visual (extra detail revealed when widened). Every other tile, the chart included, stays put.
// Pointer devices only; nothing moves under reduced motion.
// The transition itself is CSS (.tile-grid in index.css): grid-template-columns interpolates between two lists of
// `minmax(0, Nfr)` tracks.

const GROW = 1.3 // the hovered column's share, against 1 for a resting column
const FLOOR = 0.9 // a column that gives way keeps nine tenths of its resting width, so its text never gets squeezed

function tracksOf(grid: HTMLElement) {
  // Computed columns come back in px ("170px 170px"); only the count and each track's left/right edge matter here.
  const widths = getComputedStyle(grid).gridTemplateColumns.split(' ').map(parseFloat).filter((n) => !Number.isNaN(n))
  const gap = parseFloat(getComputedStyle(grid).columnGap) || 0
  const left = grid.getBoundingClientRect().left + (parseFloat(getComputedStyle(grid).paddingLeft) || 0)
  let x = left
  return widths.map((w) => {
    const t = { from: x, to: x + w }
    x += w + gap
    return t
  })
}

/** While the columns tween, the figures in the tiles hold their size (re-fitting every frame makes the numbers
 *  jitter in whole-pixel steps); they re-fit once, smoothly, when the grid settles. */
const settleTimers = new WeakMap<HTMLElement, number>()
function reflowing(grid: HTMLElement) {
  grid.setAttribute('data-reflowing', '')
  const done = () => {
    grid.removeEventListener('transitionend', onEnd)
    if (!grid.hasAttribute('data-reflowing')) return
    grid.removeAttribute('data-reflowing')
    grid.dispatchEvent(new CustomEvent('tilegrid:settled'))
  }
  const onEnd = (e: TransitionEvent) => { if (e.target === grid && e.propertyName === 'grid-template-columns') done() }
  grid.addEventListener('transitionend', onEnd)
  // No transition runs when the columns did not change (or one was cut short): settle anyway after the duration.
  clearTimeout(settleTimers.get(grid))
  settleTimers.set(grid, window.setTimeout(done, 650))
}

function columns(grid: HTMLElement, list: number[]) {
  reflowing(grid)
  grid.style.gridTemplateColumns = list.map((fr) => `minmax(0, ${fr.toFixed(4)}fr)`).join(' ')
}

function rest(grid: HTMLElement) {
  grid.querySelectorAll(':scope > [data-grown]').forEach((t) => t.removeAttribute('data-grown'))
  if (!grid.style.gridTemplateColumns) return
  const n = grid.style.gridTemplateColumns.split('minmax').length - 1
  columns(grid, Array(n).fill(1))
  // Back on the stylesheet's own columns once the ease-back has finished, so breakpoints keep working.
  const done = () => { if (!grid.matches(':hover')) grid.style.gridTemplateColumns = '' }
  grid.addEventListener('transitionend', done, { once: true })
}

function grow(grid: HTMLElement, tile: HTMLElement) {
  if (!tile.querySelector('.tile-more, .tile-panel')) { rest(grid); return }
  const tracks = tracksOf(grid)
  const r = tile.getBoundingClientRect()
  const mine = tracks.map((t) => r.left < t.to - 1 && r.right > t.from + 1)
  const k = mine.filter(Boolean).length
  const n = tracks.length
  if (n < 2 || k === 0 || k === n) { rest(grid); return }
  // A wide tile (the chart spans 3 of 4 columns) grows less, so the columns it squeezes keep their FLOOR.
  const g = Math.min(GROW, (n - FLOOR * (n - k)) / k)
  const other = (n - g * k) / (n - k)
  // Start from the resting list (same shape) so the browser has two comparable track lists to tween between.
  if (!grid.style.gridTemplateColumns) {
    columns(grid, Array(n).fill(1))
    void grid.offsetWidth
  }
  columns(grid, mine.map((m) => (m ? g : other)))
  // The widened tile may show an extra line (.tile-more), revealed by this attribute.
  grid.querySelectorAll(':scope > [data-grown]').forEach((t) => { if (t !== tile) t.removeAttribute('data-grown') })
  tile.setAttribute('data-grown', '')
}

let installed = false
let pending = 0
export function installHoverGrid() {
  if (installed || typeof window === 'undefined') return
  installed = true
  const canHover = matchMedia('(hover: hover) and (pointer: fine)')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  document.addEventListener('pointerover', (e) => {
    if (!canHover.matches || still.matches) return
    const target = e.target as Element | null
    const grid = target?.closest<HTMLElement>('.tile-grid')
    if (!grid) return
    // The tile is the grid's direct child that holds the pointer (some tiles are wrapped in a div or section).
    let tile = target as HTMLElement | null
    while (tile && tile.parentElement !== grid) tile = tile.parentElement
    // Only tiles: a fixed pop-up (a sheet drawn inside the grid) is not part of the layout and must not move it.
    // Hover intent: wait a moment before reflowing, so sweeping the pointer across several tiles does not set off a
    // chain of half-finished resizes. Moving on cancels the pending one.
    clearTimeout(pending)
    if (tile && getComputedStyle(tile).position !== 'fixed') {
      const t = tile
      pending = window.setTimeout(() => { if (t.matches(':hover')) grow(grid, t) }, 70)
    }
  })
  document.addEventListener('pointerout', (e) => {
    const grid = (e.target as Element | null)?.closest<HTMLElement>('.tile-grid')
    if (grid && !grid.contains(e.relatedTarget as Node | null)) { clearTimeout(pending); rest(grid) }
  })
  // A resize (or crossing a breakpoint) drops any hover layout at once.
  window.addEventListener('resize', () => document.querySelectorAll<HTMLElement>('.tile-grid').forEach((g) => { g.style.gridTemplateColumns = '' }))
}
