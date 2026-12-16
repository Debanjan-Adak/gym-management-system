import { Barbell, Coffee, Cookie, Drop, Fire, ForkKnife, Grains, MagnifyingGlass, MoonStars, Plus, Sparkle, Target as TargetIcon, Trash } from '@phosphor-icons/react'
import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { chartGrid, chartTick, chartTooltip } from '@/components/shared/chartStyle'
import { DateNav } from '@/components/shared/DateNav'
import { primaryBtn } from '@/components/shared/Field'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Amount, CompactRow, ListCard, StatStrip } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { Sheet } from '@/components/shared/Sheet'
import { useUserId } from '../member/api'
import {
  add, MEALS, nutrientsOf, useDayLog, useFoodFinder, useFoodSearch, useLogActions, unitsFor, useMyTarget, useRangeLog, ZERO,
  type UnitId,
  type Food, type Found, type Meal, type Target,
} from './nutrition-api'
import { Spinner } from '@/components/ui/spinner'

const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const g = (n: number) => `${Math.round(n)} g`
const kc = (n: number) => Math.round(n).toLocaleString('en-IN')
type View = 'day' | 'week' | 'month'
const MEAL_ICON: Record<Meal, typeof Coffee> = { BREAKFAST: Coffee, LUNCH: ForkKnife, DINNER: MoonStars, SNACK: Cookie }

/** The Monday-to-Sunday week, or the calendar month, that holds the day. */
function rangeOf(view: View, day: string) {
  if (view === 'day') return { from: day, to: day }
  if (view === 'week') {
    const dow = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
    const from = shift(day, -dow)
    return { from, to: shift(from, 6) }
  }
  const from = `${day.slice(0, 7)}-01`
  const next = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 1))
  return { from, to: shift(next.toISOString().slice(0, 10), -1) }
}
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' })
const rangeLabel = (view: View, r: { from: string; to: string }) =>
  view === 'day' ? (r.from === istToday() ? 'Today' : r.from === shift(istToday(), -1) ? 'Yesterday' : fmt(r.from, { weekday: 'short', day: 'numeric', month: 'short' }))
    : view === 'week' ? `${fmt(r.from, { day: 'numeric', month: 'short' })} – ${fmt(r.to, { day: 'numeric', month: 'short' })}`
      : fmt(r.from, { month: 'long', year: 'numeric' })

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
        className="h-12 rounded-full border border-[var(--border-strong)] bg-background pl-12 pr-5 text-base text-foreground placeholder:text-[var(--text-faint)] focus:border-foreground"
      />
      <MagnifyingGlass size={20} aria-hidden="true" className="pointer-events-none absolute bottom-3.5 left-4 text-muted-foreground" />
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

