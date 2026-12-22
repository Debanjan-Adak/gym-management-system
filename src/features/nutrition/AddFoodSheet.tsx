import { Coffee, Cookie, ForkKnife, MagnifyingGlass, Minus, MoonStars, Plus, Sparkle, X } from '@phosphor-icons/react'
import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import {
  add, MEALS, nutrientsOf, useFoodFinder, useFoodSearch, useLogActions, unitsFor, ZERO,
  type Food, type Meal, type UnitId,
} from './nutrition-api'

const MEAL_ICON: Record<Meal, typeof Coffee> = { BREAKFAST: Coffee, LUNCH: ForkKnife, DINNER: MoonStars, SNACK: Cookie }

/** Breakfast before 11, lunch before 16, snack before 19, else dinner (India time). */
function mealNow(): Meal {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(new Date())) % 24
  return h < 11 ? 'BREAKFAST' : h < 16 ? 'LUNCH' : h < 19 ? 'SNACK' : 'DINNER'
}

/** A comma, "and" or a number means a described meal rather than one food name. */
const isSentence = (t: string) => /,|\band\b|\d/i.test(t)

const STEP: Record<UnitId, number> = { g: 10, serving: 0.5, cup: 0.5, tbsp: 1, tsp: 1 }
const round1 = (n: number) => Math.round(n * 10) / 10

type Item = { key: number; asked?: string; food: Food | null; alts: Food[]; qty: string; unit: UnitId }

const gramsOf = (i: Item) => {
  const per = unitsFor(i.food).find((u) => u.id === i.unit) ?? unitsFor(i.food)[0]
  return round1(Number(i.qty) * per.g)
}
const valid = (i: Item) => !!i.food && Number.isFinite(gramsOf(i)) && gramsOf(i) > 0 && gramsOf(i) <= 3000
const kc = (n: number) => Math.round(n).toLocaleString('en-IN')

let seq = 0
const fromFood = (food: Food): Item => food.serving_g
  ? { key: ++seq, food, alts: [], qty: '1', unit: 'serving' }
  : { key: ++seq, food, alts: [], qty: '100', unit: 'g' }

