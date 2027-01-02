import { MutationObserver, QueryClient, replaceEqualDeep, type Mutation } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { optimistic, patch, sendAgain, unsentRow } from '@/lib/optimistic'
import { useToasts } from '@/lib/toast'

type Row = { id: string; done: string }
const KEY = ['list']

function setup() {
  const qc = new QueryClient({ defaultOptions: { mutations: { networkMode: 'always' } } })
  qc.setQueryData<Row[]>(KEY, [{ id: 'a', done: 'no' }])
  const calls: { value: string; ok: () => void; fail: () => void }[] = []
  const options = optimistic(qc, {
    mutationFn: (value: string) => new Promise<void>((ok, fail) => calls.push({ value, ok: () => ok(), fail: () => fail(new Error('no')) })),
    patches: [patch<Row[], string>(KEY, (old, value) => old.map((r) => ({ ...r, done: value })))],
    failed: 'Not saved',
  })
  const save = (value: string) => new MutationObserver(qc, options).mutate(value).catch(() => {})
  const shown = () => qc.getQueryData<Row[]>(KEY)![0].done
  const sent = (n: number) => vi.waitFor(() => expect(calls).toHaveLength(n))
  return { qc, calls, save, shown, sent }
}

describe('a save that shows at once', () => {
  it('shows before the reply, and puts the old value back when it fails', async () => {
    useToasts.getState().clear()
    const t = setup()
    const done = t.save('yes')
    await t.sent(1)
    expect(t.shown()).toBe('yes')
    t.calls[0].fail()
    await done
    expect(t.shown()).toBe('no')
    expect(useToasts.getState().toasts.at(-1)).toMatchObject({ title: 'Not saved', action: { label: 'Try again' } })
  })

  it('ends on the last of two quick taps, sent one after the other', async () => {
    const t = setup()
    const one = t.save('first')
    const two = t.save('second')
    await t.sent(1)
    expect(t.shown()).toBe('second')
    t.calls[0].ok()
    await t.sent(2)
    expect(t.shown()).toBe('second')
    t.calls[1].ok()
    await Promise.all([one, two])
    expect(t.calls.map((c) => c.value)).toEqual(['first', 'second'])
    expect(t.shown()).toBe('second')
  })

  it('goes back to what the server has when the later tap fails', async () => {
    const t = setup()
    const one = t.save('first')
    const two = t.save('second')
    await t.sent(1)
    t.calls[0].ok()
    await t.sent(2)
    t.calls[1].fail()
    await Promise.all([one, two])
    expect(t.shown()).toBe('first')
  })

  it('goes back to the start when both fail', async () => {
    const t = setup()
    const one = t.save('first')
    const two = t.save('second')
    await t.sent(1)
    t.calls[0].fail()
    await t.sent(2)
    t.calls[1].fail()
    await Promise.all([one, two])
    expect(t.shown()).toBe('no')
  })
})

describe('a message that did not go', () => {
  it('is seen as failed, keeps its words, and is sent again once', async () => {
    const qc = new QueryClient({ defaultOptions: { mutations: { networkMode: 'always' } } })
    const sent: string[] = []
    let fail: () => void = () => {}
    const send = new MutationObserver(qc, { mutationKey: ['send'], mutationFn: (body: string) => new Promise<void>((ok, no) => { sent.push(body); fail = () => no(new Error('no')); if (sent.length > 1) ok() }) })
    const done = send.mutate('hello').catch(() => {})
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    const rows = () => (qc.getMutationCache().findAll({ mutationKey: ['send'] }) as unknown as Mutation<unknown, Error, string>[]).map(unsentRow)
    const before = rows()
    fail()
    await done
    const after = rows()
    expect(after[0]).toMatchObject({ vars: 'hello', status: 'error' })
    // The same mutation before and after: the change of status must still be noticed.
    expect(replaceEqualDeep(before, after)).not.toBe(before)
    await sendAgain(qc, after[0].mutation)
    expect(sent).toEqual(['hello', 'hello'])
    expect(rows().map((r) => r.status)).toEqual(['success'])
  })
})