/** Describe the meal in words; each food found comes back with a weight you can change before adding. */
function Finder({ meal, day, onDone }: { meal: Meal; day: string; onDone: () => void }) {
  const find = useFoodFinder()
  const { addMany } = useLogActions(day)
  const [text, setText] = useState('')
  const [rows, setRows] = useState<{ asked: string; grams: string; food: Food | null; alts: Food[] }[]>([])
  const run = () => {
    if (text.trim().length < 2) return
    find.mutate(text.trim(), { onSuccess: (items: Found[]) => setRows(items.map((i) => ({ asked: i.asked, grams: String(i.grams), food: i.food, alts: i.alternatives }))) })
  }
  const ready = rows.filter((r) => r.food && Number(r.grams) > 0 && Number(r.grams) <= 3000)
  const total = ready.reduce((t, r) => t + nutrientsOf(r.food!, Number(r.grams)).kcal, 0)
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border p-4">
      <label htmlFor="finder" className="inline-flex items-center gap-2 text-sm font-semibold"><Sparkle size={18} weight="fill" aria-hidden="true" />Describe what you ate</label>
      <div className="flex gap-2">
        <input id="finder" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} placeholder="2 rotis, a bowl of dal and a banana"
          className="h-12 min-w-0 flex-1 rounded-full border border-[var(--border-strong)] bg-background px-5 text-base text-foreground placeholder:text-[var(--text-faint)] focus:border-foreground" />
        <button type="button" onClick={run} aria-label="Find" disabled={find.isPending || text.trim().length < 2} className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground disabled:opacity-50">{find.isPending ? <Spinner /> : <MagnifyingGlass size={20} weight="bold" aria-hidden="true" />}</button>
      </div>
      {find.isError && <p role="alert" className="text-sm text-[var(--danger)]">{find.error.message}</p>}
      {find.isSuccess && rows.length === 0 && <p className="text-sm text-muted-foreground">No foods found in that. Try naming them one by one.</p>}
      {rows.length > 0 && (
        <>
          <ul className="flex flex-col gap-3">
            {rows.map((r, i) => (
              <li key={i} className="flex flex-col gap-2 border-t border-dashed pt-3 first:border-t-0 first:pt-0">
                {r.food ? (
                  <div className="flex items-center gap-2">
                    <select aria-label={`Food for ${r.asked}`} value={r.food.id} onChange={(e) => setRows((p) => p.map((x, j) => (j === i ? { ...x, food: [x.food!, ...x.alts].find((f) => f.id === e.target.value) ?? x.food } : x)))}
                      className="h-11 min-w-0 flex-1 rounded-full border border-[var(--border-strong)] bg-background px-4 text-sm">
                      {[r.food, ...r.alts].filter((f, k, a) => a.findIndex((y) => y.id === f.id) === k).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                    <input aria-label={`Grams of ${r.asked}`} inputMode="decimal" value={r.grams} onChange={(e) => setRows((p) => p.map((x, j) => (j === i ? { ...x, grams: e.target.value } : x)))}
                      className="h-11 w-20 rounded-full border border-[var(--border-strong)] bg-background px-3 text-center text-sm tabular-nums" />
                    <span className="text-sm text-muted-foreground">g</span>
                    <button type="button" aria-label={`Remove ${r.asked}`} onClick={() => setRows((p) => p.filter((_, j) => j !== i))} className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/10"><Trash size={18} aria-hidden="true" /></button>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">“{r.asked}” is not in the food list.</p>
                )}
                {r.food && Number(r.grams) > 0 && <p className="text-xs tabular-nums text-muted-foreground">{Math.round(nutrientsOf(r.food, Number(r.grams)).kcal)} kcal · protein {g(nutrientsOf(r.food, Number(r.grams)).protein_g)}</p>}
              </li>
            ))}
          </ul>
          <button type="button" disabled={ready.length === 0 || addMany.isPending} onClick={() => addMany.mutate(ready.map((r) => ({ meal, food_id: r.food!.id, grams: Number(r.grams) })), { onSuccess: onDone })} className={`${primaryBtn} self-end`}>
            {addMany.isPending ? <><Spinner />Adding…</> : <><Plus size={18} aria-hidden="true" />Add {ready.length} {ready.length === 1 ? 'food' : 'foods'} · {Math.round(total)} kcal</>}
          </button>
          {addMany.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn’t add. Try again.</p>}
        </>
      )}
    </div>
  )
}

function AddFood({ day, onDone }: { day: string; onDone: () => void }) {
  const { addEntry } = useLogActions(day)
  const [meal, setMeal] = useState<Meal>('BREAKFAST')
  const [food, setFood] = useState<Food | null>(null)
  const [qty, setQty] = useState('')
  const [unit, setUnit] = useState<UnitId>('g')
  const [key, setKey] = useState(0)
  const units = unitsFor(food)
  const per = units.find((u) => u.id === unit) ?? units[0]
  const n = Math.round(Number(qty) * per.g * 10) / 10
  const pick = (f: Food | null) => { setFood(f); setUnit(f?.serving_g ? 'serving' : 'g'); if (f?.serving_g && !qty) setQty('1') }
  const ok = !!food && Number.isFinite(n) && n > 0 && n <= 3000
  const chip = 'min-h-11 rounded-full border px-4 text-sm font-semibold aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background'
  const submit = () => {
    if (!ok) return
    addEntry.mutate({ meal, food_id: food!.id, grams: n }, { onSuccess: () => { setFood(null); setQty(''); setUnit('g'); setKey((k) => k + 1); onDone() } })
  }
  return (
    <section aria-label="Add food">
      <div role="radiogroup" aria-label="Meal" className="mb-4 flex flex-wrap gap-2">
        {MEALS.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={meal === m.id} onClick={() => setMeal(m.id)} className={`${chip} inline-flex items-center gap-2`}>{(() => { const I = MEAL_ICON[m.id]; return <I size={18} aria-hidden="true" /> })()}{m.label}</button>
        ))}
      </div>
      <Finder meal={meal} day={day} onDone={onDone} />
      <p className="my-3 text-center text-xs text-muted-foreground">or pick one food</p>
      <div className="flex flex-col gap-4">
        <FoodPicker key={key} value={food} onPick={pick} />
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <label htmlFor="qty" className="text-sm text-muted-foreground">How much</label>
            <input id="qty" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()}
              className="h-12 w-full min-w-0 rounded-full border border-[var(--border-strong)] bg-background px-5 text-base tabular-nums text-foreground focus:border-foreground" />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="unit" className="text-sm text-muted-foreground">Measured in</label>
            <select id="unit" value={unit} onChange={(e) => setUnit(e.target.value as UnitId)}
              className="h-12 rounded-full border border-[var(--border-strong)] bg-background px-4 text-base text-foreground focus:border-foreground">
              {units.map((u) => <option key={u.id} value={u.id}>{u.label}{u.id === 'g' ? '' : ` (${Math.round(u.g)} g)`}</option>)}
            </select>
          </div>
        </div>
        <button type="button" onClick={submit} disabled={!ok || addEntry.isPending} className={`${primaryBtn} self-end`}>{addEntry.isPending ? <><Spinner />Adding…</> : 'Add'}</button>
      </div>
      {food && ok && (
        <p className="mt-3 text-sm tabular-nums text-muted-foreground">
          {(() => { const x = nutrientsOf(food, n); return `${Math.round(n)} g · ${Math.round(x.kcal)} kcal · protein ${g(x.protein_g)} · carbs ${g(x.carbs_g)} · fat ${g(x.fat_g)}` })()}
        </p>
      )}
      {addEntry.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn’t add. Try again.</p>}
    </section>
  )
}


