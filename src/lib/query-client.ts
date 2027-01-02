import { MutationCache, onlineManager, QueryClient } from '@tanstack/react-query'
import { isNetworkError } from './offline/network'
import { KEEP_MS } from './offline/saved'
import { toast } from './toast'
import { troubleOf, UNAVAILABLE_TITLE } from './trouble'

export const queryClient = new QueryClient({
  defaultOptions: {
    // 'always': without internet a request fails at once instead of waiting paused. The page keeps its last result, and a
    // save says it failed rather than spinning or going out hours later.
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true, networkMode: 'always', refetchOnReconnect: true, gcTime: KEEP_MS },
    mutations: { networkMode: 'always' },
  },
  mutationCache: new MutationCache({
    onError: (error, _vars, _context, mutation) => {
      // A save that shows at once says for itself what was not saved (lib/optimistic.ts).
      if (mutation.meta?.ownToast) return
      const trouble = troubleOf(error, onlineManager.isOnline())
      if (trouble === 'other') return
      // A request that timed out may still have arrived, so it is not called unsaved.
      toast(/timed out|TimeoutError|HTTP_504/i.test(`${error.name} ${error.message} ${(error as { code?: string }).code}`)
        ? { tone: 'bad', title: 'No answer', body: 'Check whether it was saved before trying again.' }
        : trouble === 'unavailable'
          ? { tone: 'bad', title: UNAVAILABLE_TITLE, body: 'Not saved. Your records are safe. Try again.' }
          : { tone: 'bad', title: 'Not saved', body: 'No internet connection. Try again when you are back online.' })
    },
  }),
})
// These hold signed links that run out, so they are not held in memory for days.
for (const key of [['staff', 'photo'], ['community']]) queryClient.setQueryDefaults(key, { gcTime: 5 * 60_000 })

if (typeof window !== 'undefined') {
  onlineManager.setOnline(navigator.onLine) // it assumes online, so an app opened offline would never hear the return
  // A wifi with no internet behind it fires no event: ask again every few seconds for what failed.
  setInterval(() => {
    if (!navigator.onLine || document.hidden) return
    void queryClient.refetchQueries({ type: 'active', predicate: (q) => isNetworkError(q.state.error) }, { cancelRefetch: false })
  }, 10_000)
}
