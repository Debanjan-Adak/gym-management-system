import { CaretLeft, CaretRight, Trash } from '@phosphor-icons/react'
import { useId, useState, type KeyboardEvent } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { CompactRow, ListCard, StatStrip } from '@/components/shared/ListCard'
import {
  add, MEALS, nutrientsOf, useDayLog, useFoodSearch, useLogActions, ZERO,
  type Food, type Meal,
} from './nutrition-api'
import { Spinner } from '@/components/ui/spinner'

const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const dayLabel = (d: string) =>
  d === istToday() ? 'Today' : d === shift(istToday(), -1) ? 'Yesterday'
    : new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const g = (n: number) => `${Math.round(n)} g`

/** Type two letters, pick a food from the gym's table (arrow keys and Enter work too). */
function FoodPicker({ value, onPick }: { value: Food | null; onPick: (f: Food | null) => void }) {
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)
  const results = useFoodSearch(text)
  const list = results.data ?? []
  const listId = useId()
  const choose = (f: Food) => { onPick(f); setText(f.name); setOpen(false) }
  const onKey = (e: KeyboardEvent) => {
    if (!open || list.length === 0) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, list.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); choose(list[active]) }
    else if (e.key === 'Escape') setOpen(false)
  }
  return (
    <div className="relative flex flex-col gap-2">
      <label htmlFor={`${listId}-in`} className="text-sm text-muted-foreground">Food</label>
      <input
        id={`${listId}-in`}
        role="combobox"
        aria-expanded={open && list.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && list[active] ? `${listId}-${list[active].id}` : undefined}
        autoComplete="off"
        placeholder="e.g. Roti, Dal, Paneer"
        value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); if (value) onPick(null) }}
        onKeyDown={onKey}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        className="h-12 rounded-full border border-[var(--border-strong)] bg-background px-5 text-base text-foreground placeholder:text-[var(--text-faint)] focus:border-foreground"
      />
      {open && text.trim().length >= 2 && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-[var(--radius-md)] border bg-card p-1 shadow-lg">
          {list.length === 0 ? (
            <li className="px-3 py-3 text-sm text-muted-foreground">{results.isPending ? <><Spinner />Searching…</> : 'Not in the food list'}</li>
          ) : list.map((f, i) => (
            <li
              key={f.id}
              id={`${listId}-${f.id}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(f) }}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 text-sm ${i === active ? 'bg-foreground/10' : ''}`}
            >
              <span className="font-semibold">{f.name}</span>
              <span className="tabular-nums text-muted-foreground">{Math.round(Number(f.kcal))} kcal / 100 g</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function AddFood({ day }: { day: string }) {
  const { addEntry } = useLogActions(day)
  const [meal, setMeal] = useState<Meal>('BREAKFAST')
  const [food, setFood] = useState<Food | null>(null)
  const [grams, setGrams] = useState('')
  const [key, setKey] = useState(0)
  const n = Number(grams)
  const ok = !!food && Number.isFinite(n) && n > 0 && n <= 3000
  const chip = 'min-h-11 rounded-full border px-4 text-sm font-semibold aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background'
  const submit = () => {
    if (!ok) return
    addEntry.mutate({ meal, food_id: food!.id, grams: n }, { onSuccess: () => { setFood(null); setGrams(''); setKey((k) => k + 1) } })
  }
  return (
    <section aria-labelledby="add-food" className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <h2 id="add-food" className="mb-3 text-lg font-extrabold">Add food</h2>
      <div role="radiogroup" aria-label="Meal" className="mb-4 flex flex-wrap gap-2">
        {MEALS.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={meal === m.id} onClick={() => setMeal(m.id)} className={chip}>{m.label}</button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_9rem_auto] sm:items-end">
        <FoodPicker key={key} value={food} onPick={setFood} />
        <div className="flex flex-col gap-2">
          <label htmlFor="grams" className="text-sm text-muted-foreground">Grams</label>
          <input id="grams" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()}
            className="h-12 rounded-full border border-[var(--border-strong)] bg-background px-5 text-base tabular-nums text-foreground focus:border-foreground" />
        </div>
        <button type="button" onClick={submit} disabled={!ok || addEntry.isPending} className={primaryBtn}>{addEntry.isPending ? <><Spinner />Adding…</> : 'Add'}</button>
      </div>
      {food && ok && (
        <p className="mt-3 text-sm tabular-nums text-muted-foreground">
          {(() => { const x = nutrientsOf(food, n); return `${Math.round(x.kcal)} kcal · protein ${g(x.protein_g)} · carbs ${g(x.carbs_g)} · fat ${g(x.fat_g)}` })()}
        </p>
      )}
      {addEntry.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn’t add. Try again.</p>}
    </section>
  )
}

export default function NutritionPage() {
  const today = istToday()
  const [day, setDay] = useState(today)
  const log = useDayLog(day)
  const { remove } = useLogActions(day)
  const rows = log.data ?? []
  const total = rows.reduce((t, r) => (r.foods ? add(t, nutrientsOf(r.foods, Number(r.grams))) : t), ZERO)
  const btn = 'grid size-11 place-items-center rounded-full border hover:bg-foreground/10 disabled:opacity-30'

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Nutrition</h1>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous day" disabled={day <= shift(today, -60)} onClick={() => setDay((d) => shift(d, -1))} className={btn}><CaretLeft size={18} aria-hidden="true" /></button>
          <span className="min-w-28 text-center font-semibold">{dayLabel(day)}</span>
          <button type="button" aria-label="Next day" disabled={day >= today} onClick={() => setDay((d) => shift(d, 1))} className={btn}><CaretRight size={18} aria-hidden="true" /></button>
        </div>
      </div>

      <StatStrip loading={log.isPending} items={[
        { label: 'Calories', value: `${Math.round(total.kcal)} kcal` },
        { label: 'Protein', value: g(total.protein_g) },
        { label: 'Carbs', value: g(total.carbs_g) },
        { label: 'Fat', value: g(total.fat_g) },
      ]} />

      <AddFood day={day} />

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
        {MEALS.map((m) => {
          const items = rows.filter((r) => r.meal === m.id)
          const kcal = items.reduce((t, r) => t + (r.foods ? nutrientsOf(r.foods, Number(r.grams)).kcal : 0), 0)
          return (
            <ListCard key={m.id} title={`${m.label}${items.length ? ` · ${Math.round(kcal)} kcal` : ''}`} empty={items.length === 0 ? 'Nothing logged' : undefined} pageSize={0}>
              {items.map((r) => (
                <CompactRow
                  key={r.id}
                  title={r.foods?.name ?? 'Food'}
                  meta={`${Number(r.grams)} g`}
                  value={
                    <span className="flex items-center gap-1">
                      <span className="text-sm font-semibold tabular-nums">{r.foods ? Math.round(nutrientsOf(r.foods, Number(r.grams)).kcal) : 0} kcal</span>
                      <button type="button" aria-label={`Remove ${r.foods?.name ?? 'food'}`} disabled={remove.isPending} onClick={() => remove.mutate(r.id)} className="-my-2 grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-foreground/10">
                        <Trash size={18} aria-hidden="true" />
                      </button>
                    </span>
                  }
                />
              ))}
            </ListCard>
          )
        })}
      </div>

    </>
  )
}
