import { createContext, useContext, useEffect, useRef, useState, type ComponentProps } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ConfirmSheet } from './ConfirmSheet'
import { Sheet } from './Sheet'

const Unsaved = createContext<{ current: boolean }>({ current: false })

/** A form inside a Window says whether something typed is not saved yet; the window then asks before it closes. */
export function useUnsaved(dirty: boolean) {
  const flag = useContext(Unsaved)
  useEffect(() => {
    flag.current = dirty
    return () => { flag.current = false }
  }, [dirty, flag])
}

/** A Sheet that never throws away typed changes without asking: close, back, Escape and the scrim all ask first. */
export function Window({ onClose, onBack, children, ...sheet }: ComponentProps<typeof Sheet>) {
  const flag = useRef(false)
  const [leaving, setLeaving] = useState<(() => void) | null>(null)
  const guard = (go: () => void) => () => (flag.current ? setLeaving(() => go) : go())
  return (
    <>
      <Sheet {...sheet} onClose={guard(onClose)} onBack={onBack && guard(onBack)}><Unsaved value={flag}>{children}</Unsaved></Sheet>
      <ConfirmSheet open={!!leaving} title="Leave without saving?" body="Your changes will be lost." confirmLabel="Leave" danger
        onConfirm={() => { flag.current = false; setLeaving(null); leaving?.() }} onClose={() => setLeaving(null)} />
    </>
  )
}

/** For an item that opens over its list at its own address (plans/:id inside plans): goes back to the list. Opened straight
 *  from the address there is nothing behind it, so it goes up to the list instead. */
export function useCloseToList() {
  const navigate = useNavigate()
  const { key } = useLocation()
  return () => void (key === 'default' ? navigate('..', { replace: true }) : navigate(-1))
}
