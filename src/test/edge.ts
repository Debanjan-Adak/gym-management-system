import { vi } from 'vitest'

// Runs a real Edge Function handler in Node. Only its two edges are faked: the Deno runtime and the database client.
// The test file mocks the client's import with `createClient: () => edge.client`.

export type Query = { table: string; calls: [string, ...unknown[]][] }
export type Reply = { data?: unknown; error?: unknown }

/** A stand-in client. `answer` gets each finished query; `rpc` gets each database function call. */
export function fakeClient(o: { userId?: string; answer?: (q: Query) => Reply; rpc?: (name: string, args: unknown) => Reply; auth?: object }) {
  const from = (table: string) => {
    const query: Query = { table, calls: [] }
    const chain: object = new Proxy({}, {
      get: (_, method: string) => method === 'then'
        ? (ok: (r: Reply) => unknown) => ok({ data: null, error: null, ...o.answer?.(query) })
        : (...args: unknown[]) => { query.calls.push([method, ...args]); return chain },
    })
    return chain
  }
  return {
    from,
    rpc: async (name: string, args: unknown) => ({ data: null, error: null, ...o.rpc?.(name, args) }),
    auth: { getUser: async () => ({ data: { user: o.userId ? { id: o.userId } : null }, error: null }), ...o.auth },
  }
}

/** Loads a fresh copy of supabase/functions/<name> and returns its request handler. */
export async function loadFunction(name: string, env: Record<string, string> = {}) {
  vi.resetModules()
  let handler: ((req: Request) => Promise<Response>) | undefined
  vi.stubGlobal('Deno', { env: { get: (k: string) => env[k] ?? (k.startsWith('SUPABASE_') ? 'test' : undefined) }, serve: (f: typeof handler) => { handler = f } })
  // A path held in a variable keeps Deno code out of the app's type check.
  const file = `../../supabase/functions/${name}/index.ts`
  await import(/* @vite-ignore */ file)
  return handler!
}

export const post = (body: unknown, headers: Record<string, string> = { Authorization: 'Bearer test' }) =>
  new Request('https://edge.test', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) })
