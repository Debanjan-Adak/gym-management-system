import type { Icon as IconType } from '@phosphor-icons/react'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'
import { DotText } from '@/components/shared/Figure'
import { isMoney } from '@/lib/format'
import { figureEms, shortMoney } from './geometry'
import { OpenArrow } from './OpenArrow'
import { RoundButton, type RoundAction } from './RoundButton'
import { TILE_ICON } from './tile-icons'
import type { Tone } from './types'

export type BlockProps = {
  tone?: Tone
  /** Each size has one height and one number size. hero: full width, 288px (216px on PC), 96px number. tall: 296px, matches two small
   *  blocks stacked with gap-2, 64px. wide: full width, 160px and up, 64px. small: 128px, 44px (176px, 64px on PC). A number too long for its card steps down 4px at a time. */
  size?: 'hero' | 'tall' | 'wide' | 'small'
  label: string
  /** The figure is money still owed: danger text instead of money green. For an ink or paper card. */
  owed?: boolean
  /** Top left, before the label. Left out, a known label brings its own (tile-icons.ts). A name-only tile shows it large at the bottom left instead. */
  icon?: IconType
  /** Already formatted: "12", "₹1,25,000", "1 hr 05 min", "–". */
  figure?: string
  /** Small word after the figure: "days left", "/ 30". */
  unit?: string
  /** One short line. While loading, pass a blank one ('\u00a0') if a line will surely come, so the card already has its height. */
  note?: ReactNode
  /** Words read out with the name of a link or button block, but not shown. */
  spoken?: string
  /** Round button, top right. It stays clickable on a block that is itself a link. */
  action?: RoundAction
  /** A choice for this card alone (day, week, month), top right. It takes the place of the arrow. */
  picker?: ReactNode
  /** A second small fact, top right, as a black pill. Not clickable. */
  badge?: ReactNode
  /** A kit picture (PillBars, SplitBar, DotColumns, WeekDots). Under the figure; beside it on a wide or hero block 448px or wider. */
  visual?: ReactNode
  /** Makes the whole card a link. The visual must then hold nothing clickable. */
  to?: string
  /** Makes the whole card a button. */
  onOpen?: () => void
  loading?: boolean
  /** The longest figure in a row of blocks: pass it to each so they share one number size. Small tiles ignore it. */
  fit?: string
  /** Layout classes only (col-span, row-span). */
  className?: string
}

/**
 * The card. A filled colour (or ink) with no border, one job: a label, one figure, at most one line.
 * The figure shrinks to fit its column and is never cut off.
 *
 * @example
 * <Block tone="orange" size="hero" label="Net this month" figure="₹1,25,000" note="₹20,000 to go" to="/owner/payments"
 *   visual={<SplitBar label="Goal" segments={[{ label: 'Collected', value: 125000 }]} total={145000} />} />
 */
export function Block({ tone = 'ink', size = 'small', label, icon, figure, unit, note, spoken, action, picker, badge, visual, owed, to, onOpen, loading, fit, className = '' }: BlockProps) {
  const Icon = icon ?? TILE_ICON[label]
  const whole = loading ? (figure ?? '00') : figure
  const short = size === 'small' && whole !== undefined ? shortMoney(whole) : undefined
  const shownFigure = short?.figure ?? whole
  const shownUnit = short?.unit ?? unit
  const widest = fit ?? whole ?? ''
  // A small tile's number is as big as its own digits allow; only a long one shrinks.
  const ems = short ? figureEms(short.figure, short.unit || unit) : figureEms(widest, unit)
  // A small block with nothing but its name is a menu tile: the icon sits large at the bottom left.
  const bigIcon = Icon && shownFigure === undefined && !visual && !note
  const open = !loading && (to || onOpen)
  const name = [label, figure, unit, spoken].filter(Boolean).join(' ')
  const cls = `kit-block kit-tone-${tone} kit-block-${size} relative flex min-w-0 flex-col gap-3 rounded-[var(--radius-lg)] p-4 ${open ? 'kit-openable' : ''} ${loading ? 'skeleton tile-loading' : ''} ${className}`
  return (
    <div className={cls} {...(loading && { role: 'status', 'aria-busy': true, 'aria-label': `Loading ${label}` })}>
      {open && (to
        ? <Link to={to} aria-label={name} className="kit-cover" />
        : <button type="button" onClick={onOpen} aria-label={name} className="kit-cover" />)}
      {/* A container, so the arrow can leave a narrow tile (title row under 10rem) to its title, as on a phone. */}
      <div className="@container flex items-start justify-between gap-2">
        <div className={`flex min-w-0 items-center gap-2 ${action ? 'min-h-12' : 'min-h-7'}`}>
          {Icon && !bigIcon && <Icon size={20} weight="fill" className="kit-icon kit-label-icon -ml-1 shrink-0" aria-hidden="true" />}
          {/* One weight for every tile's title (owner, 1 Jan 2027). */}
          <p className="line-clamp-2 min-w-0 break-words text-base font-bold leading-5">{label}</p>
        </div>
        {action && !loading && <RoundButton {...action} className="z-10 ml-auto" />}
        {picker && <div className="relative z-10 -mt-2 rounded-full bg-black/10 px-3">{picker}</div>}
        {badge && !loading && <span className={`-mr-1 ${action ? 'self-center' : '-mt-1'} inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[var(--occ-fg)] px-4 text-base font-bold tabular-nums text-white`}>{badge}</span>}
        {open && !action && !picker && !badge && <OpenArrow className="max-lg:hidden @max-[10rem]:hidden" />}
      </div>
      {bigIcon ? (
        <Icon size={48} weight="fill" className="kit-icon -ml-1 mt-auto" aria-hidden="true" />
      ) : (
        <div className="kit-body mt-auto">
          <div className="kit-split">
            {(shownFigure !== undefined || note) && (
              <div className="kit-figure-col min-w-0">
                {shownFigure !== undefined && (
                  <div className="kit-fig" data-len={Math.min(18, Math.ceil(ems * 2))}>
                    {/* Dots are for figures; a word such as "Sun" uses the body font. */}
                    <p className={`dot-num flex flex-wrap items-baseline break-words ${owed ? 'text-destructive' : isMoney(shownFigure) ? 'money' : ''} ${/\d|^–$/.test(shownFigure) ? '' : 'num-plain'}`} style={{ '--fig-ems': ems } as CSSProperties}>
                      <span className="whitespace-nowrap"><DotText key={loading ? 'loading' : 'ready'} value={shownFigure} /></span>
                      {shownUnit && <span className="kit-unit">{shownUnit}</span>}
                    </p>
                  </div>
                )}
                {note && <p className="kit-note mt-2 line-clamp-2 text-base leading-6">{note}</p>}
              </div>
            )}
            {visual && <div className="kit-visual min-w-0">{visual}</div>}
          </div>
        </div>
      )}
    </div>
  )
}
