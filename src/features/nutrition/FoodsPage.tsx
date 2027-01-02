import { Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { PageHead } from '@/components/kit/PageHead'
import { Field, primaryBtn } from '@/components/shared/Field'
import { Amount, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { useUnsaved, Window } from '@/components/shared/Window'
import { useAllFoods, useLoadStarterFoods, useSaveFood, type Food } from './nutrition-api'
import { Spinner } from '@/components/ui/spinner'

// Owner: the food table members pick from. Values are per 100 g.

const NUM = ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g'] as const
const LABEL: Record<(typeof NUM)[number], string> = { kcal: 'Calories (kcal)', protein_g: 'Protein (g)', carbs_g: 'Carbs (g)', fat_g: 'Fat (g)', fibre_g: 'Fibre (g)' }

/** Typed but not saved: the window asks before it drops it. */
function Dirty({ on }: { on: boolean }) { useUnsaved(on); return null }

function FoodSheet({ food, onClose }: { food: Food | null; onClose: () => void }) {
  const save = useSaveFood()
  const [name, setName] = useState(food?.name ?? '')
  const [aliases, setAliases] = useState((food?.aliases ?? []).join(', '))
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(NUM.map((k) => [k, food?.[k] == null ? '' : String(food[k])])))
  const [active, setActive] = useState(food?.is_active ?? true)
  const [first] = useState(() => JSON.stringify([name, aliases, vals, active]))
  const [tried, setTried] = useState(false)
  const max = (k: string) => (k === 'kcal' ? 900 : 100)
  const errs: Record<string, string> = {}
  if (name.trim().length < 1) errs.name = 'Enter a name'
  for (const k of NUM) {
    const v = vals[k].trim()
    if (v === '') { if (k !== 'fibre_g' && k !== 'kcal') continue; if (k === 'kcal') errs[k] = 'Enter calories'; continue }
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0 || n > max(k)) errs[k] = `0 to ${max(k)}`
  }
  const bad = Object.keys(errs).length > 0
  const submit = () => {
    setTried(true)
    if (bad) return
    const num = (k: string) => (vals[k].trim() === '' ? 0 : Number(vals[k]))
    save.mutate({
      id: food?.id,
      v: {
        name: name.trim(), aliases: aliases.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean).slice(0, 10),
        kcal: num('kcal'), protein_g: num('protein_g'), carbs_g: num('carbs_g'), fat_g: num('fat_g'),
        fibre_g: vals.fibre_g.trim() === '' ? null : Number(vals.fibre_g), is_active: active,
      },
    }, { onSuccess: onClose })
  }
  return (
    <Window open onClose={onClose} title={food ? 'Edit food' : 'Add food'} footer={
      <>
        {save.isError && <p role="alert" className="mr-auto self-center text-base text-[var(--danger)]">Couldn’t save. Is the name already used?</p>}
        <button type="button" onClick={submit} disabled={save.isPending} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : 'Save food'}</button>
      </>
    }>
      <Dirty on={JSON.stringify([name, aliases, vals, active]) !== first} />
      <div className="flex flex-col gap-4">
        <Field label="Name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} error={tried || name ? errs.name : undefined} />
        <Field label="Other names, comma separated" maxLength={300} placeholder="e.g. chapati, phulka" value={aliases} onChange={(e) => setAliases(e.target.value)} />
        <p className="text-base font-semibold">Per 100 g</p>
        <div className="grid grid-cols-2 gap-3">
          {NUM.map((k) => (
            <Field key={k} label={LABEL[k]} inputMode="decimal" value={vals[k]} onChange={(e) => setVals((p) => ({ ...p, [k]: e.target.value }))} error={tried || vals[k] ? errs[k] : undefined} />
          ))}
        </div>
        <label className="flex min-h-12 items-center gap-3 text-base">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-6 accent-[var(--accent)]" />
          Members can pick it
        </label>
      </div>
    </Window>
  )
}

export default function FoodsPage() {
  const foods = useAllFoods()
  const [editing, setEditing] = useState<Food | null | 'new'>(null)
  const load = useLoadStarterFoods()
  return (
    <>
      <PageHead title="Food list" actions={[{ label: 'Add food', Icon: Plus, onClick: () => setEditing('new') }]} />
      {foods.data?.length === 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border p-4">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">Start with about 1,000 Indian foods and dishes from the open Indian Nutrient Databank (values per 100 g). You can edit or hide any of them.</p>
          <button type="button" onClick={() => load.mutate()} disabled={load.isPending} className={primaryBtn}>{load.isPending ? <><Spinner />Loading…</> : 'Load the starter list'}</button>
          {load.isError && <p role="alert" className="basis-full text-sm text-[var(--danger)]">Couldn’t load the list. Try again.</p>}
        </div>
      )}
      <QueryList query={foods} emptyTitle="No foods yet" emptyHint="Add the foods members can log, with values per 100 g.">
        {(rows) => (
          <ListCard>
            {rows.map((f) => (
              <button key={f.id} type="button" onClick={() => setEditing(f)} className="block w-full text-left">
                <CompactRow
                  title={f.name}
                  tag={f.is_active ? undefined : <RowTag>Hidden</RowTag>}
                  meta={`P ${Number(f.protein_g)} · C ${Number(f.carbs_g)} · F ${Number(f.fat_g)} g`}
                  value={<Amount value={String(Number(f.kcal))} suffix="kcal" />}
                />
              </button>
            ))}
          </ListCard>
        )}
      </QueryList>
      {editing && <FoodSheet food={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}
