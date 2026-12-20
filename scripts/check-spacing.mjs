// Fails when a Tailwind spacing class is off the scale 4,8,12,16,24,32,48,64 (units 1,2,3,4,6,8,12,16).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const OK = new Set(['0', 'px', '1', '2', '3', '4', '6', '8', '12', '16', 'auto', 'full'])
const RE = /(?<![\w-])-?(?:p[xytblrse]?|m[xytblrse]?|gap(?:-[xy])?|space-[xy])-(\d+(?:\.\d+)?|px)(?![\w.[/-])/g
const SKIP = ['src/components/ui', 'src/dev']
// Offsets tied to an icon or avatar beside the text; they follow that element's width, not the scale.
const EXCEPT = new Set(['ps-9', 'pe-9', 'pl-9', 'pr-14', 'pr-20', 'pl-14'])
let bad = 0

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name).replaceAll('\\', '/')
    if (SKIP.some((s) => p.startsWith(s))) continue
    if (statSync(p).isDirectory()) walk(p)
    else if (p.endsWith('.tsx')) {
      readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
        for (const m of line.matchAll(RE)) {
          if (!OK.has(m[1]) && !EXCEPT.has(m[0])) { bad++; console.log(`${p}:${i + 1}  ${m[0]}`) }
        }
      })
    }
  }
}
walk('src')
console.log(bad ? `${bad} off-scale spacing class(es)` : 'spacing on scale')
process.exit(bad ? 1 : 0)
