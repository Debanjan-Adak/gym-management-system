import { useState } from 'react'
import { Check, X } from '@phosphor-icons/react'
import { Row } from '@/components/kit'
import { primaryBtn } from '@/components/shared/Field'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { SearchField, STICKY_PAGE, STICKY_SHEET } from '@/components/shared/SearchField'
import { useUnsaved, Window } from '@/components/shared/Window'
import { toast } from '@/lib/toast'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { useFingerprintIds, useGroupActions, useMemberDirectory } from '../staff/members-api'
import { searchMembers } from '../staff/member-search'

function Unsaved({ on }: { on: boolean }) { useUnsaved(on); return null }

/** Who is in one group: a searchable list of its members, each row opening the member's page, with a Remove button.
 *  "Add members" turns the same place into a search over everyone else, to tick several and add them together.
 *  A window on phones; with `inline` (PC) a panel beside the list of groups. */
export function GroupMembersSheet({ group, onClose, inline }: { group: { id: string; name: string } | null; onClose: () => void; inline?: boolean }) {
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
  const fingerIds = useFingerprintIds().data
  const shown = searchMembers(q, adding ? others : members, (m) => ({ name: m.full_name ?? m.email, phone: m.phone, ids: fingerIds?.get(m.user_id) }))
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
      <button type="button" disabled={!!saving} onClick={() => show(false)} className={btn('secondary', 'lg')}>Back</button>
      <button type="button" disabled={chosen.length === 0 || !!saving} onClick={save} className={primaryBtn}>
        {saving ? <><Spinner />Adding {saving.done} of {saving.total}…</> : chosen.length === 0 ? 'Add members' : `Add ${chosen.length} ${chosen.length === 1 ? 'member' : 'members'}`}
      </button>
    </>
  ) : members.length > 0 ? (
    <button type="button" onClick={() => show(true)} className={primaryBtn}>Add members</button>
  ) : undefined

  const sticky = `${inline ? STICKY_PAGE : STICKY_SHEET} -my-2`
  const body = directory.isPending ? (
    <ListSkeleton rows={4} label="Loading members" />
  ) : directory.isLoadingError ? (
    <div role="alert" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
      <p className="font-semibold">Couldn't load this</p>
      <button type="button" onClick={() => directory.refetch()} className={btn('secondary', 'md', 'mt-3')}>Try again</button>
    </div>
  ) : adding ? (
    <div className="flex flex-col gap-3">
      <div className={sticky}><SearchField label="Search members to add" placeholder="Name or ID" value={q} onChange={search} /></div>
      {result && <p role="alert" className="text-base text-[var(--danger)]">{result.added} added. Couldn't add {result.failed}; still selected, try again.</p>}
      {shown.length === 0 ? (
        <p className="p-4 text-base text-muted-foreground">{others.length === 0 ? 'Everyone is already in this group' : `No one matches “${q.trim()}”`}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {paged.rows.map((m) => {
            const on = picked.includes(m.user_id)
            return (
              <Row
                key={m.user_id}
                avatar={<Avatar name={m.full_name} path={m.avatar_path} />}
                title={m.full_name ?? 'Member'}
                line={m.phone || undefined}
                onClick={() => toggle(m.user_id)}
                // The whole row is the control; the tick is the same choice for a tap on the circle.
                menu={
                  <button type="button" aria-pressed={on} aria-label={`Select ${m.full_name}`} onClick={() => toggle(m.user_id)} className="grid size-11 shrink-0 place-items-center rounded-full">
                    <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full border-2 ${on ? 'border-accent bg-accent text-accent-foreground' : 'border-[var(--border-strong)]'}`}>
                      {on && <Check size={16} weight="bold" />}
                    </span>
                  </button>
                }
              />
            )
          })}
        </ul>
      )}
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </div>
  ) : members.length === 0 ? (
    <div className="kit-tone-ink kit-card flex flex-col items-start gap-3 rounded-[var(--radius-lg)] p-4">
      <p className="text-base">No one is in this group yet.</p>
      <button type="button" onClick={() => show(true)} className={primaryBtn}>Add members</button>
    </div>
  ) : (
    <div className="flex flex-col gap-3">
      <div className={sticky}><SearchField label="Search this group" placeholder="Name or ID" value={q} onChange={search} /></div>
      {drop.isError && <p role="alert" className="text-base text-[var(--danger)]">That didn't work. Try again.</p>}
      {shown.length === 0 ? (
        <p className="p-4 text-base text-muted-foreground">No one matches “{q.trim()}”</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {paged.rows.map((m) => (
            <Row
              key={m.user_id}
              avatar={<Avatar name={m.full_name} path={m.avatar_path} />}
              title={m.full_name ?? 'Member'}
              line={m.phone || undefined}
              to={`/owner/members/${m.user_id}`}
              menu={
                <button
                  type="button"
                  disabled={drop.isPending}
                  onClick={() => {
                    const who = { groupId: group!.id, memberId: m.user_id }
                    drop.mutate(who, { onSuccess: () => toast({ tone: 'done', title: `Removed from ${group!.name}`, body: m.full_name ?? undefined, action: { label: 'Undo', run: () => add.mutate(who) } }) })
                  }}
                  aria-label={`Remove ${m.full_name} from ${group!.name}`}
                  className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-foreground/10 disabled:opacity-50"
                >
                  <X size={20} weight="bold" aria-hidden="true" />
                </button>
              }
            />
          ))}
        </ul>
      )}
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </div>
  )

  if (inline) {
    if (!group) return null
    return (
      <section aria-label={title} className="flex min-w-0 flex-col gap-2">
        {/* The buttons sit on the title line. */}
        <div className="flex min-h-12 items-center gap-2">
          <h2 className="mr-auto min-w-0 truncate text-lg font-extrabold">{title}</h2>
          {!!directory.data && footer}
        </div>
        {body}
      </section>
    )
  }

  return (
    <Window open={!!group} onClose={close} title={title} footer={directory.data ? footer : undefined}>
      <Unsaved on={chosen.length > 0 && !saving} />
      {body}
    </Window>
  )
}
