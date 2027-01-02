import { Key } from '@phosphor-icons/react'
import { useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { toast } from '@/lib/toast'
import { setTempPassword } from './temp-password'

/** While backend email is off, a person who can't log in gets a temporary password from the front desk or the owner
 *  (GitHub issue #7). The server checks who may reset whom and logs every reset; the password shows once, here. */
export function TempPassword({ userId, name, asking, onAsking }: { userId: string; name?: string | null; /** Opened from a menu: no button of its own. */ asking?: boolean; onAsking?: (on: boolean) => void }) {
  const [own, setOwn] = useState(false)
  const ask = asking ?? own
  const setAsk = onAsking ?? setOwn
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const who = name?.trim() || 'this person'

  const run = async () => {
    setBusy(true)
    setError(null)
    const done = await setTempPassword(userId)
    setBusy(false)
    setAsk(false)
    if ('password' in done) setPassword(done.password!)
    else if (onAsking) toast({ tone: 'info', title: done.error })
    else setError(done.error)
  }

  return (
    <>
      {!onAsking && (
        <button type="button" onClick={() => setAsk(true)} disabled={busy} className={btn('secondary', 'lg')}>
          <Key size={20} aria-hidden="true" />
          Set a temporary password
        </button>
      )}
      {error && <p role="alert" className="text-base text-[var(--danger)]">{error}</p>}
      <ConfirmSheet
        open={ask}
        title={`New password for ${who}?`}
        body="Their old password stops working at once. Tell them the new one in person and ask them to change it after logging in."
        confirmLabel="Set password"
        pending={busy}
        onConfirm={run}
        onClose={() => setAsk(false)}
      />
      <Sheet
        open={!!password}
        onClose={() => { setPassword(null); setCopied(false) }}
        title="Temporary password"
        footer={
          <button
            type="button"
            className={btn('primary', 'lg')}
            onClick={async () => {
              try { await navigator.clipboard.writeText(password ?? ''); setCopied(true) } catch { setCopied(false) }
            }}
          >
            <span className="grid [&>*]:col-start-1 [&>*]:row-start-1"><span className={copied ? 'invisible' : ''}>Copy</span><span className={copied ? '' : 'invisible'}>Copied</span></span>
          </button>
        }
      >
        <p className="text-base">Give this to {who}. It is shown only once.</p>
        <p className="mt-4 select-all rounded-[var(--radius-lg)] bg-[var(--surface-2)] p-4 text-center font-mono text-2xl font-bold tracking-normal tabular-nums">{password}</p>
      </Sheet>
    </>
  )
}
