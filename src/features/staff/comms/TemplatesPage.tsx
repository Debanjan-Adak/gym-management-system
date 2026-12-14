import { Confetti, Notepad } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '@/features/auth/AuthProvider'
import { FESTIVE_TEMPLATES } from './festive'
import { primaryBtn, SelectField, TextAreaField, Field, buttonRow } from '@/components/shared/Field'
import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { QueryList } from '@/components/shared/QueryState'
import { actionError } from '../staff-api'
import { useTemplateActions, useTemplates, type TemplateKind } from '../members-api'
import { Spinner } from '@/components/ui/spinner'

const PLACEHOLDERS = '{name} {plan} {end_date} {days_left} {gym}'

type Draft = { id?: string; name: string; kind: TemplateKind; body: string }
const empty: Draft = { name: '', kind: 'GENERAL', body: '' }

/** Saved message texts for WhatsApp and SMS. Owner and front desk can add, edit and delete. */
export default function TemplatesPage() {
  const templates = useTemplates()
  const { save, remove } = useTemplateActions()
  const isOwner = useAuth().roles.includes('OWNER')
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Draft | null>(null)
  const ok = !!draft && draft.name.trim().length > 0 && draft.body.trim().length > 0 && draft.body.length <= 1000

  const edit = (t: { id: string; name: string; kind: string; body: string }) => { save.reset(); setDraft({ id: t.id, name: t.name, kind: t.kind as TemplateKind, body: t.body }) }
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Templates</h1>
        {!draft && <AddAction label="New template" onClick={() => { save.reset(); setDraft(empty) }} />}
      </div>

      {draft && (
        <OpensHere>
          <form
            className="mb-4 flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5"
            onSubmit={(e) => {
              e.preventDefault()
              if (ok) save.mutate(draft, { onSuccess: () => setDraft(null) })
            }}
          >
            <Field label="Name" name="t-name" maxLength={60} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <SelectField label="Type" name="t-kind" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as TemplateKind })}>
              <option value="GENERAL">General</option>
              <option value="EXPIRY_REMINDER">Plan ending reminder</option>
            </SelectField>
            <TextAreaField label={`Message (${draft.body.length}/1000)`} name="t-body" maxLength={1000} rows={6} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} placeholder="Hi {name}, your {plan} plan ends on {end_date}. – {gym}" />
            <p className="-mt-1 text-xs text-[var(--text-faint)]">Filled in for each member: {PLACEHOLDERS}</p>
            {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(save.error, "Couldn't save. The name may already be used.")}</p>}
            <div className={buttonRow}>
              <button type="submit" disabled={!ok || save.isPending} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : 'Save'}</button>
              <button type="button" onClick={() => setDraft(null)} className="h-12 rounded-full border px-6 text-base font-medium">Cancel</button>
            </div>
          </form>
        </OpensHere>
      )}

      <QueryList query={templates} emptyTitle="No templates yet" emptyHint="Tap Add to make one for sending the same message to many members.">
        {(rows) => (
          <ListCard>
            {rows.map((t) => (
              <CompactRow
                key={t.id}
                avatar={<Avatar><Notepad size={22} /></Avatar>}
                title={t.name}
                
                meta={(t.kind === 'GENERAL' ? '' : 'Reminder · ') + t.body.replace(/\s+/g, ' ')}
                value={
                  <RowMenu label={`Actions for ${t.name}`}>
                    {(close) => (
                      <>
                        <MenuItem onClick={() => { close(); edit(t) }}>Edit</MenuItem>
                        <MenuItem danger disabled={remove.isPending} onClick={() => { close(); if (window.confirm(`Delete the template "${t.name}"?`)) remove.mutate(t.id) }}>Delete</MenuItem>
                      </>
                    )}
                  </RowMenu>
                }
              />
            ))}
          </ListCard>
        )}
      </QueryList>

      {isOwner && (
        // Ready-made, plain-text wishes (no AI, no images). Use one as it is, or copy it into your own list to edit.
        <ListCard title="Festive wishes" className="mt-4">
          {FESTIVE_TEMPLATES.map((t) => (
            <CompactRow
              key={t.id}
              avatar={<Avatar><Confetti size={22} /></Avatar>}
              title={t.name}
              meta={t.body}
              value={
                <RowMenu label={`Actions for ${t.name}`}>
                  {(close) => (
                    <>
                      <MenuItem onClick={() => { close(); navigate(`/owner/messages?template=${t.id}`) }}>Send to members</MenuItem>
                      <MenuItem onClick={() => { close(); save.reset(); setDraft({ name: t.name, kind: 'GENERAL', body: t.body }); window.scrollTo({ top: 0 }) }}>Copy to my templates</MenuItem>
                    </>
                  )}
                </RowMenu>
              }
            />
          ))}
        </ListCard>
      )}
    </>
  )
}
