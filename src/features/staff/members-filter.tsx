import { useQuery } from '@tanstack/react-query'
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import { FilterChips, FilterPick } from '@/components/shared/FilterChips'
import { dateWords } from '@/lib/date-words'
import { supabase } from '@/lib/supabase/client'
import { fetchAll } from '@/lib/supabase/fetchAll'
import { useDirectory } from '../owner/api'
import { useTrainerClients } from '../owner/people-api'
import { classLabel, idLabel, useFingerprintIds, useGroups, useMemberDirectory, type DirectoryRow } from './members-api'

type Kind = 'GYM' | 'YOGA'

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

/** The members list for the owner and the front desk, with one search box that matches anything about a member and the
 *  filters as pills: gym or yoga, plan, group, trainer. Each page adds its own status and sort. */
export function useMemberList() {
  const directory = useMemberDirectory()
  const groups = useGroups()
  const kinds = usePlanKinds()
  const clients = useTrainerClients()
  const people = useDirectory()
  const fingerIds = useFingerprintIds()
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind | null>(null)
  const [plan, setPlan] = useState('all')
  const [group, setGroup] = useState('all')
  const [trainer, setTrainer] = useState('all')
  const words = useDeferredValue(q).toLowerCase().split(/\s+/).filter(Boolean)

  const members = useMemo(() => {
    const groupName = new Map((groups.data ?? []).map((g) => [g.id, g.name]))
    const trainersOf = new Map<string, string[]>()
    for (const c of clients.data ?? []) trainersOf.set(c.member_user_id, [...(trainersOf.get(c.member_user_id) ?? []), c.trainer_user_id])
    return (directory.data ?? []).map((row) => {
      const trainers = trainersOf.get(row.user_id) ?? []
      const planKind = row.sub_plan ? kinds.data?.get(`${row.user_id}|${row.sub_plan}`) ?? '' : ''
      return {
        row, trainers, planKind,
        text: [
          row.full_name, row.email, row.phone, idLabel(fingerIds.data?.get(row.user_id)), row.sub_plan, dateWords(row.sub_end), classLabel(row),
          planKind.includes('YOGA') && 'yoga', ...row.group_ids.map((g) => groupName.get(g)), ...trainers.map((t) => people.data?.get(t)?.full_name),
        ].filter(Boolean).join(' ').toLowerCase(),
      }
    })
  }, [directory.data, groups.data, kinds.data, clients.data, people.data, fingerIds.data])

  const rows: DirectoryRow[] = members.filter((m) =>
    // A gym + yoga plan counts as both.
    (!kind || m.planKind.split('_').includes(kind)) && (plan === 'all' || m.row.sub_plan === plan) &&
    (group === 'all' || m.row.group_ids.includes(group)) && (trainer === 'all' || m.trainers.includes(trainer)) &&
    words.every((w) => m.text.includes(w))).map((m) => m.row)

  const plans = [...new Set(members.flatMap((m) => m.row.sub_plan ?? []))].sort()
  const trainerIds = [...new Set(members.flatMap((m) => m.trainers))]
  const byPlan = plans.length > 1 && <FilterPick label="Plan" usual="all" value={plan} onChange={setPlan} options={[{ value: 'all', label: 'All plans' }, ...plans.map((p) => ({ value: p, label: p }))]} />
  const byGroup = !!groups.data?.length && <FilterPick label="Group" usual="all" value={group} onChange={setGroup} options={[{ value: 'all', label: 'All groups' }, ...groups.data.map((g) => ({ value: g.id, label: g.name }))]} />
  const filters: ReactNode = (
    <>
      {kinds.data && <FilterChips<Kind> value={kind} onChange={setKind} options={[{ value: 'GYM', label: 'Gym' }, { value: 'YOGA', label: 'Yoga' }]} />}
      {byPlan}
      {byGroup}
      {trainerIds.length > 0 && <FilterPick label="Trainer" usual="all" value={trainer} onChange={setTrainer} options={[{ value: 'all', label: 'All trainers' }, ...trainerIds.map((t) => ({ value: t, label: people.data?.get(t)?.full_name ?? 'Trainer' }))]} />}
    </>
  )
  return {
    directory, fingerIds, rows, q, setQ, filters,
    /** A phone shows only the two that are used most. */
    phoneFilters: <>{byPlan}{byGroup}</>,
    filtered: !!kind || plan !== 'all' || group !== 'all' || trainer !== 'all' || q !== '',
    clear: () => { setQ(''); setKind(null); setPlan('all'); setGroup('all'); setTrainer('all') },
  }
}

/** Shown after the pills only while something is filtered. */
export function ClearFilters({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} className="h-11 rounded-full px-4 text-base font-bold text-muted-foreground hover:text-foreground">Clear</button>
}
