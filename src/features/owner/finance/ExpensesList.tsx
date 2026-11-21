import { DownloadSimple, PencilSimple, Plus, Trash, Wrench } from '@phosphor-icons/react'
import { useState } from 'react'
import { Avatar, IconAction, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { downloadCsv } from '@/lib/csv'
import { formatDate, formatINR } from '@/lib/format'
import { toast } from '@/lib/toast'
import { todayIst } from '../ist'
import { useAddExpense, useDeleteExpense, useExpenseList, useUpdateExpense, type ExpenseInput, type ExpenseRow, type Range } from '../finance-api'

const PRESETS = ['Electricity', 'AC service', 'Fan', 'Cleaning', 'Software', 'Rent', 'Salary'] as const
const SOURCE_LABEL = { EXPENSE: 'Expense', EQUIPMENT_COST: 'Equipment', REPAIR: 'Repair' } as const
const field = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-3 text-base text-foreground'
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
        <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          Name
          <input className={field} value={custom} maxLength={40} onChange={(e) => setCustom(e.target.value)} placeholder="For example: Water" />
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          Amount (₹)
          <input className={`${field} font-dot text-lg`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          Date
          <input type="date" className={field} value={date} max={todayIst()} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
        Note (optional)
        <input className={field} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={!valid || pending} className="h-12 rounded-full bg-accent px-6 text-sm font-semibold text-accent-foreground disabled:opacity-50">
          {pending ? 'Saving…' : submitLabel}
        </button>
        <button type="button" onClick={onCancel} className="h-12 rounded-full border px-6 text-sm font-medium hover:bg-foreground/10">
          Cancel
        </button>
      </div>
    </form>
  )
}

const failed = () => toast({ tone: 'info', title: "Couldn't save", body: 'Please try again.' })

function Row({ e }: { e: ExpenseRow }) {
  const [editing, setEditing] = useState(false)
  const update = useUpdateExpense()
  const remove = useDeleteExpense()
  if (editing) {
    return (
      <li>
        <ExpenseForm
          initial={{ category: e.category, amount: e.amount, date: e.incurred_on, note: e.note ?? '' }}
          submitLabel="Save"
          pending={update.isPending}
          onCancel={() => setEditing(false)}
          onSubmit={(v) => update.mutate({ id: e.id, ...v }, { onSuccess: () => setEditing(false), onError: failed })}
        />
      </li>
    )
  }
  const isEquipment = e.source !== 'EXPENSE'
  return (
    <ListItem
      to={isEquipment && e.equipment_id ? `/owner/equipment/${e.equipment_id}` : undefined}
      avatar={<Avatar name={isEquipment ? null : e.category}>{isEquipment ? <Wrench size={20} aria-hidden="true" /> : undefined}</Avatar>}
      who={isEquipment ? (e.equipment_name ?? 'Equipment') : e.category}
      action={isEquipment ? `· ${e.category.toLowerCase()}` : undefined}
      aside={<span className="font-dot text-xl leading-none">{formatINR(e.amount)}</span>}
      date={`${formatDate(e.incurred_on)} · ${SOURCE_LABEL[e.source]}`}
      content={e.note || undefined}
    >
      {!isEquipment && (
        <div className="flex gap-1">
          <IconAction label="Edit expense" onClick={() => setEditing(true)}>
            <PencilSimple size={20} aria-hidden="true" />
          </IconAction>
          <IconAction
            label="Delete expense"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm(`Delete ${e.category}, ${formatINR(e.amount)}?`)) remove.mutate(e.id, { onError: failed })
            }}
          >
            <Trash size={20} aria-hidden="true" />
          </IconAction>
        </div>
      )}
    </ListItem>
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
      <div className="mb-3 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => setAdding(true)} disabled={adding} className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground disabled:opacity-50">
          <Plus size={18} aria-hidden="true" />
          Add expense
        </button>
        <button type="button" disabled={!query.data?.length} onClick={() => query.data && csv(query.data)} className="inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-40">
          <DownloadSimple size={18} aria-hidden="true" />
          Export CSV (opens in Excel)
        </button>
      </div>
      {adding && (
        <div className="mb-3 rounded-[var(--radius-lg)] border bg-card px-4 lg:px-6">
          <ExpenseForm
            initial={{ category: '', amount: 0, date: range.to < today ? range.to : today, note: '' }}
            submitLabel="Add"
            pending={add.isPending}
            onCancel={() => setAdding(false)}
            onSubmit={(v) => add.mutate(v, { onSuccess: () => setAdding(false), onError: failed })}
          />
        </div>
      )}
      <QueryList query={query} emptyTitle={`No expenses for ${label}`} emptyHint="Add one above. Equipment and repair costs show here too.">
        {(rows) => (
          <ListCard title={`Expenses · ${formatINR(rows.reduce((s, e) => s + e.amount, 0))}`}>
            {rows.map((e) => (
              <Row key={`${e.source}-${e.id}`} e={e} />
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
