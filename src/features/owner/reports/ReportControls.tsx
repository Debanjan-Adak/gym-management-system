import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Where a report's own controls (day, period, months) go: on the same row as the report tabs, to their right. */
export const ControlsSlot = createContext<HTMLElement | null>(null)

/** A report's controls, placed beside the report tabs. Rendered in place when there is no slot. */
export function ReportControls({ children }: { children: ReactNode }) {
  const slot = useContext(ControlsSlot)
  return slot ? createPortal(children, slot) : <div className="mb-4 flex flex-wrap items-center gap-3">{children}</div>
}
