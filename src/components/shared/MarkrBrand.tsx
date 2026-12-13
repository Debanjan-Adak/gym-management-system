import { MARKR_LOGO } from '@/lib/brand'

/** The markr. wordmark at the top right of every signed-in screen. `className` sets the width so it lines up
 *  with the page column of each layout. */
export function MarkrBrand({ className = '' }: { className?: string }) {
  return (
    <div className={`mx-auto flex justify-end px-4 pt-3 lg:px-12 lg:pt-5 ${className}`}>
      <img src={MARKR_LOGO} alt="markr." width={68} height={20} className="h-5 w-auto" />
    </div>
  )
}
