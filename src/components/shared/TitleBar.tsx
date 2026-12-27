import type { ReactNode } from 'react'

/** The title row of a page. On a phone it stays at the top while the page scrolls, and everything in it shrinks (`data-stuck` in
 *  index.css, set by AppShell). Only its look changes, never its height, so the page under it does not jump. */
export function TitleBar({ children }: { children: ReactNode }) {
  return (
    <div data-title-bar className="max-lg:sticky max-lg:top-[var(--title-top,auto)] max-lg:z-20 max-lg:-mx-4 max-lg:-mt-2 max-lg:mb-3 max-lg:px-4 max-lg:py-1 lg:contents">
      {children}
    </div>
  )
}
