import { EquipmentWindow } from '../EquipmentWindow'
import { Plus, Wrench } from '@phosphor-icons/react'
import { useState } from 'react'
import { Row, RowGroup } from '@/components/kit'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { CsvButton } from '@/components/shared/ListToolbar'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { useUnsaved, Window } from '@/components/shared/Window'
import { downloadCsv } from '@/lib/csv'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { toast } from '@/lib/toast'
import { todayIst } from '../ist'
import { useAddExpense, useDeleteExpense, useExpenseList, useUpdateExpense, type ExpenseInput, type ExpenseRow, type Range } from '../finance-api'
import { buttonRow, Field } from '@/components/shared/Field'
import { Unavailable } from '@/components/shared/Unavailable'
import { MethodField, methodName, type Method } from '../MethodField'
import { useSalaryExpenses } from '../salary-api'
import { btn } from '@/components/shared/styles'

const PRESETS = ['Electricity', 'AC service', 'Fan', 'Cleaning', 'Software', 'Rent', 'Salary'] as const
const SOURCE_LABEL = { EXPENSE: 'Expense', EQUIPMENT_COST: 'Equipment', REPAIR: 'Repair' } as const
const chip = (on: boolean) =>
  `h-11 rounded-full border px-4 text-base font-medium ${on ? 'border-accent bg-accent text-accent-foreground' : 'border-[var(--border-strong)] hover:bg-foreground/10'}`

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
  const [method, setMethod] = useState<Method | ''>(initial.method ?? '')
  const category = (preset === 'Custom' ? custom : preset).trim()
  const n = Number(amount)
  const dirty = category !== initial.category || n !== initial.amount || date !== initial.date || note !== initial.note || method !== (initial.method ?? '')
  useUnsaved(dirty)
  const [leaving, setLeaving] = useState(false)
  const valid = category.length >= 1 && category.length <= 40 && amount.trim() !== '' && Number.isFinite(n) && n > 0 && date !== '' && note.length <= 300
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onSubmit({ category, amount: n, date, note: note.trim(), method: method || undefined })
      }}
    >
      <fieldset>
        <legend className="mb-2 text-base font-bold">Type</legend>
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
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
        <Field label="Amount (₹)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Field label="Date" type="date" value={date} max={todayIst()} onChange={(e) => setDate(e.target.value)} />
      </div>
      <MethodField value={method} onChange={setMethod} />
      <Field label="Note (optional)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      <div className={buttonRow}>
        <button type="submit" disabled={!valid || pending} aria-busy={pending} className={btn('primary', 'lg')}>
          {pending ? 'Saving…' : submitLabel}
        </button>
        <button type="button" onClick={() => (dirty ? setLeaving(true) : onCancel())} className={btn('secondary', 'lg')}>
          Cancel
        </button>
      </div>
      <ConfirmSheet open={leaving} title="Leave without saving?" body="Your changes will be lost." confirmLabel="Leave" danger onConfirm={onCancel} onClose={() => setLeaving(false)} />
    </form>
  )
}

const failed = () => toast({ tone: 'bad', title: 'Couldn’t save', body: 'Try again.' })

