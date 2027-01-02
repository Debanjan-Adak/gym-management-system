import { NoValue } from '@/components/shared/NoValue'
import { MagnifyingGlass, Minus, Plus, Sparkle, X } from '@phosphor-icons/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Digits } from '@/components/shared/Figure'
import { useUnsaved, Window } from '@/components/shared/Window'
import { toast } from '@/lib/toast'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import {
  add, MEALS, nutrientsOf, useFoodFinder, useFoodSearch, useLogActions, useRecentFoods, unitsFor, ZERO,
  type Food, type Meal, type UnitId,
} from './nutrition-api'
import { MEAL_ICON } from './meal-icons'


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

/** A comma is a decimal point on many phones. */
const amount = (qty: string) => Number(qty.replace(',', '.'))
const gramsOf = (i: Item) => {
  const per = unitsFor(i.food).find((u) => u.id === i.unit) ?? unitsFor(i.food)[0]
  return round1(amount(i.qty) * per.g)
}
const valid = (i: Item) => !!i.food && Number.isFinite(gramsOf(i)) && gramsOf(i) > 0 && gramsOf(i) <= 3000
const kc = (n: number) => Math.round(n).toLocaleString('en-IN')

/** "1 roti, 120 kcal", or per 100 g. */
const portion = (f: Food) => (f.serving_g ? `1 ${unitsFor(f).find((u) => u.id === 'serving')?.label ?? 'serving'}, ${kc((Number(f.kcal) * Number(f.serving_g)) / 100)} kcal` : `100 g, ${kc(Number(f.kcal))} kcal`)

