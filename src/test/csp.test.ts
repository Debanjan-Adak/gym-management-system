import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

test('the page security rule allows the theme script in index.html, so an edit to it must update vercel.json', () => {
  const script = /<script>([\s\S]*?)<\/script>/.exec(readFileSync('index.html', 'utf8'))![1]
  expect(readFileSync('vercel.json', 'utf8')).toContain(`'sha256-${createHash('sha256').update(script).digest('base64')}'`)
})
