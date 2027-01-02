import { DeviceMobile } from '@phosphor-icons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { Row } from '@/components/kit/RowGroup'
import { Toggle } from '@/components/shared/FormParts'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { optimistic, patch } from '@/lib/optimistic'
import { pushDb } from './push'
import { COMES, KINDS, PAUSED, ROW_TITLE, STATE, TURN_ON, type Area } from './texts'
import { pushKey, usePush, type PushState } from './usePush'

/** One row on the Notifications page of every role; the button and the switches open over it. */
export function PushSettings() {
  const area = useLocation().pathname.split('/')[1] as Area
  const [open, setOpen] = useState(false)
  const push = usePush()
  const qc = useQueryClient()
  const set = useMutation(optimistic(qc, {
    mutationFn: async (v: { kind: string; on: boolean }) => {
      const { error } = await pushDb.from('push_choices').upsert({ user_id: push.userId, kind: v.kind, is_off: !v.on, changed_at: new Date().toISOString() })
      if (error) throw error
    },
    patches: [patch<PushState, { kind: string; on: boolean }>(pushKey(push.userId), (old, v) => ({
      ...old, off: v.on ? old.off.filter((k) => k !== v.kind) : [...old.off, v.kind], paused: old.paused.filter((k) => k !== v.kind),
    }))],
    failed: 'Your choice was not saved',
  }))
  const s = push.state
  const groups = KINDS[area]
  if (!groups) return null
  const help = s && s.status !== 'on' && s.status !== 'off' ? STATE[s.status] : null

  return (
    <>
      <ul className="mb-4">
        <Row title={ROW_TITLE} icon={DeviceMobile} onClick={() => setOpen(true)} status={s ? { label: s.status === 'on' ? 'On' : 'Off', tone: s.status === 'on' ? 'good' : 'neutral' } : undefined} />
      </ul>
      <Sheet open={open} onClose={() => setOpen(false)} title={ROW_TITLE}>
        {push.failed ? (
          <div role="alert" className="flex flex-col items-start gap-4">
            <p className="text-base">Couldn’t load. Try again.</p>
            <button type="button" onClick={push.retry} className={btn('secondary', 'lg')}>Try again</button>
          </div>
        ) : !s ? <div aria-busy="true" className="skeleton h-24 rounded-[var(--radius-md)]" />
          : help ? (
            <div className="flex flex-col gap-4 text-base">
              <p>{help.body}</p>
              {help.steps.length > 0 && <ol className="flex list-decimal flex-col gap-2 pl-6">{help.steps.map((t) => <li key={t}>{t}</li>)}</ol>}
            </div>
          ) : s.status === 'off' ? (
            <div className="flex flex-col gap-4">
              <p className="text-base">{COMES[area]}</p>
              <button type="button" onClick={() => void push.on()} disabled={push.busy} aria-busy={push.busy} className={btn('primary', 'lg')}>{TURN_ON}</button>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {groups.map((g) => (
                <section key={g.title} className="flex flex-col gap-2">
                  <h3 className="text-lg font-extrabold">{g.title}</h3>
                  {g.kinds.map((k) => {
                    const paused = s.paused.includes(k.kind) && !s.off.includes(k.kind)
                    return <Toggle key={k.kind} label={k.label} note={paused ? PAUSED : k.note} on={!s.off.includes(k.kind)} onChange={(on) => set.mutate({ kind: k.kind, on })} />
                  })}
                </section>
              ))}
              <button type="button" onClick={() => void push.off()} disabled={push.busy} aria-busy={push.busy} className={btn('secondary', 'lg')}>Turn off on this device</button>
            </div>
          )}
      </Sheet>
    </>
  )
}
