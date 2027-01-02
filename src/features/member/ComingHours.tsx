import { ArrowClockwise, UsersThree } from '@phosphor-icons/react'
import { Block, PillBars } from '@/components/kit'
import { btn } from '@/components/shared/styles'
import { useNow } from '@/lib/useNow'
import { useExpectedArrivals } from './api'
import { comingHours } from './coming-hours'

/** How many are still to come today, hour by hour. A count per hour, never names.
 *  `bare` leaves out the figure and note where a tile above already says them; with nobody to draw, the note stays.
 *  `yoga` is how many are coming with no time; only staff can read that. */
export function ComingHours({ bare, noTotal, yoga, onOpen }: { bare?: boolean; /** Leaves out the big figure and keeps the note. */ noTotal?: boolean; yoga?: number; /** Opens who they are. Staff only. */ onOpen?: () => void }) {
  const { data, isPending, isLoadingError: isError, refetch } = useExpectedArrivals()
  const { hours, total, busiest, tags, note } = comingHours(data ?? [], useNow(), yoga)
  return (
    // The figure stays over the bars at every width, so a long day gets the whole card.
    <div className={`${noTotal ? '[&_.kit-note]:!mt-0' : ''} col-span-full min-w-0 [&>*]:h-full [&_.kit-split]:!flex-col [&_.kit-split]:!items-stretch [&_.kit-visual]:!flex-none`}>
      <Block
        size="wide" icon={UsersThree} label="Coming today" onOpen={onOpen} loading={isPending && !bare}
        figure={bare || noTotal || (data && !hours.length) ? undefined : data ? String(total) : '–'}
        note={data ? (bare && hours.length ? undefined : note) : isError ? 'Couldn’t load' : undefined}
        visual={data && hours.length > 0 ? (
          <div className="kit-grow"><PillBars caption="Coming today by hour" data={hours} highlight={busiest} tags={tags} /></div>
        ) : data ? (
          // Nobody to draw: the note says it. Empty, but still a picture, so the card keeps no large icon.
          <></>
        ) : (
          // As tall as the bars while they load, so nothing below moves when they arrive.
          <div className={`flex h-[9.25rem] items-center justify-center lg:h-[11.25rem] ${isPending && bare ? 'skeleton rounded-[var(--radius-md)]' : ''}`}>
            {isError && !data && <button type="button" onClick={() => void refetch()} className={btn('secondary', 'cta')}><ArrowClockwise size={20} weight="bold" aria-hidden="true" />Try again</button>}
          </div>
        )}
      />
    </div>
  )
}
