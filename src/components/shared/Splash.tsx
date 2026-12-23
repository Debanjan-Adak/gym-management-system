import { MarkrWord } from './MarkrBrand'

/** While the app opens and finds out who is signed in: the logo, not the outline of a page that may not come. */
export function Splash() {
  return (
    <div role="status" aria-label="Opening" className="grid min-h-dvh place-items-center">
      <span className="splash relative">
        <span aria-hidden="true" className="login-glow absolute inset-0"><MarkrWord className="text-7xl" /></span>
        <MarkrWord className="relative text-7xl" />
      </span>
    </div>
  )
}
