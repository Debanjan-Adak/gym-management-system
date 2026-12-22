import { Check } from '@phosphor-icons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { useUserId } from '../api'
import { cardColour, COLOUR_NAMES } from './cardColour'

/** The member's own choice of card colour, saved as they tap. The card above changes at once. */
export function CardColourPicker({ picked }: { picked?: string | null }) {
  const userId = useUserId()
  const qc = useQueryClient()
  const key = ['member', userId, 'details', 'card']
  const save = useMutation({
    mutationFn: async (colour: string) => {
      const { error } = await supabase.from('profiles').update({ card_colour: colour }).eq('id', userId)
      if (error) throw error
    },
    onMutate: async (colour) => {
      await qc.cancelQueries({ queryKey: key })
      const before = qc.getQueryData<object>(key)
      qc.setQueryData(key, { ...before, card_colour: colour })
      return { before }
    },
    onError: (_e, _c, ctx) => qc.setQueryData(key, ctx?.before),
  })
  const now = cardColour(userId, picked)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <p id="card-colour" className="text-base font-bold">Colour</p>
        <div role="group" aria-labelledby="card-colour" className="flex gap-2">
          {COLOUR_NAMES.map((c) => {
            const on = now === `--ref-${c}`
            return (
              <button key={c} type="button" aria-pressed={on} aria-label={c[0].toUpperCase() + c.slice(1)} onClick={() => { if (picked !== c) save.mutate(c) }}
                style={{ backgroundColor: `var(--ref-${c})` }} className="kit-press grid size-11 place-items-center rounded-full text-[var(--pass-ink)]">
                {on && <Check size={24} weight="bold" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      </div>
      {save.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save the colour. Try again.</p>}
    </div>
  )
}