/** What the calculator worked out for this member, or what it still needs from them. */
function TargetCard({ target, missing, loading }: { target: Target | null; missing: string[]; loading: boolean }) {
  const box = 'rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5'
  if (loading) return <div className={`${box} skeleton h-40`} aria-busy="true" />
  if (!target) {
    return (
      <section aria-labelledby="target" className={box}>
        <h2 id="target" className="mb-1 inline-flex items-center gap-2 text-lg font-extrabold"><TargetIcon size={20} aria-hidden="true" />Your daily target</h2>
        <p className="mb-3 text-sm text-muted-foreground">To work out your calories and protein we need your {missing.join(', ')}. Add them to your health profile.</p>
        <Link to="/member/profile" className="inline-flex h-12 items-center rounded-full border px-6 text-base font-medium hover:bg-foreground/10">Open my profile</Link>
      </section>
    )
  }
  const goal = target.goal === 'lose' ? 'to lose fat, 500 kcal under what you burn' : target.goal === 'gain' ? 'to build muscle, 300 kcal over what you burn' : 'to hold your weight'
  return (
    <section aria-labelledby="target" className={box}>
      <h2 id="target" className="mb-1 inline-flex items-center gap-2 text-lg font-extrabold"><TargetIcon size={20} aria-hidden="true" />Your daily target</h2>
      <p className="amount text-4xl font-black tabular-nums">{kc(target.kcal)} <span className="text-base font-semibold text-muted-foreground">kcal</span></p>
      <p className="mt-1 text-sm text-muted-foreground">Set {goal}. You burn about {kc(target.tdee)} kcal a day (resting {kc(target.bmr)}).</p>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
        <div><dt className="inline-flex items-center gap-1.5 text-muted-foreground"><Barbell size={16} aria-hidden="true" />Protein</dt><dd className="font-semibold tabular-nums">{g(target.protein_g)}</dd></div>
        <div><dt className="inline-flex items-center gap-1.5 text-muted-foreground"><Grains size={16} aria-hidden="true" />Carbs</dt><dd className="font-semibold tabular-nums">{g(target.carbs_g)}</dd></div>
        <div><dt className="inline-flex items-center gap-1.5 text-muted-foreground"><Drop size={16} aria-hidden="true" />Fat</dt><dd className="font-semibold tabular-nums">{g(target.fat_g)}</dd></div>
      </dl>
      <p className="mt-4 text-xs text-muted-foreground">An estimate from your height, weight, age and activity. Not medical advice.</p>
    </section>
  )
}

