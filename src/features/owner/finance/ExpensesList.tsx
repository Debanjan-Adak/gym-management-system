import { EquipmentWindow } from '../EquipmentWindow'
import { Plus, Repeat, Wrench } from '@phosphor-icons/react'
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
import { useAddExpense, useDeleteExpense, useExpenseList, useRecurringExpenses, useSaveExpense, type ExpenseInput, type ExpenseRow, type Range, type SaveError, type Series } from '../finance-api'
import { detailsChanged, nextDay, nextRepeat, saveProblem, saveSteps, type Every, type Step } from './recurring'
import { buttonRow, Field } from '@/components/shared/Field'
import { Unavailable } from '@/components/shared/Unavailable'
import { MethodField, methodName, type Method } from '../MethodField'
import { useSalaryExpenses } from '../salary-api'
import { btn } from '@/components/shared/styles'

const PRESETS = ['Electricity', 'AC service', 'Fan', 'Cleaning', 'Software', 'Rent', 'Salary'] as const
const SOURCE_LABEL = { EXPENSE: 'Expense', EQUIPMENT_COST: 'Equipment', REPAIR: 'Repair' } as const
const chip = (on: boolean) =>
  `h-11 rounded-full border px-4 text-base font-medium ${on ? 'border-accent bg-accent text-accent-foreground' : 'border-[var(--border-strong)] hover:bg-foreground/10'}`

/** Whether an expense's series is on: null when it is not, undefined when that is not known. */
type Repeating = { series: Series | null | undefined; failed?: boolean; retry?: () => void }

