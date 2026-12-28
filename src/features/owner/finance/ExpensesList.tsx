import { EquipmentWindow } from '../EquipmentWindow'
import { Plus, Wrench } from '@phosphor-icons/react'
import { useState } from 'react'
import { Row, RowGroup } from '@/components/kit'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { CsvButton } from '@/components/shared/ListToolbar'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { Sheet } from '@/components/shared/Sheet'
import { downloadCsv } from '@/lib/csv'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { toast } from '@/lib/toast'
import { todayIst } from '../ist'
import { useAddExpense, useDeleteExpense, useExpenseList, useUpdateExpense, type ExpenseInput, type ExpenseRow, type Range } from '../finance-api'
import { buttonRow, Field } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

const PRESETS = ['Electricity', 'AC service', 'Fan', 'Cleaning', 'Software', 'Rent', 'Salary'] as const
const SOURCE_LABEL = { EXPENSE: 'Expense', EQUIPMENT_COST: 'Equipment', REPAIR: 'Repair' } as const
const chip = (on: boolean) =>
  `h-11 rounded-full border px-4 text-sm font-medium ${on ? 'border-foreground bg-foreground text-background' : 'border-[var(--border-strong)] hover:bg-foreground/10'}`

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
        <legend className="mb-2 text-sm text-muted-foreground">Type</legend>
        <div className="flex flex-wrap gap-2">
          {[...PRESETS, 'Custom'].map((p) => (
            <button key={p} type="button" aria-pressed={preset === p} className={chip(preset === p)} onClick={() => setPreset(p)}>
              {p}
            </button>
          ))}
        </div>
      </fieldset>
      {preset === 'Custom' && (
        <Field label="Name" value={custom} maxLength={40} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. Water" />
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Amount (₹)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Field label="Date" type="date" value={date} max={todayIst()} onChange={(e) => setDate(e.target.value)} />
      </div>
      <Field label="Note (optional)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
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

const failed = () => toast({ tone: 'bad', title: 'Couldn’t save', body: 'Try again.' })

function ExpenseLine({ e }: { e: ExpenseRow }) {
  const [editing, setEditing] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const [open, setOpen] = useState(false)
  const update = useUpdateExpense()
  const remove = useDeleteExpense()
  const isEquipment = e.source !== 'EXPENSE'
  const name = isEquipment ? (e.equipment_name ?? 'Equipment') : e.category
  const meta = [shortDate(e.incurred_on), isEquipment ? e.category.toLowerCase() : null, e.note].filter(Boolean).join(' · ')
  return (
    <>
    {open && e.equipment_id && <EquipmentWindow id={e.equipment_id} onClose={() => setOpen(false)} />}
    <Row
      icon={Wrench}
      avatar={isEquipment ? undefined : <Avatar name={e.category} />}
      title={name}
      line={meta}
      onClick={isEquipment && e.equipment_id ? () => setOpen(true) : undefined}
      menu={
        <span className="flex shrink-0 items-center gap-1">
          <span className="text-base font-bold tabular-nums">{formatINR(e.amount)}</span>
          {isEquipment && <span className="w-11" />}
          {!isEquipment && (
            <>
              <RowMenu label={`Actions for ${e.category}`}>
                {(close) => (
                  <>
                    <MenuItem onClick={() => { close(); setEditing(true) }}>Edit</MenuItem>
                    <MenuItem danger disabled={remove.isPending} onClick={() => { close(); setAskDelete(true) }}>Delete</MenuItem>
                  </>
                )}
              </RowMenu>
              <ConfirmSheet open={askDelete} title={`Delete ${e.category}?`} body={formatINR(e.amount)} confirmLabel="Delete expense" danger pending={remove.isPending} onConfirm={() => { remove.mutate(e.id, { onError: failed }); setAskDelete(false) }} onClose={() => setAskDelete(false)} />
              <Sheet open={editing} onClose={() => setEditing(false)} title="Edit expense">
                <ExpenseForm
                  initial={{ category: e.category, amount: e.amount, date: e.incurred_on, note: e.note ?? '' }}
                  submitLabel="Save expense"
                  pending={update.isPending}
                  onCancel={() => setEditing(false)}
                  onSubmit={(v) => update.mutate({ id: e.id, ...v }, { onSuccess: () => setEditing(false), onError: failed })}
                />
              </Sheet>
            </>
          )}
        </span>
      }
    />
    </>
  )
}

/** Every expense in the range. Equipment and repair costs open their equipment page; other expenses are edited here. */
export function ExpensesList({ range, label }: { range: Range; label: string }) {
  const query = useExpenseList(range)
  const add = useAddExpense()
  const [adding, setAdding] = useState(false)
  const today = todayIst()
  const rows = query.data ?? []
  const paged = usePaged(rows, 7)
  const csv = () =>
    downloadCsv(`expenses-${range.from}-to-${range.to}.csv`, [
      ['Date', 'Type', 'What', 'Equipment', 'Amount (INR)', 'Note'],
      ...rows.map((e) => [e.incurred_on, SOURCE_LABEL[e.source], e.category, e.equipment_name ?? '', e.amount, e.note ?? '']),
    ])
  return (
    <>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add expense">
        <ExpenseForm
          initial={{ category: '', amount: 0, date: range.to < today ? range.to : today, note: '' }}
          submitLabel="Add expense"
          pending={add.isPending}
          onCancel={() => setAdding(false)}
          onSubmit={(v) => add.mutate(v, { onSuccess: () => setAdding(false), onError: failed })}
        />
      </Sheet>
      {query.isLoadingError ? (
        <p role="alert" className="text-base">Couldn’t load expenses. <button onClick={() => query.refetch()} className="min-h-11 underline">Try again</button></p>
      ) : (
        <RowGroup title="Expenses" count={rows.length} loading={query.isPending} empty={`No expenses for ${label}`}
          action={{ label: 'Add expense', Icon: Plus, onClick: () => setAdding(true) }}>
          {paged.rows.map((e) => <ExpenseLine key={`${e.source}-${e.id}`} e={e} />)}
          {rows.length > 0 && <li className="flex justify-end pt-2 max-lg:hidden"><CsvButton onClick={csv} /></li>}
        </RowGroup>
      )}
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </>
  )
}
