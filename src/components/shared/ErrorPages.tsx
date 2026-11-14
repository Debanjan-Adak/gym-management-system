import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { primaryBtn } from './Field'

function Screen({ code, title, children }: { code: string; title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-10">
      <p className="font-heading text-8xl font-black leading-none text-accent" aria-hidden="true">{code}</p>
      <h1 className="text-4xl font-black">{title}</h1>
      {children}
    </main>
  )
}

const linkBtn = `${primaryBtn} inline-flex items-center justify-center`

/** Shown for any address the app does not have. */
export function NotFoundPage() {
  return (
    <Screen code="404" title="Page not found">
      <p className="text-muted-foreground">That page doesn't exist, or the link is out of date.</p>
      <Link to="/" className={linkBtn}>Go to the home page</Link>
      <button type="button" onClick={() => window.history.back()} className="min-h-12 self-start text-sm underline">Go back</button>
    </Screen>
  )
}

/** Shown when something in the app breaks while a page is loading or rendering. */
export function RouteError() {
  const error = useRouteError()

  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />

  // Technical detail is for developers only; people never see it in a real build.
  const detail = import.meta.env.DEV && error instanceof Error ? error.message : null

  return (
    <Screen code="Oops" title="Something went wrong">
      <p className="text-muted-foreground">The page hit a problem. Your data is safe. Reloading usually fixes it.</p>
      <button type="button" onClick={() => window.location.reload()} className={primaryBtn}>Reload the page</button>
      <a href="/" className="inline-flex min-h-12 items-center self-start text-sm underline">Go to the home page</a>
      {detail && <pre className="mt-2 overflow-x-auto rounded-md bg-secondary p-3 text-xs">{detail}</pre>}
    </Screen>
  )
}
