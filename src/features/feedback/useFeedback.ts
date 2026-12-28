import { useState } from 'react'
import { useLocation } from 'react-router'
import { cameFrom, roleOf } from './places'

/** For a menu that opens the feedback window itself. Call it in the menu page: the page the person came from is read
 *  as that page first draws. */
export function useFeedback() {
  const { pathname } = useLocation()
  const [from] = useState(() => cameFrom(roleOf(pathname), sessionStorage.getItem('markr.navTrail'), pathname))
  const [open, setOpen] = useState(false)
  return { show: () => setOpen(true), sheet: { open, onClose: () => setOpen(false), from } }
}
