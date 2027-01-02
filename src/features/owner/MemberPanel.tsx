import { ArrowsOutSimple } from '@phosphor-icons/react'
import { useState, type MouseEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { isWide, useWide } from '@/lib/useWide'
import { MemberDetail } from './MemberDetailPage'

export { useWide }

/** On PC a member opens in a panel over the list, with the id in the URL (?member=), so Back, reload and a shared link
 *  work. Put `onClickCapture` on an element around the list (rows stay real links to members/:id), and `element`
 *  outside that element. Below lg nothing changes: the link opens the page. `desk` is the reception view. */
export function useMemberPanel(desk = false) {
  const [params, setParams] = useSearchParams()
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  const wide = useWide()
  const id = params.get('member')
  // Kept while the panel slides out.
  const [shown, setShown] = useState(id)
  if (id && id !== shown) setShown(id)
  // Arrived with a member already open (a link, reload, Back from the full page): it does not slide in.
  const [still, setStill] = useState(!!id)
  if (still && !id) setStill(false)
  // The panel is headed by the member's name, told by the member's page once it has it.
  const [name, setName] = useState<string | null>(null)

  const open = (member: string) => setParams((p) => { p.set('member', member); p.delete('tab'); return p }, { state: { panel: true } })
  const close = () => {
    // Opened from this list: step back, so the history has no extra entry. Opened from a link: just drop the id.
    if ((state as { panel?: boolean } | null)?.panel) navigate(-1)
    else setParams((p) => { p.delete('member'); p.delete('tab'); return p }, { replace: true })
  }
  const onClickCapture = (e: MouseEvent) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !isWide()) return
    const link = (e.target as HTMLElement).closest('a')
    const member = link?.pathname.startsWith(`${pathname}/`) ? link.pathname.slice(pathname.length + 1) : ''
    if (!/^[0-9a-f-]{36}$/i.test(member)) return
    e.preventDefault()
    open(member)
  }

  const tab = params.get('tab')
  const element = id && !wide ? <Navigate to={`${pathname}/${id}`} replace /> : (
    <Sheet
      open={!!id}
      still={still}
      onClose={close}
      title={name || 'Member'}
      size="panel"
      actions={<Link to={`${pathname}/${shown}${tab ? `?tab=${tab}` : ''}`} className={btn('secondary', 'sm')}><ArrowsOutSimple weight="bold" aria-hidden="true" />Open full page</Link>}
    >
      {shown && <MemberDetail key={shown} id={shown} desk={desk} onName={setName} />}
    </Sheet>
  )
  return { open, onClickCapture, element }
}
