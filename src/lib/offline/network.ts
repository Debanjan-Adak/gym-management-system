/** True when a request never got an answer: no internet, a dead wifi, a timeout. A 4xx, a 5xx or a row-level security refusal is an answer. */
export function isNetworkError(e: unknown) {
  if (!e) return false
  const { name, message } = e as { name?: string; message?: string }
  return /failed to fetch|networkerror|load failed|fetch failed|failed to send a request|signal timed out|TimeoutError|AuthRetryableFetchError|^no connection/i
    .test(`${name === 'Error' ? '' : name ?? ''} ${message ?? ''}`.trim())
}
