import { hashKey, onlineManager, useMutationState, useQueryClient, type Mutation, type QueryClient, type QueryKey } from '@tanstack/react-query'
import { toast, useToasts } from './toast'
import { troubleOf } from './trouble'

/** One place that shows what is being changed, and what it will look like. */
export type Patch<V> = { key: QueryKey; apply: (data: never, vars: V) => unknown }
export const patch = <D, V>(key: QueryKey, apply: (data: D, vars: V) => D): Patch<V> => ({ key, apply: apply as Patch<V>['apply'] })

// What the server has for each list, while saves to it are on their way.
const held = new WeakMap<QueryClient, Map<string, { server: unknown[]; failed: boolean }>>()

/** A save that shows at once. Saves to one list go one after another, so the last tap wins and a slow first reply does not
 *  undo the second. A failed one is taken back, said in plain words, and offered again with what was typed. */
export function optimistic<V, R = unknown>(qc: QueryClient, o: { mutationFn: (vars: V) => Promise<R>; patches: Patch<V>[]; /** What was not saved. Left out: fails quietly. */ failed?: string; /** Other lists to read again afterwards. */ also?: QueryKey[] }) {
  const mutationKey = ['save', ...o.patches[0].key]
  const id = hashKey(mutationKey)
  const map = held.get(qc) ?? new Map<string, { server: unknown[]; failed: boolean }>()
  held.set(qc, map)
  const put = (data: unknown, p: Patch<V>, vars: V) => (data === undefined ? undefined : p.apply(data as never, vars))
  const options = {
    mutationKey,
    mutationFn: o.mutationFn,
    scope: { id },
    // The message below is this save's own, so the app-wide one stays quiet.
    meta: { ownToast: true },
    onMutate: async (vars: V) => {
      await Promise.all(o.patches.map((p) => qc.cancelQueries({ queryKey: p.key, exact: true })))
      if (!map.has(id)) map.set(id, { server: o.patches.map((p) => qc.getQueryData(p.key)), failed: false })
      for (const p of o.patches) qc.setQueryData(p.key, (old: unknown) => put(old, p, vars))
    },
    onSuccess: (_data: R, vars: V) => {
      const e = map.get(id)
      if (e) e.server = e.server.map((data, i) => put(data, o.patches[i], vars))
    },
    onError: (error: Error, vars: V) => {
      const e = map.get(id)
      if (e) e.failed = true
      if (!o.failed) return
      const action = {
        label: 'Try again',
        run: () => {
          const { toasts, dismiss } = useToasts.getState()
          for (const t of toasts) if (t.action === action) dismiss(t.id)
          void qc.getMutationCache().build(qc, options).execute(vars).catch(() => {})
        },
      }
      const offline = troubleOf(error, onlineManager.isOnline()) === 'offline'
      toast({ tone: 'bad', title: o.failed, body: offline ? 'No internet connection.' : 'Your change was not saved.', sticky: true, action })
    },
    onSettled: () => {
      // Only the last one on its way tidies up; it still counts itself here.
      if (qc.isMutating({ mutationKey, exact: true }) > 1) return
      const e = map.get(id)
      map.delete(id)
      if (e?.failed) o.patches.forEach((p, i) => qc.setQueryData(p.key, e.server[i]))
      for (const key of [...o.patches.map((p) => p.key), ...(o.also ?? [])]) void qc.invalidateQueries({ queryKey: key })
    },
  }
  return options
}

/** A copy of what one save is doing now. The status must be in the copy: the mutation itself is the same object before
 *  and after it fails, and the list would not be drawn again. */
export const unsentRow = <V,>(m: Mutation<unknown, Error, V>) => ({ id: m.mutationId, vars: m.state.variables as V, at: m.state.submittedAt, status: m.state.status, mutation: m })

/** Sends a failed one again with the same words, in place of the old one. */
export function sendAgain<V>(qc: QueryClient, m: Mutation<unknown, Error, V>) {
  qc.getMutationCache().remove(m as never)
  return qc.getMutationCache().build(qc, m.options).execute(m.state.variables as V).catch(() => {})
}

/** What was written and has not arrived: on its way, or failed and waiting to be sent again. For messages and comments. */
export function useUnsent<V>(mutationKey: QueryKey) {
  const qc = useQueryClient()
  return useMutationState({ filters: { mutationKey, exact: true }, select: (m) => unsentRow(m as unknown as Mutation<unknown, Error, V>) })
    .filter((u) => u.status === 'pending' || u.status === 'error')
    .map((u) => ({ id: u.id, vars: u.vars, at: u.at, failed: u.status === 'error', again: () => void sendAgain(qc, u.mutation) }))
}