/** Foods picked but not added yet: the window asks before it drops them. */
function Dirty({ on }: { on: boolean }) { useUnsaved(on); return null }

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
  const [focused, setFocused] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const recent = useRecentFoods(open)
  const listId = useId()
  const sentence = isSentence(text.trim())
  const results = useFoodSearch(!sentence ? text : '')
  const list = results.data ?? []
  const showList = listOpen && !sentence && text.trim().length >= 2
  // While looking for a food the picked ones step aside and the meals shrink to one line: a phone keyboard leaves little room.
  const searching = focused || text.trim().length >= 2

  const reset = () => { setMeal(mealNow()); setText(''); setItems([]); setActive(0); setListOpen(true); find.reset(); addEntry.reset(); addMany.reset() }
  const close = () => { reset(); onClose() }
  const pending = addEntry.isPending || addMany.isPending

  const patch = (key: number, p: Partial<Item>) => setItems((a) => a.map((i) => (i.key === key ? { ...i, ...p } : i)))
  const choose = (f: Food) => {
    setItems((a) => {
      const same = a.find((i) => i.food?.id === f.id)
      return same ? a.map((i) => (i === same ? { ...i, qty: String(round1(amount(i.qty) + STEP[i.unit])) } : i)) : [fromFood(f), ...a]
    })
    setText(''); setActive(0); input.current?.blur()
  }
  const work = () => {
    if (text.trim().length < 2 || find.isPending) return
    find.mutate(text.trim(), {
      onSuccess: (found) => {
        setItems((a) => [...found.map((f) => ({ ...(f.food ? fromFood(f.food) : { key: ++seq, food: null, alts: [], qty: '', unit: 'g' as UnitId }), asked: f.asked, alts: f.alternatives.slice(0, 3), qty: f.food ? String(f.grams) : '', unit: 'g' as UnitId })), ...a])
        setText(''); input.current?.blur()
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
  // A found food with an amount that can't be added: nothing goes until it is put right, so none is left behind.
  const wrong = items.some((i) => i.food && !valid(i))
  const total = ready.reduce((t, i) => add(t, nutrientsOf(i.food!, gramsOf(i))), ZERO)
  const submit = () => {
    if (ready.length === 0 || wrong || pending) return
    const rows = ready.map((i) => ({ meal, food_id: i.food!.id, grams: gramsOf(i) }))
    const onSuccess = () => {
      toast({ tone: 'done', title: `Added to ${MEALS.find((m) => m.id === meal)!.label.toLowerCase()}`, body: `${kc(total.kcal)} kcal` })
      close()
    }
    if (rows.length === 1) addEntry.mutate(rows[0], { onSuccess })
    else addMany.mutate(rows, { onSuccess })
  }

  const footer = (
    <div className="flex w-full flex-col gap-3">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2 tabular-nums">
        <span className="dot-num text-4xl"><Digits text={kc(total.kcal)} /><span className="unit">kcal</span></span>
        <span className="text-base text-muted-foreground">Protein {Math.round(total.protein_g)}, carbs {Math.round(total.carbs_g)}, fat {Math.round(total.fat_g)} g</span>
      </p>
      <button type="button" onClick={submit} disabled={ready.length === 0 || wrong || pending} className={btn('primary', 'cta', 'w-full')}>
        {pending ? <><Spinner />Adding…</> : wrong ? 'Check the amount' : ready.length === 0 ? 'Set an amount' : <><Plus size={20} weight="bold" aria-hidden="true" />Add {ready.length} {ready.length === 1 ? 'food' : 'foods'}</>}
      </button>
    </div>
  )

  return (
    <Window open={open} onClose={close} title="Add food" size="page" footer={searching || items.length === 0 ? undefined : footer}>
      <Dirty on={items.length > 0} />
      <section aria-label="Add food" className="flex flex-col gap-4">
        <div role="radiogroup" aria-label="Meal" className="grid grid-cols-[repeat(4,auto)] gap-2">
          {MEALS.map((m) => {
            const I = MEAL_ICON[m.id]
            const on = meal === m.id
            return (
              // mousedown would take the focus from the search and close the keyboard.
              <button key={m.id} type="button" role="radio" aria-checked={on} onMouseDown={(e) => e.preventDefault()} onClick={() => setMeal(m.id)}
                className={`flex ${searching ? 'h-12' : 'h-20'} flex-col items-center justify-center gap-1 rounded-[var(--radius-lg)] text-base font-bold transition-colors ${on ? 'bg-accent text-accent-foreground' : 'kit-tone-ink kit-card'}`}>
                {!searching && <I size={24} weight="fill" aria-hidden="true" />}{m.label}
              </button>
            )
          })}
        </div>

        {/* Stays on top while the foods scroll under it. */}
        <div className="sticky -top-4 z-10 -mx-4 -my-4 bg-background p-4">
        <div className="relative">
          <label htmlFor={`${listId}-in`} className="sr-only">Search or describe a meal</label>
          <input
            ref={input}
            id={`${listId}-in`}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            role="combobox"
            aria-expanded={showList && list.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList && list[active] ? `${listId}-${list[active].id}` : undefined}
            autoComplete="off"
            maxLength={300}
            placeholder="Search or describe a meal"
            value={text}
            onChange={(e) => { setText(e.target.value); setActive(0); setListOpen(true) }}
            onKeyDown={onKey}
            className="h-12 w-full rounded-full border border-[var(--border-strong)] bg-[var(--tile-ink)] pl-12 pr-12 text-base text-foreground placeholder:text-[var(--text-faint)] focus:border-foreground"
          />
          <MagnifyingGlass size={20} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
          {text && <button type="button" aria-label="Clear" onMouseDown={(e) => e.preventDefault()} onClick={() => setText('')} className="absolute right-0 top-0 grid size-12 place-items-center rounded-full"><X size={20} weight="bold" aria-hidden="true" /></button>}
        </div>
        </div>

        {sentence && text.trim().length >= 2 && (
          <button type="button" onClick={work} disabled={find.isPending} className={btn('secondary', 'lg', 'w-full')}>
            {find.isPending ? <><Spinner />Working it out…</> : <><Sparkle size={20} weight="fill" aria-hidden="true" />Work out my meal</>}
          </button>
        )}
        {find.isError && <p role="alert" className="text-base text-[var(--danger)]">{find.error.message}</p>}
        {find.isSuccess && find.data.length === 0 && <p className="text-base text-muted-foreground">No foods found</p>}

        {showList && (
          <ul id={listId} role="listbox" aria-label="Foods" className="flex flex-col gap-2">
            {list.length === 0 ? (
              <li className="px-4 py-3 text-base text-muted-foreground">{results.isLoadingError ? 'Couldn’t search. Try again.' : results.isPending || results.stale ? <><Spinner />Searching…</> : 'Not in the food list'}</li>
            ) : list.map((f, i) => (
              <li
                key={f.id}
                id={`${listId}-${f.id}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => { e.preventDefault(); choose(f) }}
                className={`flex min-h-[4.5rem] cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-md)] px-4 py-3 text-base ${i === active ? 'lg:bg-foreground/15 max-lg:bg-[var(--tile-ink)]' : 'bg-[var(--tile-ink)]'}`}
              >
                <span className="min-w-0">
                  <span className="line-clamp-2 break-words font-bold leading-6">{f.name}</span>
                  <span className="block leading-6 tabular-nums text-muted-foreground">{portion(f)}</span>
                </span>
                <Plus size={24} weight="bold" aria-hidden="true" className="shrink-0 text-accent" />
              </li>
            ))}
          </ul>
        )}

        {text.trim().length < 2 && (focused || items.length === 0) && !!recent.data?.length && (
          <section aria-label="Your last ones">
            <h3 className="text-lg font-extrabold leading-6">Your last ones</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {recent.data.map((f) => (
                <li key={f.id} className="max-w-full">
                  {/* mousedown would take the focus, grow the meals and move this button from under the finger. */}
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(f)} className="kit-press flex min-h-12 max-w-full items-center gap-2 rounded-full bg-[var(--tile-ink)] px-4 py-2 text-base font-bold text-foreground">
                    <span className="line-clamp-2 min-w-0 break-words text-left">{f.name}</span><Plus size={20} weight="bold" aria-hidden="true" className="shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!searching && items.length > 0 && (
          <ul aria-label="Foods to add" className="flex flex-col gap-3">
            {items.map((i) => {
              const units = unitsFor(i.food)
              const step = STEP[i.unit]
              const n = i.food && valid(i) ? nutrientsOf(i.food, gramsOf(i)) : null
              const remove = <button type="button" aria-label={`Remove ${i.food?.name ?? i.asked}`} onClick={() => setItems((a) => a.filter((x) => x.key !== i.key))} className={btn('quiet', 'icon')}><X size={18} aria-hidden="true" /></button>
              if (!i.food) {
                return (
                  <li key={i.key} className="flex items-center justify-between gap-3 kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
                    <p className="min-w-0 pl-1 text-base text-muted-foreground">“{i.asked}” not found</p>
                    {remove}
                  </li>
                )
              }
              const setQty = (q: number) => patch(i.key, { qty: String(Math.max(step, round1(q || 0))) })
              const setUnit = (u: UnitId) => {
                const per = units.find((x) => x.id === u)!.g
                patch(i.key, { unit: u, qty: String(Math.max(STEP[u], Math.round((gramsOf(i) / per) / STEP[u]) * STEP[u])) })
              }
              return (
                <li key={i.key} className="kit-tone-ink kit-card kit-enter flex flex-col gap-3 rounded-[var(--radius-lg)] p-4">
                  <div className="flex items-center gap-2">
                    <p className="line-clamp-2 min-w-0 flex-1 break-words pl-1 text-base font-bold">{i.food.name}</p>
                    <p className="dot-num shrink-0 text-2xl">{n ? kc(n.kcal) : <NoValue />}<span className="unit">kcal</span></p>
                    {remove}
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" aria-label={`Less ${i.food.name}`} onClick={() => setQty(amount(i.qty) - step)} className={btn('secondary', 'icon')}><Minus size={18} weight="bold" aria-hidden="true" /></button>
                    <input aria-label={`Amount of ${i.food.name}`} aria-invalid={!n} inputMode="decimal" value={i.qty} onChange={(e) => patch(i.key, { qty: e.target.value })}
                      className="h-11 w-16 shrink-0 rounded-full border border-[var(--border-strong)] bg-background px-2 text-center text-base tabular-nums text-foreground focus:border-foreground aria-[invalid=true]:border-[var(--danger)]" />
                    <button type="button" aria-label={`More ${i.food.name}`} onClick={() => setQty(amount(i.qty) + step)} className={btn('secondary', 'icon')}><Plus size={18} weight="bold" aria-hidden="true" /></button>
                  </div>
                  {!n && <p role="alert" className="text-base text-[var(--danger)]">{gramsOf(i) > 3000 ? 'Too much. Up to 3,000 g.' : 'Enter an amount.'}</p>}
                  <div role="radiogroup" aria-label={`Unit for ${i.food.name}`} className="flex flex-wrap gap-2">
                      {units.map((u) => (
                        <button key={u.id} type="button" role="radio" aria-checked={i.unit === u.id} onClick={() => setUnit(u.id)}
                          className={`h-11 max-w-28 shrink-0 truncate rounded-full px-3 text-base font-bold ${i.unit === u.id ? 'bg-accent text-accent-foreground' : 'border border-[var(--border-strong)] text-foreground'}`}>
                          {u.id === 'g' ? 'g' : u.label}
                        </button>
                      ))}
                  </div>
                  {i.alts.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto" aria-label={`Other matches for ${i.asked ?? i.food.name}`}>
                      {i.alts.filter((a) => a.id !== i.food!.id).map((a) => (
                        <button key={a.id} type="button" onClick={() => patch(i.key, { food: a, alts: [i.food!, ...i.alts.filter((x) => x.id !== a.id)], unit: 'g', qty: String(gramsOf(i)) })}
                          className="min-h-11 max-w-48 shrink-0 rounded-full border border-[var(--border-strong)] px-4 py-1 text-base leading-5 text-foreground"><span className="line-clamp-2 break-words">{a.name}</span></button>
                      ))}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {(addEntry.isError || addMany.isError) && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t add. Try again.</p>}
      </section>
    </Window>
  )
}
