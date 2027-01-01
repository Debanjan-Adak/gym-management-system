import { pickByKey, tabStop } from '@/lib/roving'
import { countBadge, underlineTab } from './styles'

/** In-page tabs as plain text with a 2px underline, the same look as the section tabs at the top of a page. */
export function UnderlineTabs<T extends string>({
  tabs, value, onChange, label, className = '',
}: { tabs: { id: T; label: string; /** Things waiting there. Hidden at 0. */ count?: number }[]; value: T; onChange: (id: T) => void; label: string; className?: string }) {
  const stop = tabStop(tabs.map((t) => t.id), value)
  return (
    <div role="tablist" aria-label={label} onKeyDown={pickByKey} className={`flex flex-wrap border-b max-lg:-mx-2 max-lg:gap-x-2 ${className}`}>
      {tabs.map((t) => {
        const on = t.id === value
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={t.id === stop ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={`-mb-px max-lg:px-2 ${underlineTab(on)}`}
          >
            {t.label}
            {!!t.count && <span className={countBadge}>{t.count}<span className="sr-only"> waiting</span></span>}
          </button>
        )
      })}
    </div>
  )
}
