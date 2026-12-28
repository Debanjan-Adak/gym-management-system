import { SlidersHorizontal } from '@phosphor-icons/react'
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SelectField } from '@/components/shared/Field'
import { Choice } from '@/components/shared/FormParts'
import { Sheet } from '@/components/shared/Sheet'
import { btn, countBadge } from '@/components/shared/styles'
import { supabase } from '@/lib/supabase/client'
import { fetchAll } from '@/lib/supabase/fetchAll'
import { useDirectory } from '../owner/api'
import { useTrainerClients } from '../owner/people-api'
import { useFingerprintIds, useGroups, useMemberDirectory, type DirectoryRow } from './members-api'
import { searchMembers } from './member-search'

type Kind = 'all' | 'GYM' | 'YOGA'

/** Gym, yoga or both, for each plan a member has had: the directory gives a plan's name but not its kind. */
function usePlanKinds() {
  return useQuery({
    queryKey: ['staff', 'plan-kinds'],
    queryFn: async () => {
      const rows = await fetchAll((a, b) => supabase.from('subscriptions').select('member_user_id, plan_name_snapshot, plan_kind').order('id').range(a, b))
      return new Map(rows.map((r) => [`${r.member_user_id}|${r.plan_name_snapshot}`, r.plan_kind]))
    },
  })
}

/** The members list for the owner and the front desk: one search (name or ID) and the filters behind one button.
 *  Each page adds its own status. */
export function useMemberList() {
  const directory = useMemberDirectory()
  const groups = useGroups()
  const kinds = usePlanKinds()
  const clients = useTrainerClients()
  const people = useDirectory()
  const fingerIds = useFingerprintIds()
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const [plan, setPlan] = useState('all')
  const [group, setGroup] = useState('all')
  const [trainer, setTrainer] = useState('all')
  const query = useDeferredValue(q)

  const trainersOf = useMemo(() => {
    const by = new Map<string, string[]>()
    for (const c of clients.data ?? []) by.set(c.member_user_id, [...(by.get(c.member_user_id) ?? []), c.trainer_user_id])
    return by
  }, [clients.data])

  /** Search matches only, an exact ID first. Pages sort, then put their rows through this again. */
  const ranked = (rows: DirectoryRow[]) => searchMembers(query, rows, (m) => ({ name: m.full_name ?? m.email, phone: m.phone, ids: fingerIds.data?.get(m.user_id) }))
  const all = directory.data ?? []
  const rows = ranked(all.filter((m) =>
    // A gym + yoga plan counts as both.
    (kind === 'all' || (kinds.data?.get(`${m.user_id}|${m.sub_plan}`) ?? '').split('_').includes(kind)) &&
    (plan === 'all' || m.sub_plan === plan) && (group === 'all' || m.group_ids.includes(group)) &&
    (trainer === 'all' || !!trainersOf.get(m.user_id)?.includes(trainer))))

  const plans = [...new Set(all.flatMap((m) => m.sub_plan ?? []))].sort()
  const trainerIds = [...new Set([...trainersOf.values()].flat())]
  /** The fields of the filter window. */
  const fields: ReactNode = (
    <>
      <Choice<Kind> label="Gym or yoga" value={kind} onChange={setKind} options={[{ value: 'all', label: 'Both' }, { value: 'GYM', label: 'Gym' }, { value: 'YOGA', label: 'Yoga' }]} />
      {plans.length > 0 && <SelectField label="Plan" value={plan} onChange={(e) => setPlan(e.target.value)}>
        <option value="all">All plans</option>{plans.map((p) => <option key={p} value={p}>{p}</option>)}
      </SelectField>}
      {!!groups.data?.length && <SelectField label="Group" value={group} onChange={(e) => setGroup(e.target.value)}>
        <option value="all">All groups</option>{groups.data.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
      </SelectField>}
      {trainerIds.length > 0 && <SelectField label="Trainer" value={trainer} onChange={(e) => setTrainer(e.target.value)}>
        <option value="all">All trainers</option>{trainerIds.map((t) => <option key={t} value={t}>{people.data?.get(t)?.full_name ?? 'Trainer'}</option>)}
      </SelectField>}
    </>
  )
  const count = [kind, plan, group, trainer].filter((v) => v !== 'all').length
  return {
    directory, fingerIds, rows, ranked, q, setQ, fields, count,
    filtered: count > 0 || q !== '',
    clearFilters: () => { setKind('all'); setPlan('all'); setGroup('all'); setTrainer('all') },
    clear: () => { setQ(''); setKind('all'); setPlan('all'); setGroup('all'); setTrainer('all') },
  }
}

/** The one Filters button: how many are on, and a window with every filter and Clear. `extra` are a page's own fields. */
export function MemberFilters({ list, extra, extraCount = 0, onClearExtra, shown }: {
  list: ReturnType<typeof useMemberList>; extra?: ReactNode; extraCount?: number; onClearExtra?: () => void
  /** How many members the filters leave. */
  shown: number
}) {
  const [open, setOpen] = useState(false)
  const count = list.count + extraCount
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="kit-pill flex h-11 items-center justify-center gap-2 rounded-full px-4 text-base font-bold">
        <SlidersHorizontal size={20} weight="fill" aria-hidden="true" />Filters
        {count > 0 && <span className={countBadge}>{count}<span className="sr-only"> on</span></span>}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Filters" footer={
        <div className="flex w-full gap-2">
          <button type="button" disabled={!count} onClick={() => { list.clearFilters(); onClearExtra?.() }} className={btn('secondary', 'lg')}>Clear</button>
          <button type="button" onClick={() => setOpen(false)} className={btn('primary', 'lg', 'flex-1')}>Show {shown}</button>
        </div>
      }>
        <div className="flex flex-col gap-4">
          {list.fields}
          {extra}
        </div>
      </Sheet>
    </>
  )
}
