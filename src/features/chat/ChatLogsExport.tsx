import { PageHead } from '@/components/kit/PageHead'
import { DateRangeInput } from '@/components/shared/DateInput'
import { DownloadSimple } from '@phosphor-icons/react'
import { useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { addDays, mondayOf, todayIst } from '@/features/owner/ist'
import { actionError } from '@/features/staff/staff-api'
import { downloadCsv } from '@/lib/csv'
import { supabase } from '@/lib/supabase/client'
import { formatDateTime } from '@/lib/format'
import { Spinner } from '@/components/ui/spinner'

/** Owner: download trainer-member chat messages as a CSV before the weekly clean-up removes them. */
export default function ChatLogsExport() {
  const lastMonday = addDays(mondayOf(todayIst()), -7)
  const [from, setFrom] = useState(lastMonday)
  const [to, setTo] = useState(todayIst())
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  const download = async () => {
    setBusy(true)
    setResult(null)
    const { data, error } = await supabase.rpc('owner_export_chat_logs', { p_from: from, p_to: to })
    setBusy(false)
    if (error) return setResult({ ok: false, text: actionError(error, "Couldn't download. Try again.") })
    if (data.length === 0) return setResult({ ok: true, text: 'No messages in these dates.' })
    downloadCsv(`chat-records-${from}-to-${to}.csv`, [
      ['Sent at', 'Chat', 'From', 'Role', 'To', 'Type', 'Message'],
      ...data.map((r) => [formatDateTime(r.sent_at), r.conversation_id, r.sender_name, r.sender_role, r.recipient_name, r.message_type, r.body]),
    ])
    setResult({ ok: true, text: `Downloaded ${data.length} ${data.length === 1 ? 'message' : 'messages'}.` })
  }

  return (
    <>
      <PageHead title="Chat records" />
      <p className="mb-4 text-sm text-muted-foreground">
        Chats between trainers and members are deleted every week. Messages from last week are kept one more week. Download them here.
      </p>
      <div className="flex max-w-md flex-col gap-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-6">
        <div className="odl-field">
          <span className="odl-name">Dates</span>
          <DateRangeInput label="Dates" className="odl-input" from={from} to={to} max={todayIst()} onChange={(r) => { setFrom(r.from); setTo(r.to) }} />
        </div>
        <button type="button" onClick={download} disabled={busy || !from || !to} className={`${primaryBtn} inline-flex items-center justify-center gap-2`}>
          <DownloadSimple size={20} aria-hidden="true" />
          {busy ? <><Spinner />Preparing…</> : 'Download CSV'}
        </button>
        {result && (
          <p role={result.ok ? 'status' : 'alert'} className={`text-sm ${result.ok ? '' : 'text-[var(--danger)]'}`}>{result.text}</p>
        )}
      </div>
    </>
  )
}
