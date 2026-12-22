import { useState } from 'react'
import { Check } from '@phosphor-icons/react'
import { primaryBtn } from '@/components/shared/Field'
import { Avatar, CompactRow, Pager, usePaged } from '@/components/shared/ListCard'
import { SearchField } from '@/components/shared/SearchField'
import { Sheet } from '@/components/shared/Sheet'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { useGroupActions, useMemberDirectory } from '../staff/members-api'

const digits = (s: string) => s.replace(/\D/g, '')

/** Who is in one group: a searchable list of its members, each row opening the member's page, with a Remove button.
 *  "Add members" turns the same sheet into a search over everyone else, to tick several and add them together. */
export function GroupMembersSheet({ group, onClose }: { group: { id: string; name: string } | null; onClose: () => void }) {
  const directory = useMemberDirectory()
  const { add, drop } = useGroupActions()
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null)
  const [result, setResult] = useState<{ added: number; failed: number } | null>(null)
  const everyone = directory.data ?? []
  const members = group ? everyone.filter((m) => m.group_ids.includes(group.id)) : []
  const others = group ? everyone.filter((m) => !m.group_ids.includes(group.id)) : []
  const term = q.trim().toLowerCase()
  const shown = (adding ? others : members).filter((m) => !term || m.full_name.toLowerCase().includes(term) || (digits(term) !== '' && digits(m.phone ?? '').includes(digits(term))))
  const paged = usePaged(shown)
  const chosen = picked.filter((id) => others.some((m) => m.user_id === id))
  const title = !group ? 'Group' : adding ? `Add to ${group.name}` : `${group.name} (${members.length})`
  const search = (v: string) => { setQ(v); paged.setPage(0) }
  const show = (on: boolean) => { setAdding(on); setPicked([]); setResult(null); search('') }
  const close = () => {
    // Stays open while saving so the outcome is seen; offline (paused) saves must not trap the person.
    if (saving && !add.isPaused) return
    show(false)
    onClose()
  }
  const toggle = (id: string) => { if (!saving) setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])) }
  const save = async () => {
    const ids = chosen
    const failed: string[] = []
    setResult(null)
    // Ten at a time: quick enough for a long list, and the count moves as it goes.
    for (let i = 0; i < ids.length; i += 10) {
      setSaving({ done: i, total: ids.length })
      const batch = ids.slice(i, i + 10)
      const outcomes = await Promise.allSettled(batch.map((memberId) => add.mutateAsync({ groupId: group!.id, memberId })))
      failed.push(...batch.filter((_, j) => outcomes[j].status === 'rejected'))
    }
    setSaving(null)
    setPicked(failed)
    if (failed.length) setResult({ added: ids.length - failed.length, failed: failed.length })
    else show(false)
  }
  const footer = adding ? (
    <>
      <button type="button" disabled={!!saving} onClick={() => show(false)} className={btn('secondary', 'lg')}>Back to members</button>
      <button type="button" disabled={chosen.length === 0 || !!saving} onClick={save} className={primaryBtn}>
        {saving ? <><Spinner />Adding {saving.done} of {saving.total}…</> : chosen.length === 0 ? 'Add members' : `Add ${chosen.length} ${chosen.length === 1 ? 'member' : 'members'}`}
      </button>
    </>
  ) : members.length > 0 ? (
    <button type="button" onClick={() => show(true)} className={primaryBtn}>Add members</button>
  ) : undefined

  return (
    <Sheet open={!!group} onClose={close} title={title} footer={directory.isSuccess ? footer : undefined}>
      {directory.isPending ? (
        <ListSkeleton rows={4} label="Loading members" />
      ) : directory.isError ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
          <p className="font-semibold">Couldn't load this</p>
          <button type="button" onClick={() => directory.refetch()} className="mt-3 inline-flex h-11 items-center rounded-full border px-4 text-base">Try again</button>
        </div>
      ) : adding ? (
        <div className="flex flex-col gap-3">
          <SearchField label="Search members to add" placeholder="Search name or phone" value={q} onChange={search} />
          {result && <p role="alert" className="text-base text-[var(--danger)]">{result.added} added. Couldn't add {result.failed}; still selected, try again.</p>}
          {shown.length === 0 ? (
            <p className="p-4 text-base text-muted-foreground">{others.length === 0 ? 'Everyone is already in this group' : `No one matches “${q.trim()}”`}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {paged.rows.map((m) => {
                const on = picked.includes(m.user_id)
                return (
                  <CompactRow
                    key={m.user_id}
                    avatar={<Avatar name={m.full_name} path={m.avatar_path} />}
                    title={m.full_name}
                    meta={m.phone || undefined}
                    selected={on}
                    onSelect={() => toggle(m.user_id)}
                    // The whole row is the control; the tick is the same choice for a tap on the circle.
                    action={
                      <span aria-hidden="true" onClick={() => toggle(m.user_id)} className="grid size-11 cursor-pointer place-items-center">
                        <span className={`grid size-6 place-items-center rounded-full border ${on ? 'border-accent bg-accent text-accent-foreground' : 'border-[var(--border-strong)]'}`}>
                          {on && <Check size={16} weight="bold" />}
                        </span>
                      </span>
                    }
                  />
                )
              })}
            </ul>
          )}
          <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
        </div>
      ) : members.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-[var(--radius-lg)] border border-dashed p-4">
          <p className="text-base">No one is in this group yet.</p>
          <button type="button" onClick={() => show(true)} className={primaryBtn}>Add members</button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <SearchField label="Search this group" placeholder="Search name or phone" value={q} onChange={search} />
          {drop.isError && <p role="alert" className="text-base text-[var(--danger)]">That didn't work. Try again.</p>}
          {shown.length === 0 ? (
            <p className="p-4 text-base text-muted-foreground">No one matches “{q.trim()}”</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {paged.rows.map((m) => (
                <CompactRow
                  key={m.user_id}
                  avatar={<Avatar name={m.full_name} path={m.avatar_path} />}
                  title={m.full_name}
                  meta={m.phone || undefined}
                  to={`/owner/members/${m.user_id}`}
                  action={
                    <button
                      type="button"
                      disabled={drop.isPending}
                      onClick={() => drop.mutate({ groupId: group!.id, memberId: m.user_id })}
                      aria-label={`Remove ${m.full_name} from ${group!.name}`}
                      className="h-11 rounded-full border px-4 text-base font-medium hover:bg-foreground/10 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  }
                />
              ))}
            </ul>
          )}
          <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
        </div>
      )}
    </Sheet>
  )
}
