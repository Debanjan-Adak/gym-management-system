import { useSearchParams } from 'react-router'
import { todayIst } from './ist'

/** The day a page shows, kept in the address (?day=), never past today. The title row and the page read the same one. */
export function useDayParam() {
  const [params, setParams] = useSearchParams()
  const today = todayIst()
  const raw = params.get('day')
  const date = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw <= today ? raw : today
  const setDate = (d: string) => setParams((p) => { p.set('day', d); return p }, { replace: true })
  return { date, today, setDate }
}
