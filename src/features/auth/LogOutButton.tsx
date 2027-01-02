import { SignOut } from '@phosphor-icons/react'
import { btn } from '@/components/shared/styles'
import { useAuth } from './AuthProvider'

/** The one way out of the app, the same on every role's account page: a solid red bar, so nobody has to look for it. */
export function LogOutButton({ className = '', quiet }: { className?: string; /** A plain button of its own width, at the left. */ quiet?: boolean }) {
  const { signOut } = useAuth()
  return (
    <button type="button" onClick={() => void signOut()} className={quiet ? btn('secondary', 'lg', `self-start ${className}`) : btn('dangerSolid', 'cta', `w-full ${className}`)}>
      <SignOut weight="bold" aria-hidden="true" />Log out
    </button>
  )
}