/** Add or edit one expense: a preset or custom name, amount, date, whether it repeats, and an optional note. */
function ExpenseForm({ initial, saved, editing, repeating, problem, submitLabel, pending, onSubmit, onCancel }: {
  initial: ExpenseInput; /** What an earlier try already saved. */ saved?: ExpenseInput; editing?: boolean; repeating: Repeating
  /** Why the last Save did not finish. */ problem?: string; submitLabel: string; pending: boolean
  onSubmit: (v: ExpenseInput, how: { /** undefined: it does not repeat. */ repeats?: Every; every: Every; steps: Step[] }) => void; onCancel: () => void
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
  const v: ExpenseInput = { category, amount: n, date, note: note.trim(), method: method || undefined }
  // Untouched, the switch follows what is saved, so a series that loads late still shows.
  const [picked, setPicked] = useState<boolean | null>(null)
  const [pickedEvery, setPickedEvery] = useState<Every | null>(null)
  const [coming, setComing] = useState(false)
  const { series } = repeating
  // A salary is paid from its own page. One already repeating keeps the switch, so it can be stopped.
  const offered = category !== 'Salary' || !!series
  const on = offered && (picked ?? !!series)
  const every = pickedEvery ?? series?.every ?? 'MONTH'
  const everyChanged = !!series && every !== series.every
  const steps = editing ? saveSteps({ opened: initial, saved, next: v, repeats: series === undefined ? undefined : (series?.every ?? null), on, every, coming }) : []
  const dirty = editing ? steps.length > 0 : on || detailsChanged(initial, v) || date !== initial.date
  useUnsaved(dirty)
  const [leaving, setLeaving] = useState(false)
  const valid = category.length >= 1 && category.length <= 40 && amount.trim() !== '' && Number.isFinite(n) && n > 0 && date !== '' && note.length <= 300
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onSubmit(v, { repeats: on ? every : undefined, every, steps })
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
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 max-[359px]:grid-cols-1">
        <Field label="Amount (₹)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Field label="Date" type="date" value={date} max={todayIst()} onChange={(e) => setDate(e.target.value)} />
      </div>
      {offered && (series === undefined ? (
        repeating.failed ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-base">Couldn’t load whether this repeats.</p>
            <button type="button" onClick={repeating.retry} className={btn('secondary', 'md')}>Try again</button>
          </div>
        ) : <p role="status" className="flex min-h-12 items-center text-base text-muted-foreground">Checking whether this repeats…</p>
      ) : (
        <div className="flex flex-col gap-2">
          <label className="flex min-h-12 items-center justify-between gap-4 text-base">
            <span>
              <span className="block font-bold">Repeats</span>
              {/* A new series, or a new frequency, counts from this expense's date. */}
              {on && date && <span className="block text-muted-foreground">Next on {nextDay(series && !everyChanged ? series.next_on : nextRepeat(date, todayIst(), every), every)}</span>}
            </span>
            <input type="checkbox" role="switch" aria-checked={on} checked={on} onChange={(e) => setPicked(e.target.checked)} className={switchCls} />
          </label>
          {on && (
            <div role="group" aria-label="How often" className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={every === 'WEEK'} className={chip(every === 'WEEK')} onClick={() => setPickedEvery('WEEK')}>Every week</button>
              <button type="button" aria-pressed={every === 'MONTH'} className={chip(every === 'MONTH')} onClick={() => setPickedEvery('MONTH')}>Every month</button>
            </div>
          )}
          {/* A new frequency always takes this expense's details with it, so there is nothing to ask. */}
          {on && everyChanged && <p className="text-base">Coming ones will be like this one.</p>}
          {on && series && !everyChanged && detailsChanged(initial, v) && (
            <div role="group" aria-label="Which ones to change" className="flex flex-wrap gap-2 pt-2">
              <button type="button" aria-pressed={!coming} className={chip(!coming)} onClick={() => setComing(false)}>This one only</button>
              <button type="button" aria-pressed={coming} className={chip(coming)} onClick={() => setComing(true)}>Coming ones too</button>
            </div>
          )}
        </div>
      ))}
      <MethodField value={method} onChange={setMethod} />
      <Field label="Note (optional)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      {problem && <p role="alert" className="text-base text-[var(--danger)]">{problem} Press Save to try again.</p>}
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

const switchCls = 'relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-[var(--border-strong)] transition-colors duration-[var(--dur-fast)] checked:bg-accent before:absolute before:left-1 before:top-1 before:size-5 before:rounded-full before:bg-foreground before:transition-transform before:duration-[var(--dur-fast)] checked:before:translate-x-5 motion-reduce:before:transition-none'

const failed = (body = 'Try again.') => toast({ tone: 'bad', title: 'Couldn’t save', body })

function ExpenseLine({ e, salary, series, onEdit }: { e: ExpenseRow; /** A salary payment: whose and which month. It is changed there only. */ salary?: { user_id: string; month: string }; series: Series | null | undefined; onEdit: () => void }) {
  const [askDelete, setAskDelete] = useState(false)
  const [stopToo, setStopToo] = useState(false)
  const [open, setOpen] = useState(false)
  const remove = useDeleteExpense()
  const isEquipment = e.source !== 'EXPENSE'
  const name = isEquipment ? (e.equipment_name ?? 'Equipment') : e.category
  const meta = [shortDate(e.incurred_on), e.payment_method ? methodName(e.payment_method) : null, e.note || (isEquipment ? e.category.toLowerCase() : null)].filter(Boolean).join(' · ')
  const mark = !isEquipment && !salary && series ? (series.every === 'WEEK' ? 'Weekly' : 'Monthly') : null
  const del = () => {
    setAskDelete(false)
    remove.mutate({ id: e.id, stopId: stopToo ? series?.id : undefined }, {
      onError: (err) => toast({ tone: 'bad', title: 'Couldn’t delete', body: (err as Error & { stopped?: boolean }).stopped ? 'Repeating was stopped, but the expense was not deleted.' : 'Nothing was changed. Try again.' }),
    })
  }
  return (
    <>
    {open && e.equipment_id && <EquipmentWindow id={e.equipment_id} onClose={() => setOpen(false)} />}
    <Row
      // The wrench takes an avatar's width, so every title starts at the same place.
      avatar={isEquipment ? <span className="grid size-11 shrink-0 place-items-center"><Wrench size={28} weight="fill" className="kit-icon" aria-hidden="true" /></span> : <Avatar name={e.category} />}
      title={name}
      line={mark ? <><Repeat size={16} weight="bold" aria-hidden="true" className="mr-1 inline align-[-2px]" />{mark} · {meta}</> : meta}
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
                    <MenuItem onClick={() => { close(); onEdit() }}>Edit</MenuItem>
                    <MenuItem danger disabled={remove.isPending} onClick={() => { close(); setStopToo(false); setAskDelete(true) }}>Delete</MenuItem>
                  </>
                )}
              </RowMenu>
              <ConfirmSheet open={askDelete} title={`Delete ${e.category}?`} confirmLabel="Delete expense" danger pending={remove.isPending} onConfirm={del} onClose={() => setAskDelete(false)}
                body={series ? (
                  <>
                    {formatINR(e.amount)}. The coming ones are still added.
                    <label className="mt-2 flex min-h-12 items-center gap-3">
                      <input type="checkbox" checked={stopToo} onChange={(ev) => setStopToo(ev.target.checked)} className="size-6 shrink-0 accent-[var(--accent)]" />
                      Stop the coming ones too
                    </label>
                  </>
                ) : series === undefined ? `${formatINR(e.amount)}. If it repeats, the coming ones are still added.` : formatINR(e.amount)} />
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
  const recurring = useRecurringExpenses()
  const save = useSaveExpense()
  const [adding, setAdding] = useState(false)
  // The edit window lives here: a new date or a refresh can move its row to another page, and it must stay open.
  const [edit, setEdit] = useState<{ row: ExpenseRow; open: boolean; saved?: ExpenseInput; problem?: string } | null>(null)
  const closeEdit = () => setEdit((s) => s && { ...s, open: false })
  const seriesOf = (id: string) => (recurring.data ? (recurring.data.get(id) ?? null) : undefined)
  const submitEdit = (v: ExpenseInput, every: Every, steps: Step[]) => {
    const { id } = edit!.row
    if (!steps.length) return closeEdit()
    setEdit((s) => s && { ...s, problem: undefined })
    save.mutate({ id, seriesId: recurring.data?.get(id)?.id, v, every, steps }, {
      onSuccess: closeEdit,
      onError: (err) => {
        const { step, expenseSaved } = err as SaveError
        const problem = saveProblem(step, expenseSaved || !!edit!.saved)
        setEdit((s) => s && { ...s, saved: expenseSaved ? v : s.saved, problem })
        failed(problem)
      },
    })
  }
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
          repeating={{ series: null }}
          submitLabel="Add expense"
          pending={add.isPending}
          onCancel={() => setAdding(false)}
          onSubmit={(v, { repeats }) => add.mutate({ ...v, repeats }, { onSuccess: () => setAdding(false), onError: () => failed() })}
        />
      </Window>
      <Window open={!!edit?.open} onClose={closeEdit} title="Edit expense">
        {edit && (
          <ExpenseForm
            key={edit.row.id}
            editing
            initial={{ category: edit.row.category, amount: edit.row.amount, date: edit.row.incurred_on, note: edit.row.note ?? '', method: edit.row.payment_method ?? undefined }}
            saved={edit.saved}
            repeating={{ series: seriesOf(edit.row.id), failed: recurring.isError, retry: () => void recurring.refetch() }}
            problem={edit.problem}
            submitLabel="Save expense"
            pending={save.isPending}
            onCancel={closeEdit}
            onSubmit={(v, { every, steps }) => submitEdit(v, every, steps)}
          />
        )}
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
          {paged.rows.map((e) => <ExpenseLine key={`${e.source}-${e.id}`} e={e} salary={salaries.data?.get(e.id)} series={seriesOf(e.id)} onEdit={() => setEdit({ row: e, open: true })} />)}
          {rows.length > 0 && <li className="flex justify-end pt-2 max-lg:hidden"><CsvButton onClick={csv} /></li>}
        </RowGroup>
        </>
      )}
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </>
  )
}
