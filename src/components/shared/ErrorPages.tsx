import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { troubleOf } from '@/lib/trouble'
import { primaryBtn } from './Field'
import { Unavailable } from './Unavailable'

function Screen({ code, title, children }: { code: string; title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-12">
      <p className="font-heading text-8xl font-black leading-none text-accent" aria-hidden="true">{code}</p>
      <h1 className="text-balance text-4xl font-black">{title}</h1>
      {children}
    </main>
  )
}

const linkBtn = `${primaryBtn} inline-flex items-center justify-center`

/** Shown for any address the app does not have. */
export function NotFoundPage() {
  return (
    <Screen code="404" title="Page not found">
      <Link to="/" className={linkBtn}>Go to the home page</Link>
      <button type="button" onClick={() => window.history.back()} className="min-h-12 self-start text-sm underline">Go back</button>
    </Screen>
  )
}

/** Shown when something in the app breaks while a page is loading or rendering. */
export function RouteError() {
  const error = useRouteError()

  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />

  // The server or the connection, not the app: say which, and that nothing is lost.
  if (troubleOf(error) !== 'other') return <Unavailable page error={error} onRetry={() => window.location.reload()} />

  // Technical detail is for developers only; people never see it in a real build.
  const detail = import.meta.env.DEV && error instanceof Error ? error.message : null

  return (
    <Screen code="Error" title="Something went wrong">
      <p className="text-muted-foreground">Try reloading the page</p>
      <button type="button" onClick={() => window.location.reload()} className={primaryBtn}>Reload the page</button>
      <a href="/" className="inline-flex min-h-12 items-center self-start text-sm underline">Go to the home page</a>
      {detail && <pre className="mt-2 overflow-x-auto rounded-md bg-secondary p-3 text-xs">{detail}</pre>}
    </Screen>
  )
}
