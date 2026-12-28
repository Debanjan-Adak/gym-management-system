/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('src/styles/tokens.css', 'utf8')
const vars = (block: string) => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const split = css.indexOf("[data-theme='light']")
const yoga = css.indexOf("[data-mode='yoga']")
const yogaLight = css.indexOf("[data-theme='light'][data-mode='yoga']")
const dark = vars(css.slice(0, split))
const light = { ...dark, ...vars(css.slice(split, yoga)) }
const yogaDark = vars(css.slice(yoga, yogaLight))
const themes = { dark, light, 'dark yoga': { ...dark, ...yogaDark }, 'light yoga': { ...light, ...yogaDark, ...vars(css.slice(yogaLight, css.indexOf('}', yogaLight))) } }

const hex = (t: Record<string, string>, name: string): string => {
  const v = t[name]
  const ref = /^var\((--[\w-]+)\)$/.exec(v)
  return ref ? hex(t, ref[1]) : v
}
const lum = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)

// The background and text token of every Block tone (kit.css), plus the muted note on ink and the tab bar.
const PAIRS: [string, string][] = [
  ...['orange', 'lilac', 'pink', 'yellow', 'blue', 'brown'].map((c): [string, string] => [`--ref-${c}`, '--occ-fg']),
  ['--tile-paper', '--tile-paper-fg'], ['--tile-ink', '--text'], ['--tile-ink', '--text-muted'], ['--accent', '--accent-fg'],
  ['--tabs-bg', '--tabs-fg'],
  ['--money-bg', '--money-fg'], ['--bg', '--money-text'], ['--surface', '--money-text'], ['--surface-2', '--money-text'], ['--tile-ink', '--money-text'],
  ...['good', 'warn', 'bad', 'info', 'soon'].map((s): [string, string] => [`--status-${s}`, '--status-fg']),
]

describe('kit contrast', () => {
  it.each(Object.entries(themes))('every tone passes 4.5:1 in the %s theme', (_, t) => {
    for (const [bg, fg] of PAIRS) expect(ratio(hex(t, bg), hex(t, fg)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
  })
})
