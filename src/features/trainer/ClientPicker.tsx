import { useState } from 'react'
import { Avatar } from '@/components/shared/ListCard'
import { SearchField, STICKY_SHEET } from '@/components/shared/SearchField'
import { btn } from '@/components/shared/styles'
import type { useMyClients } from './trainer-api'

type Client = NonNullable<ReturnType<typeof useMyClients>['data']>[number]
const SHOWN = 6
const nameOf = (c: Client) => c.full_name ?? c.email ?? 'Client'

/** Who it is for: search, then tap a face. Once picked it folds to that one person, with Change beside it. */
export function ClientPicker({ clients, value, onPick }: { clients: Client[]; value: string; onPick: (memberId: string) => void }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(!value)
  const picked = clients.find((c) => c.member_user_id === value)
  const row = 'flex min-h-14 w-full items-center gap-3 rounded-[var(--radius-md)] px-3 text-left text-base font-bold'

  if (picked && !open) {
    return (
      <div className={`${row} bg-secondary`}>
        <Avatar name={nameOf(picked)} path={picked.avatar_path} />
        <span className="min-w-0 flex-1 break-words py-2">{nameOf(picked)}</span>
        {clients.length > 1 && <button type="button" onClick={() => setOpen(true)} className={btn('secondary', 'md')}>Change</button>}
      </div>
    )
  }
  const q = text.trim().toLowerCase()
  const found = clients.filter((c) => `${nameOf(c)} ${c.phone ?? ''}`.toLowerCase().includes(q))
  return (
    <div className="flex flex-col gap-2">
      <div className={`${STICKY_SHEET} -my-2`}><SearchField value={text} onChange={setText} label="Search clients" /></div>
      <div role="radiogroup" aria-label="Client" className="flex flex-col gap-1">
        {found.slice(0, SHOWN).map((c) => (
          <button key={c.link_id} type="button" role="radio" aria-checked={c.member_user_id === value} onClick={() => { onPick(c.member_user_id); setText(''); setOpen(false) }}
            className={`kit-press ${row} ${c.member_user_id === value ? 'bg-accent text-accent-foreground' : 'bg-secondary'}`}>
            <Avatar name={nameOf(c)} path={c.avatar_path} />
            <span className="min-w-0 flex-1 break-words py-2">{nameOf(c)}</span>
          </button>
        ))}
      </div>
      {found.length === 0 && <p className="text-base text-muted-foreground">No one matches</p>}
      {found.length > SHOWN && <p className="text-base text-muted-foreground">{found.length - SHOWN} more. Search to find them.</p>}
    </div>
  )
}