function ExpenseLine({ e, salary }: { e: ExpenseRow; /** A salary payment: whose and which month. It is changed there only. */ salary?: { user_id: string; month: string } }) {
  const [editing, setEditing] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const [open, setOpen] = useState(false)
  const update = useUpdateExpense()
  const remove = useDeleteExpense()
  const isEquipment = e.source !== 'EXPENSE'
  const name = isEquipment ? (e.equipment_name ?? 'Equipment') : e.category
  const meta = [shortDate(e.incurred_on), e.payment_method ? methodName(e.payment_method) : null, e.note || (isEquipment ? e.category.toLowerCase() : null)].filter(Boolean).join(' · ')
  return (
    <>
    {open && e.equipment_id && <EquipmentWindow id={e.equipment_id} onClose={() => setOpen(false)} />}
    <Row
      // The wrench takes an avatar's width, so every title starts at the same place.
      avatar={isEquipment ? <span className="grid size-11 shrink-0 place-items-center"><Wrench size={28} weight="fill" className="kit-icon" aria-hidden="true" /></span> : <Avatar name={e.category} />}
      title={name}
      line={meta}
      to={salary ? `/owner/team/${salary.user_id}?month=${salary.month}` : undefined}
      onClick={isEquipment && e.equipment_id ? () => setOpen(true) : undefined}
      menu={
        <span className="flex shrink-0 items-center gap-1">
          <span className="text-base font-bold tabular-nums text-destructive">{formatINR(e.amount)}</span>
          {(isEquipment || salary) && <span className="w-12" />}
          {!isEquipment && !salary && (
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
              <Window open={editing} onClose={() => setEditing(false)} title="Edit expense">
                <ExpenseForm
                  initial={{ category: e.category, amount: e.amount, date: e.incurred_on, note: e.note ?? '', method: e.payment_method ?? undefined }}
                  submitLabel="Save expense"
                  pending={update.isPending}
                  onCancel={() => setEditing(false)}
                  onSubmit={(v) => update.mutate({ id: e.id, ...v }, { onSuccess: () => setEditing(false), onError: failed })}
                />
              </Window>
            </>
          )}
        </span>
      }
    />
    </>
  )
}

/** Every expense in the range. Equipment and repair costs open their equipment page; other expenses are edited here. */
export function ExpensesList({ range, label, only, title = 'Expenses' }: { range: Range; label: string; /** A slice of the pie is picked. */ only?: (e: ExpenseRow) => boolean; title?: string }) {
  const query = useExpenseList(range)
  const salaries = useSalaryExpenses()
  const add = useAddExpense()
  const [adding, setAdding] = useState(false)
  const today = todayIst()
  const rows = (query.data ?? []).filter((e) => !only || only(e))
  const paged = usePaged(rows, 7)
  const csv = () =>
    downloadCsv(`expenses-${range.from}-to-${range.to}.csv`, [
      ['Date', 'Type', 'What', 'Equipment', 'Amount (INR)', 'Paid by', 'Note'],
      ...rows.map((e) => [e.incurred_on, SOURCE_LABEL[e.source], e.category, e.equipment_name ?? '', e.amount, e.payment_method ? methodName(e.payment_method) : '', e.note ?? '']),
    ])
  return (
    <>
      <Window open={adding} onClose={() => setAdding(false)} title="Add expense">
        <ExpenseForm
          initial={{ category: '', amount: 0, date: range.to < today ? range.to : today, note: '', method: 'CASH' }}
          submitLabel="Add expense"
          pending={add.isPending}
          onCancel={() => setAdding(false)}
          onSubmit={(v) => add.mutate(v, { onSuccess: () => setAdding(false), onError: failed })}
        />
      </Window>
      {query.isLoadingError ? (
        <Unavailable error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
        {/* Its own title row: the add button is the page's main one, orange with its words, not the list's round plus. */}
        <div className="flex min-h-12 items-center justify-between gap-3">
          <h2 className="min-w-0 break-words text-lg font-extrabold leading-6">
            {title}
            {!query.isPending && <span className="kit-note ml-2 font-bold tabular-nums">{rows.length}</span>}
          </h2>
          <button type="button" aria-label="Add expense" onClick={() => setAdding(true)} className={btn('primary', 'md', '!px-4')}><Plus weight="bold" aria-hidden="true" />Add expense</button>
        </div>
        <RowGroup bare title={title} loading={query.isPending} empty={`No expenses for ${label}`}>
          {paged.rows.map((e) => <ExpenseLine key={`${e.source}-${e.id}`} e={e} salary={salaries.data?.get(e.id)} />)}
          {rows.length > 0 && <li className="flex justify-end pt-2 max-lg:hidden"><CsvButton onClick={csv} /></li>}
        </RowGroup>
        </>
      )}
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </>
  )
}