/** `preset`: the meal to log into when the sheet opens (the + on a meal card); without it, the meal for the time of day. */
export function AddFoodSheet({ open, onClose, day, preset }: { open: boolean; onClose: () => void; day: string; preset?: Meal | null }) {
  const { addEntry, addMany } = useLogActions(day)
  const find = useFoodFinder()
  const [meal, setMeal] = useState<Meal>(preset ?? mealNow)
  useEffect(() => { if (open) setMeal(preset ?? mealNow()) }, [open, preset])
  const [text, setText] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [active, setActive] = useState(0)
  const [listOpen, setListOpen] = useState(true)
  const listId = useId()
  const sentence = isSentence(text.trim())
  const results = useFoodSearch(!sentence ? text : '')
  const list = results.data ?? []
  const showList = listOpen && !sentence && text.trim().length >= 2

  const reset = () => { setMeal(mealNow()); setText(''); setItems([]); setActive(0); setListOpen(true); find.reset(); addEntry.reset(); addMany.reset() }
  const close = () => { reset(); onClose() }
  const pending = addEntry.isPending || addMany.isPending

  const patch = (key: number, p: Partial<Item>) => setItems((a) => a.map((i) => (i.key === key ? { ...i, ...p } : i)))
  const choose = (f: Food) => {
    setItems((a) => {
      const same = a.find((i) => i.food?.id === f.id)
      return same ? a.map((i) => (i === same ? { ...i, qty: String(round1(Number(i.qty) + STEP[i.unit])) } : i)) : [...a, fromFood(f)]
    })
    setText(''); setActive(0)
  }
  const work = () => {
    if (text.trim().length < 2 || find.isPending) return
    find.mutate(text.trim(), {
      onSuccess: (found) => {
        setItems((a) => [...a, ...found.map((f) => ({ ...(f.food ? fromFood(f.food) : { key: ++seq, food: null, alts: [], qty: '', unit: 'g' as UnitId }), asked: f.asked, alts: f.alternatives.slice(0, 3), qty: f.food ? String(f.grams) : '', unit: 'g' as UnitId }))])
        setText('')
      },
    })
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (sentence) work()
      else if (showList && !results.stale && list[active]) choose(list[active])
      return
    }
    if (!showList || list.length === 0) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, list.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Escape') { e.stopPropagation(); setListOpen(false) }
  }

  const ready = items.filter(valid)
  const total = ready.reduce((t, i) => add(t, nutrientsOf(i.food!, gramsOf(i))), ZERO)
  const submit = () => {
    if (ready.length === 0 || pending) return
    const rows = ready.map((i) => ({ meal, food_id: i.food!.id, grams: gramsOf(i) }))
    if (rows.length === 1) addEntry.mutate(rows[0], { onSuccess: close })
    else addMany.mutate(rows, { onSuccess: close })
  }

  const footer = (
    <div className="flex w-full flex-col gap-3">
      <p className="text-center text-sm tabular-nums text-muted-foreground">
        {kc(total.kcal)} kcal · P {Math.round(total.protein_g)} · C {Math.round(total.carbs_g)} · F {Math.round(total.fat_g)}
      </p>
      <button type="button" onClick={submit} disabled={ready.length === 0 || pending} className={btn('primary', 'cta', 'w-full')}>
        {pending ? <><Spinner />Adding…</> : ready.length === 0 ? 'Add food' : <><Plus size={20} weight="bold" aria-hidden="true" />Add {ready.length} {ready.length === 1 ? 'food' : 'foods'}</>}
      </button>
    </div>
  )

  return (
    <Sheet open={open} onClose={close} title="Add food" footer={footer}>
      <section aria-label="Add food" className="flex flex-col gap-4">
        <div role="radiogroup" aria-label="Meal" className="grid grid-cols-4 gap-2">
          {MEALS.map((m) => {
            const I = MEAL_ICON[m.id]
            const on = meal === m.id
            return (
              <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => setMeal(m.id)}
                className={`flex h-16 flex-col items-center justify-center gap-1 rounded-[var(--radius-lg)] text-sm font-bold transition-colors ${on ? 'bg-foreground text-background' : 'bg-[var(--surface-2)] text-foreground'}`}>
                <I size={20} weight={on ? 'fill' : 'regular'} aria-hidden="true" />{m.label}
              </button>
            )
          })}
        </div>

        <div className="relative">
          <label htmlFor={`${listId}-in`} className="sr-only">Search a food or describe your meal</label>
          <input
            id={`${listId}-in`}
            role="combobox"
            aria-expanded={showList && list.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList && list[active] ? `${listId}-${list[active].id}` : undefined}
            autoComplete="off"
            maxLength={300}
            placeholder="Search a food or describe your meal"
            value={text}
            onChange={(e) => { setText(e.target.value); setActive(0); setListOpen(true) }}
            onKeyDown={onKey}
            className="h-12 w-full rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] pl-12 pr-4 text-base text-foreground placeholder:text-[var(--text-faint)] focus:border-foreground"
          />
          <MagnifyingGlass size={20} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
        </div>

        {sentence && text.trim().length >= 2 && (
          <button type="button" onClick={work} disabled={find.isPending} className={btn('secondary', 'lg', 'w-full')}>
            {find.isPending ? <><Spinner />Working it out…</> : <><Sparkle size={20} weight="fill" aria-hidden="true" />Work out my meal</>}
          </button>
        )}
        {find.isError && <p role="alert" className="text-sm text-[var(--danger)]">{find.error.message}</p>}
        {find.isSuccess && find.data.length === 0 && <p className="text-sm text-muted-foreground">No foods found in that. Try naming them one by one.</p>}

        {showList && (
          <ul id={listId} role="listbox" aria-label="Foods" className="flex max-h-72 flex-col gap-2 overflow-y-auto">
            {list.length === 0 ? (
              <li className="px-4 py-3 text-sm text-muted-foreground">{results.isPending || results.stale ? <><Spinner />Searching…</> : 'Not in the food list'}</li>
            ) : list.map((f, i) => (
              <li
                key={f.id}
                id={`${listId}-${f.id}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => { e.preventDefault(); choose(f) }}
                className={`flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-full px-4 text-base ${i === active ? 'bg-foreground/15' : 'bg-[var(--surface-2)]'}`}
              >
                <span className="min-w-0 truncate font-semibold">{f.name}</span>
                <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{Math.round(Number(f.kcal))} kcal / 100 g</span>
              </li>
            ))}
          </ul>
        )}

        {items.length === 0 && !showList && !find.isPending && (
          <p className="py-6 text-center text-sm text-muted-foreground">Foods you choose appear here.</p>
        )}

        {items.length > 0 && (
          <ul aria-label="Foods to add" className="flex flex-col gap-3">
            {items.map((i) => {
              const units = unitsFor(i.food)
              const step = STEP[i.unit]
              const n = i.food && valid(i) ? nutrientsOf(i.food, gramsOf(i)) : null
              const remove = <button type="button" aria-label={`Remove ${i.food?.name ?? i.asked}`} onClick={() => setItems((a) => a.filter((x) => x.key !== i.key))} className={btn('quiet', 'icon')}><X size={18} aria-hidden="true" /></button>
              if (!i.food) {
                return (
                  <li key={i.key} className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--surface-2)] p-3">
                    <p className="min-w-0 pl-1 text-sm text-muted-foreground">“{i.asked}” is not in the food list.</p>
                    {remove}
                  </li>
                )
              }
              const setQty = (q: number) => patch(i.key, { qty: String(Math.max(step, round1(q))) })
              const setUnit = (u: UnitId) => {
                const per = units.find((x) => x.id === u)!.g
                patch(i.key, { unit: u, qty: String(Math.max(STEP[u], Math.round((gramsOf(i) / per) / STEP[u]) * STEP[u])) })
              }
              return (
                <li key={i.key} className="flex flex-col gap-3 rounded-[var(--radius-md)] bg-[var(--surface-2)] p-3">
                  <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate pl-1 text-base font-bold">{i.food.name}</p>
                    <p className="shrink-0 text-sm font-bold tabular-nums">{n ? `${kc(n.kcal)} kcal` : '—'}</p>
                    {remove}
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" aria-label={`Less ${i.food.name}`} onClick={() => setQty(Number(i.qty) - step)} className={btn('secondary', 'icon')}><Minus size={18} weight="bold" aria-hidden="true" /></button>
                    <input aria-label={`Amount of ${i.food.name}`} inputMode="decimal" value={i.qty} onChange={(e) => patch(i.key, { qty: e.target.value })}
                      className="h-11 w-16 shrink-0 rounded-full border border-[var(--border-strong)] bg-background px-2 text-center text-base tabular-nums text-foreground focus:border-foreground" />
                    <button type="button" aria-label={`More ${i.food.name}`} onClick={() => setQty(Number(i.qty) + step)} className={btn('secondary', 'icon')}><Plus size={18} weight="bold" aria-hidden="true" /></button>
                  </div>
                  <div role="radiogroup" aria-label={`Unit for ${i.food.name}`} className="flex gap-2 overflow-x-auto">
                      {units.map((u) => (
                        <button key={u.id} type="button" role="radio" aria-checked={i.unit === u.id} onClick={() => setUnit(u.id)}
                          className={`h-11 max-w-28 shrink-0 truncate rounded-full px-3 text-sm font-bold ${i.unit === u.id ? 'bg-foreground text-background' : 'border border-[var(--border-strong)] text-foreground'}`}>
                          {u.id === 'g' ? 'g' : u.label}
                        </button>
                      ))}
                  </div>
                  {i.alts.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto" aria-label={`Other matches for ${i.asked ?? i.food.name}`}>
                      {i.alts.filter((a) => a.id !== i.food!.id).map((a) => (
                        <button key={a.id} type="button" onClick={() => patch(i.key, { food: a, alts: [i.food!, ...i.alts.filter((x) => x.id !== a.id)], unit: 'g', qty: String(gramsOf(i)) })}
                          className="h-11 max-w-48 shrink-0 truncate rounded-full border border-[var(--border-strong)] px-4 text-sm text-foreground">{a.name}</button>
                      ))}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {(addEntry.isError || addMany.isError) && <p role="alert" className="text-sm text-[var(--danger)]">Couldn’t add. Try again.</p>}
      </section>
    </Sheet>
  )
}