/** Where the calories came from: protein and carbs 4 kcal a gram, fat 9. */
function MacroSplit({ total }: { total: { protein_g: number; carbs_g: number; fat_g: number } }) {
  const parts = [
    { name: 'Protein', kcal: total.protein_g * 4, fill: 'var(--success)' },
    { name: 'Carbs', kcal: total.carbs_g * 4, fill: 'var(--accent)' },
    { name: 'Fat', kcal: total.fat_g * 9, fill: 'var(--text-muted)' },
  ]
  const sum = parts.reduce((t, p) => t + p.kcal, 0)
  return (
    <section aria-label="Where your calories came from" className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <h2 className="mb-3 inline-flex items-center gap-2 text-lg font-extrabold"><Grains size={20} aria-hidden="true" />Where calories came from</h2>
      {sum === 0 ? <p className="text-sm text-muted-foreground">Log a meal to see the split.</p> : (
        <div className="flex items-center gap-5">
          <div className="size-32 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={parts} dataKey="kcal" innerRadius="62%" outerRadius="100%" stroke="none" isAnimationActive={false}>
                  {parts.map((p) => <Cell key={p.name} fill={p.fill} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="flex flex-col gap-2 text-sm">
            {parts.map((p) => (
              <li key={p.name} className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full" style={{ background: p.fill }} /><span className="font-semibold">{p.name}</span><span className="tabular-nums text-muted-foreground">{Math.round((p.kcal / sum) * 100)}%</span></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

/** One bar per nutrient: what was eaten against the target. */
function Progress({ total, target }: { total: ReturnType<typeof add>; target: Target | null }) {
  const rows = [
    { label: 'Calories', v: total.kcal, t: target?.kcal, unit: 'kcal', Icon: Fire },
    { label: 'Protein', v: total.protein_g, t: target?.protein_g, unit: 'g', Icon: Barbell },
    { label: 'Carbs', v: total.carbs_g, t: target?.carbs_g, unit: 'g', Icon: Grains },
    { label: 'Fat', v: total.fat_g, t: target?.fat_g, unit: 'g', Icon: Drop },
  ]
  return (
    <section aria-label="Against your target" className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <ul className="flex flex-col gap-4">
        {rows.map((r) => {
          const pct = r.t ? Math.min(100, (r.v / r.t) * 100) : 0
          return (
            <li key={r.label}>
              <div className="mb-1.5 flex items-baseline justify-between text-sm">
                <span className="inline-flex items-center gap-2 font-semibold"><r.Icon size={18} aria-hidden="true" />{r.label}</span>
                <span className="tabular-nums text-muted-foreground">{kc(r.v)}{r.t ? ` of ${kc(r.t)}` : ''} {r.unit}</span>
              </div>
              <div role="progressbar" aria-label={r.label} aria-valuenow={Math.round(r.v)} aria-valuemin={0} aria-valuemax={r.t ?? undefined} className="h-2.5 overflow-hidden rounded-full bg-secondary">
                <div className={`h-full rounded-full ${r.t && r.v > r.t * 1.1 ? 'bg-[var(--danger)]' : 'bg-[var(--success)]'}`} style={{ width: `${pct}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Week and month: averages, a bar for every day against the target, and the days listed. */
function Summary({ range, view, target, onOpenDay }: { range: { from: string; to: string }; view: View; target: Target | null; onOpenDay: (d: string) => void }) {
  const log = useRangeLog(range.from, range.to)
  const days = useMemo(() => {
    const by = new Map<string, ReturnType<typeof add>>()
    for (const r of log.data ?? []) if (r.foods) by.set(r.eaten_on, add(by.get(r.eaten_on) ?? ZERO, nutrientsOf(r.foods, Number(r.grams))))
    const out: { d: string; n: ReturnType<typeof add> | null }[] = []
    for (let d = range.from; d <= range.to; d = shift(d, 1)) out.push({ d, n: by.get(d) ?? null })
    return out
  }, [log.data, range.from, range.to])
  const logged = days.filter((x) => x.n)
  const avg = (k: keyof typeof ZERO) => (logged.length ? logged.reduce((t, x) => t + x.n![k], 0) / logged.length : 0)
  const onTarget = target ? logged.filter((x) => Math.abs(x.n!.kcal - target.kcal) <= target.kcal * 0.1).length : null
  const data = days.map((x) => ({ d: x.d, label: fmt(x.d, view === 'week' ? { weekday: 'short' } : { day: 'numeric' }), kcal: x.n ? Math.round(x.n.kcal) : 0 }))

  return (
    <>
      <StatStrip loading={log.isPending} items={[
        { label: 'Average calories', value: `${kc(avg('kcal'))} kcal` },
        { label: 'Average protein', value: g(avg('protein_g')) },
        { label: 'Days logged', value: `${logged.length} of ${days.length}` },
        { label: 'Days on target', value: onTarget === null ? '–' : `${onTarget}` },
      ]} />
      <div className="mb-4"><MacroSplit total={{ protein_g: avg('protein_g'), carbs_g: avg('carbs_g'), fat_g: avg('fat_g') }} /></div>
      <section aria-label="Calories each day" className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
        <h2 className="mb-3 inline-flex items-center gap-2 text-lg font-extrabold"><Fire size={20} aria-hidden="true" />Calories each day</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
              <CartesianGrid {...chartGrid} />
              <XAxis dataKey="label" tick={chartTick} axisLine={false} tickLine={false} interval={view === 'month' ? 2 : 0} />
              <YAxis tick={chartTick} axisLine={false} tickLine={false} width={48} />
              <Tooltip {...chartTooltip} cursor={{ fill: 'var(--surface-2)' }} formatter={(v) => [`${kc(Number(v))} kcal`, 'Eaten']} labelFormatter={(_, p) => (p?.[0] ? fmt(p[0].payload.d, { weekday: 'long', day: 'numeric', month: 'short' }) : '')} />
              {target && <ReferenceLine y={target.kcal} stroke="var(--text-muted)" strokeDasharray="4 4" label={{ value: 'Target', fill: 'var(--text-muted)', fontSize: 12, position: 'insideTopRight' }} />}
              <Bar dataKey="kcal" fill="var(--success)" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        {logged.length === 0 && !log.isPending && <p className="mt-2 text-sm text-muted-foreground">Nothing logged in this {view}.</p>}
      </section>
      <ListCard title="Day by day" empty={logged.length === 0 ? 'Nothing logged' : undefined} pageSize={0}>
        {[...logged].reverse().map((x) => (
          <button key={x.d} type="button" onClick={() => onOpenDay(x.d)} className="block w-full text-left">
            <CompactRow
              title={fmt(x.d, { weekday: 'long', day: 'numeric', month: 'short' })}
              meta={`Protein ${g(x.n!.protein_g)} · carbs ${g(x.n!.carbs_g)} · fat ${g(x.n!.fat_g)}`}
              value={<Amount value={kc(x.n!.kcal)} suffix="kcal" />}
            />
          </button>
        ))}
      </ListCard>
    </>
  )
}

/** The day: what was eaten against the target, then each meal. Adding food opens in a window. */
function DayView({ day, target }: { day: string; target: Target | null }) {
  const log = useDayLog(day)
  const { remove } = useLogActions(day)
  const rows = log.data ?? []
  const total = rows.reduce((t, r) => (r.foods ? add(t, nutrientsOf(r.foods, Number(r.grams))) : t), ZERO)
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-stretch">
        <Progress total={total} target={target} />
        <MacroSplit total={total} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
        {MEALS.map((m) => {
          const items = rows.filter((r) => r.meal === m.id)
          const kcal = items.reduce((t, r) => t + (r.foods ? nutrientsOf(r.foods, Number(r.grams)).kcal : 0), 0)
          return (
            <ListCard key={m.id} title={<span className="inline-flex items-center gap-2">{(() => { const I = MEAL_ICON[m.id]; return <I size={20} aria-hidden="true" /> })()}{m.label}{items.length ? ` · ${Math.round(kcal)} kcal` : ''}</span>} empty={items.length === 0 ? 'Nothing logged' : undefined} pageSize={0}>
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

export default function NutritionPage() {
  const today = istToday()
  const userId = useUserId()
  const [view, setView] = useState<View>('day')
  const [day, setDay] = useState(today)
  const [adding, setAdding] = useState(false)
  const t = useMyTarget(userId)
  const target = t.data?.target ?? null
  const range = rangeOf(view, day)
  const step = (n: number) => setDay((d) => (view === 'day' ? shift(d, n) : view === 'week' ? shift(d, 7 * n) : new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 10)))
  const limit = shift(today, -400)

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Nutrition</h1>
        <AddAction label="Add food" onClick={() => { setView('day'); setAdding(true) }} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterTabs label="Period" value={view} onChange={setView} tabs={[{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]} />
        <DateNav
          unit={view}
          label={rangeLabel(view, range)}
          onPrev={() => step(-1)}
          onNext={() => step(1)}
          canPrev={range.from > limit}
          canNext={range.to < today}
          pick={{ value: day, max: today, min: limit, onPick: (d) => d && setDay(d) }}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="min-w-0">
          {view === 'day' ? <DayView day={day} target={target} /> : <Summary range={range} view={view} target={target} onOpenDay={(d) => { setDay(d); setView('day') }} />}
        </div>
        <div className="lg:sticky lg:top-6"><TargetCard target={target} missing={t.data?.missing ?? []} loading={t.isPending} /></div>
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add food">
        <AddFood day={day} onDone={() => setAdding(false)} />
      </Sheet>
    </>
  )
}
