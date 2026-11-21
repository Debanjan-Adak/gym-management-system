import { Notepad } from '@phosphor-icons/react'
import { useState } from 'react'
import { primaryBtn, SelectField, TextAreaField, Field } from '@/components/shared/Field'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { actionError } from '../staff-api'
import { useTemplateActions, useTemplates, type TemplateKind } from '../members-api'

const PLACEHOLDERS = '{name} {plan} {end_date} {days_left} {gym}'
const KIND_LABEL: Record<string, string> = { GENERAL: 'General', EXPIRY_REMINDER: 'Plan ending reminder' }

type Draft = { id?: string; name: string; kind: TemplateKind; body: string }
const empty: Draft = { name: '', kind: 'GENERAL', body: '' }

/** Saved message texts for WhatsApp and SMS. Owner and front desk can add, edit and delete. */
export default function TemplatesPage() {
  const templates = useTemplates()
  const { save, remove } = useTemplateActions()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const ok = !!draft && draft.name.trim().length > 0 && draft.body.trim().length > 0 && draft.body.length <= 1000

  return (
    <>
      <h1 className="mb-1 text-4xl font-black">Message templates</h1>
      <p className="mb-4 text-sm text-muted-foreground">Words in curly brackets are filled in for each member: {PLACEHOLDERS}</p>

      {draft ? (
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
          {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(save.error, "Couldn't save. The name may already be used.")}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={!ok || save.isPending} className={primaryBtn}>{save.isPending ? 'Saving…' : 'Save'}</button>
            <button type="button" onClick={() => setDraft(null)} className="h-12 rounded-full border px-6 text-base font-medium">Cancel</button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => { save.reset(); setDraft(empty) }} className={`${primaryBtn} mb-4`}>New template</button>
      )}

      <QueryList query={templates} emptyTitle="No templates yet" emptyHint="Add one to send the same message to many members.">
        {(rows) => (
          <ListCard>
            {rows.map((t) => (
              <ListItem
                key={t.id}
                avatar={<Avatar><Notepad size={22} /></Avatar>}
                who={t.name}
                date={KIND_LABEL[t.kind] ?? t.kind}
                content={<span className="whitespace-pre-wrap">{t.body}</span>}
              >
                {confirm === t.id ? (
                  <div className="flex gap-2">
                    <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(t.id, { onSuccess: () => setConfirm(null) })} className="h-10 rounded-full bg-[var(--danger)] px-4 text-sm font-semibold text-black">Delete</button>
                    <button type="button" onClick={() => setConfirm(null)} className="h-10 rounded-full border px-4 text-sm font-medium">Keep</button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { save.reset(); setDraft({ id: t.id, name: t.name, kind: t.kind as TemplateKind, body: t.body }) }} className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">Edit</button>
                    <button type="button" onClick={() => setConfirm(t.id)} className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">Delete</button>
                  </div>
                )}
              </ListItem>
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
