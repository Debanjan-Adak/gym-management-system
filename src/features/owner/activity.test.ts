import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ACTIONS, details, sentence, type Entry } from './activity'

/** Every action any migration or function writes to audit_logs, read from the source. */
function written() {
  const found = new Set<string>()
  const files = [
    ...readdirSync('supabase/migrations').map((f) => join('supabase/migrations', f)),
    ...readdirSync('supabase/functions', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => join('supabase/functions', f)),
  ]
  for (const file of files) {
    const sql = readFileSync(file, 'utf8')
    // values (actor, <action>, 'table', ...): the second argument is a word, a CASE or 'post_' || p_action.
    for (const m of sql.matchAll(/insert into public\.audit_logs\s*\([^)]*\)\s*values\s*\(\s*(?:coalesce\([^\n]*?\)\s*,|\(select auth\.uid\(\)\)\s*,|[\w.]+\s*,)\s*([\s\S]*?),\s*'[a-z_]+',/g)) {
      const arg = m[1]
      for (const w of arg.matchAll(/(?:then|else)\s+'(\w+)'/g)) found.add(w[1])
      const plain = /^'(\w+)'$/.exec(arg.trim())
      if (plain) found.add(plain[1])
      if (arg.includes("'post_' || p_action")) for (const a of ['approve', 'reject', 'archive']) found.add(`post_${a}`)
    }
    // The shared change log triggers: the word, with what the table allows after it.
    for (const m of sql.matchAll(/after ([a-z ]+) on public\.\w+ for each row\s+execute function private\.log_change\('(\w+)'/g))
      for (const [op, end] of [['insert', 'added'], ['update', 'changed'], ['delete', 'deleted']]) if (m[1].includes(op)) found.add(`${m[2]}_${end}`)
    for (const m of sql.matchAll(/private\.log_touch\('(\w+)'/g)) found.add(m[1])
    // Actions worked out into a variable first (role changes).
    for (const m of sql.matchAll(/v_action := case[\s\S]*?end;/g)) for (const w of m[0].matchAll(/(?:then|else)\s+'(\w+)'/g)) found.add(w[1])
  }
  // The shared trigger's own word endings are not actions.
  return [...found].filter((a) => !a.startsWith('_')).sort()
}

const entry = (action: string, over: Partial<Entry> = {}): Entry => ({ action, actor_name: 'Vishal', target_name: 'Ravi', metadata: {}, ...over })

describe('change log sentences', () => {
  it('has one for every action the database and functions write', () => {
    const all = written()
    expect(all.length).toBeGreaterThan(80)
    expect(all.filter((a) => !ACTIONS[a])).toEqual([])
  })
  it('reads as a plain sentence, with and without a name', () => {
    expect(sentence(entry('PASSWORD_TEMP_SET'))).toBe('Vishal set a new password for Ravi')
    expect(sentence(entry('PASSWORD_TEMP_SET', { target_name: null }))).toBe('Vishal set a new password for someone')
    expect(sentence(entry('invoice_payment_recorded', { metadata: { amount: 1500 } }))).toBe('Vishal took ₹1,500 from Ravi')
  })
  it('falls back safely for an action it does not know, showing no code or id', () => {
    expect(sentence(entry('brand_new_thing', { actor_name: null, target_name: null, metadata: { id: 'x', path: 'a/b' } }))).toBe('Someone made a change')
  })
  it('names the thing from the entry when the database has no name for it', () => {
    expect(sentence(entry('plan_changed', { target_name: null, metadata: { name: '1 Month', changes: {} } }))).toBe('Vishal changed the plan "1 Month"')
  })
})

describe('change log details', () => {
  it('shows a discount in full, and calls a whole discount free', () => {
    expect(details(entry('membership_sold', { metadata: { price: 1500, discount: 500, amount: 1000 } }))).toBe('Full price ₹1,500, discount ₹500, final ₹1,000')
    expect(details(entry('invoice_created', { metadata: { price: 1500, discount: 1500, total: 0 } }))).toBe('Free. Full price ₹1,500, discount ₹1,500')
    expect(details(entry('membership_sold', { metadata: { price: 1500, discount: 0, amount: 1500 } }))).toBe('')
    expect(details(entry('membership_sold', { metadata: { amount: 1500 } }))).toBe('')
  })
  it('says what changed, from what to what', () => {
    expect(details(entry('plan_changed', { metadata: { changes: { price: ['1500.00', '1800.00'], is_active: ['true', 'false'], description: true } } }))).toBe('Price ₹1,500 to ₹1,800. On sale yes to no. Description changed')
    expect(details(entry('pay_added', { metadata: { changes: { monthly_salary: [null, '12000.00'], grace_minutes: [null, '10'] } } }))).toBe('Salary ₹12,000')
  })
  it('leaves out a field it has no words for', () => {
    expect(details(entry('plan_changed', { metadata: { changes: { secret_column: ['a', 'b'] } } }))).toBe('')
  })
})
