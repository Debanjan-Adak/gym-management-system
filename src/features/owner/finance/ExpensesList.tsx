import { AddAction, CsvIconAction, EmptyAdd } from '@/components/shared/ListToolbar'
import { Wrench } from '@phosphor-icons/react'
import { useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Amount, Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { OpensHere } from '@/components/shared/OpensHere'
import { QueryList } from '@/components/shared/QueryState'
import { downloadCsv } from '@/lib/csv'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { toast } from '@/lib/toast'
import { todayIst } from '../ist'
import { useAddExpense, useDeleteExpense, useExpenseList, useUpdateExpense, type ExpenseInput, type ExpenseRow, type Range } from '../finance-api'
import { buttonRow } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { DateInput } from '@/components/shared/DateInput'
import { btn } from '@/components/shared/styles'

const PRESETS = ['Electricity', 'AC service', 'Fan', 'Cleaning', 'Software', 'Rent', 'Salary'] as const
const SOURCE_LABEL = { EXPENSE: 'Expense', EQUIPMENT_COST: 'Equipment', REPAIR: 'Repair' } as const
const field = 'h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-4 text-base text-foreground'
const chip = (on: boolean) =>
  `h-10 rounded-full border px-4 text-sm font-medium ${on ? 'border-foreground bg-foreground text-background' : 'border-[var(--border-strong)] hover:bg-foreground/10'}`

/** Add or edit one expense: a preset or custom name, amount, date and an optional note. */
function ExpenseForm({ initial, submitLabel, pending, onSubmit, onCancel }: {
  initial: ExpenseInput; submitLabel: string; pending: boolean; onSubmit: (v: ExpenseInput) => void; onCancel: () => void
}) {
  const isPreset = (PRESETS as readonly string[]).includes(initial.category)
  const [preset, setPreset] = useState<string>(isPreset ? initial.category : initial.category ? 'Custom' : '')
  const [custom, setCustom] = useState(isPreset ? '' : initial.category)
  const [amount, setAmount] = useState(initial.amount ? String(initial.amount) : '')
  const [date, setDate] = useState(initial.date)
  const [note, setNote] = useState(initial.note)
  const category = (preset === 'Custom' ? custom : preset).trim()
  const n = Number(amount)
  const valid = category.length >= 1 && category.length <= 40 && amount.trim() !== '' && Number.isFinite(n) && n > 0 && date !== '' && note.length <= 300
  return (
    <form
      className="flex flex-col gap-3 py-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onSubmit({ category, amount: n, date, note: note.trim() })
      }}
    >
      <fieldset>
        <legend className="mb-2 text-sm text-muted-foreground">What was it for?</legend>
        <div className="flex flex-wrap gap-2">
          {[...PRESETS, 'Custom'].map((p) => (
            <button key={p} type="button" aria-pressed={preset === p} className={chip(preset === p)} onClick={() => setPreset(p)}>
              {p}
            </button>
          ))}
        </div>
      </fieldset>
      {preset === 'Custom' && (
        <label className="flex flex-col gap-2 text-sm text-muted-foreground">
          Name
          <input className={field} value={custom} maxLength={40} onChange={(e) => setCustom(e.target.value)} placeholder="For example: Water" />
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-2 text-sm text-muted-foreground">
          Amount (₹)
          <input className={`${field} tabular-nums`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="flex flex-col gap-2 text-sm text-muted-foreground">
          Date
          <DateInput className={field} value={date} max={todayIst()} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <label className="flex flex-col gap-2 text-sm text-muted-foreground">
        Note (optional)
        <input className={field} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className={buttonRow}>
        <button type="submit" disabled={!valid || pending} className={btn('primary', 'lg')}>
          {pending ? <><Spinner />Saving…</> : submitLabel}
        </button>
        <button type="button" onClick={onCancel} className={btn('secondary', 'lg')}>
          Cancel
        </button>
      </div>
    </form>
  )
}

const failed = () => toast({ tone: 'info', title: "Couldn't save", body: 'Please try again.' })

function Row({ e }: { e: ExpenseRow }) {
  const [editing, setEditing] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const update = useUpdateExpense()
  const remove = useDeleteExpense()
  if (editing) {
    return (
      <li>
        <ExpenseForm
          initial={{ category: e.category, amount: e.amount, date: e.incurred_on, note: e.note ?? '' }}
          submitLabel="Save expense"
          pending={update.isPending}
          onCancel={() => setEditing(false)}
          onSubmit={(v) => update.mutate({ id: e.id, ...v }, { onSuccess: () => setEditing(false), onError: failed })}
        />
      </li>
    )
  }
  const isEquipment = e.source !== 'EXPENSE'
  const name = isEquipment ? (e.equipment_name ?? 'Equipment') : e.category
  const meta = [shortDate(e.incurred_on), isEquipment ? e.category.toLowerCase() : null, e.note].filter(Boolean).join(' · ')
  const menu = !isEquipment && (
    <>
    <ConfirmSheet open={askDelete} title={`Delete ${e.category}?`} body={formatINR(e.amount)} confirmLabel="Delete expense" danger pending={remove.isPending} onConfirm={() => { remove.mutate(e.id, { onError: failed }); setAskDelete(false) }} onClose={() => setAskDelete(false)} />
    <RowMenu label={`Actions for ${e.category}`}>
      {(close) => (
        <>
          <MenuItem onClick={() => { close(); setEditing(true) }}>Edit</MenuItem>
          <MenuItem danger disabled={remove.isPending} onClick={() => { close(); setAskDelete(true) }}>Delete</MenuItem>
        </>
      )}
    </RowMenu>
    </>
  )
  return (
    <CompactRow
      to={isEquipment && e.equipment_id ? `/owner/equipment/${e.equipment_id}` : undefined}
      avatar={<Avatar name={isEquipment ? null : e.category}>{isEquipment ? <Wrench size={20} aria-hidden="true" /> : undefined}</Avatar>}
      title={name}
      meta={meta}
      value={
        <span className="flex items-center gap-1">
          <Amount value={formatINR(e.amount)} />
          {menu}
        </span>
      }
    />
  )
}

/** Every expense in the range. Equipment and repair costs open their equipment page; other expenses are edited here. */
export function ExpensesList({ range, label }: { range: Range; label: string }) {
  const query = useExpenseList(range)
  const add = useAddExpense()
  const [adding, setAdding] = useState(false)
  const today = todayIst()
  const csv = (rows: ExpenseRow[]) =>
    downloadCsv(`expenses-${range.from}-to-${range.to}.csv`, [
      ['Date', 'Type', 'What', 'Equipment', 'Amount (INR)', 'Note'],
      ...rows.map((e) => [e.incurred_on, SOURCE_LABEL[e.source], e.category, e.equipment_name ?? '', e.amount, e.note ?? '']),
    ])
  return (
    <>
      {adding && (
        <OpensHere title="Add expense" onClose={() => setAdding(false)}><div className="mb-3 rounded-[var(--radius-lg)] border bg-card px-4 lg:px-6">
          <ExpenseForm
            initial={{ category: '', amount: 0, date: range.to < today ? range.to : today, note: '' }}
            submitLabel="Add expense"
            pending={add.isPending}
            onCancel={() => setAdding(false)}
            onSubmit={(v) => add.mutate(v, { onSuccess: () => setAdding(false), onError: failed })}
          />
        </div></OpensHere>
      )}
      {query.data?.length === 0 && !adding ? (
        <EmptyAdd label="Add expense" hint={`Nothing spent in ${label} yet`} onClick={() => setAdding(true)} />
      ) : (
        <QueryList query={query} emptyTitle={`No expenses for ${label}`}>
          {(rows) => (
            <ListCard
              title="Expenses"
              subtitle={`${formatINR(rows.reduce((s, e) => s + e.amount, 0))} · ${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}`}
              actions={
                <>
                  <CsvIconAction onClick={() => csv(rows)} />
                  <AddAction label="Add expense" onClick={() => setAdding(true)} disabled={adding} />
                </>
              }
            >
              {rows.map((e) => (
                <Row key={`${e.source}-${e.id}`} e={e} />
              ))}
            </ListCard>
          )}
        </QueryList>
      )}
    </>
  )
}
