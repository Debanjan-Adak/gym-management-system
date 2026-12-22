import type { Icon as IconType } from '@phosphor-icons/react'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'
import { DotText } from '@/components/shared/Figure'
import { figureEms } from './geometry'
import { RoundButton, type RoundAction } from './RoundButton'
import type { Tone } from './types'

export type BlockProps = {
  tone?: Tone
  /** hero: full width, 288px, very large figure. tall: 296px, matches two small blocks stacked with gap-2. wide: full width, 144px. small: 144px. */
  size?: 'hero' | 'tall' | 'wide' | 'small'
  label: string
  icon?: IconType
  /** Already formatted: "12", "₹1,25,000", "1 hr 05 min", "–". */
  figure?: string
  /** Small word after the figure: "days left", "/ 30". */
  unit?: string
  /** One short line. */
  note?: ReactNode
  /** Round button, top right. It stays clickable on a block that is itself a link. */
  action?: RoundAction
  /** A kit picture (PillBars, SplitBar, Ring, DotColumns, WeekDots). Under the figure; beside it on a wide or hero block 448px or wider. */
  visual?: ReactNode
  /** Makes the whole card a link. The visual must then hold nothing clickable. */
  to?: string
  /** Makes the whole card a button. */
  onOpen?: () => void
  loading?: boolean
  /** The longest figure in a row of blocks: pass it to each so they share one number size. */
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
export function Block({ tone = 'ink', size = 'small', label, icon: Icon, figure, unit, note, action, visual, to, onOpen, loading, fit, className = '' }: BlockProps) {
  const shownFigure = loading ? (figure ?? '00') : figure
  // A small block with nothing but its name is a menu tile: the icon sits large at the bottom left.
  const bigIcon = Icon && shownFigure === undefined && !visual
  const open = !loading && (to || onOpen)
  const name = [label, figure, unit].filter(Boolean).join(' ')
  const cls = `kit-block kit-tone-${tone} kit-block-${size} kit-enter relative flex min-w-0 flex-col gap-3 rounded-[var(--radius-lg)] p-4 ${open ? 'kit-openable' : ''} ${loading ? 'skeleton tile-loading' : ''} ${className}`
  return (
    <div className={cls} {...(loading && { role: 'status', 'aria-busy': true, 'aria-label': `Loading ${label}` })}>
      {open && (to
        ? <Link to={to} aria-label={name} className="kit-cover" />
        : <button type="button" onClick={onOpen} aria-label={name} className="kit-cover" />)}
      <div className="flex items-start justify-between gap-2">
        <div className={`flex min-w-0 items-center gap-2 ${action ? 'min-h-12' : 'min-h-7'}`}>
          {Icon && !bigIcon && <Icon size={28} weight="fill" className="shrink-0" aria-hidden="true" />}
          <p className="line-clamp-2 min-w-0 break-words text-base font-bold leading-5">{label}</p>
        </div>
        {action && !loading && <RoundButton {...action} className="z-10" />}
      </div>
      {bigIcon ? (
        <div className="mt-auto">
          {note && <p className="kit-note mb-2 line-clamp-2 text-base leading-6">{note}</p>}
          <Icon size={48} weight="fill" aria-hidden="true" />
        </div>
      ) : (
        <div className="kit-body mt-auto">
          <div className="kit-split">
            {(shownFigure !== undefined || note) && (
              <div className="kit-figure-col min-w-0">
                {shownFigure !== undefined && (
                  <div className="kit-fig" data-len={Math.min(18, Math.ceil(figureEms(fit ?? shownFigure, unit) * 2))}>
                    {/* Dots are for figures; a word such as "Sun" uses the body font. */}
                    <p className={`dot-num flex flex-wrap items-baseline break-words ${/\d|^–$/.test(shownFigure) ? '' : 'num-plain'}`} style={{ '--fig-ems': figureEms(fit ?? shownFigure, unit) } as CSSProperties}>
                      <span className="whitespace-nowrap"><DotText value={shownFigure} /></span>
                      {unit && <span className="kit-unit">{unit}</span>}
                    </p>
                  </div>
                )}
                {(note || loading) && <p className="kit-note mt-2 line-clamp-2 text-base leading-6">{note ?? '\u00a0'}</p>}
              </div>
            )}
            {visual && <div className="kit-visual min-w-0">{visual}</div>}
          </div>
        </div>
      )}
    </div>
  )
}
