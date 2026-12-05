import { Select } from '@/components/shared/Select'

// Adaptive filter: up to 3 short options stay a segmented pill control (it shrinks to fit, never scrolls). More than 3 become one
// dropdown showing the current choice and its count on screens under 1024px, and pills (wrapping) on wide screens.
export function FilterTabs<T extends string>({
  tabs, value, onChange, label,
}: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void; label: string }) {
  const many = tabs.length > 3
  const pills = (
    <div
      role="tablist"
      aria-label={label}
      className={`${many ? 'hidden lg:flex' : 'flex'} max-w-full flex-wrap rounded-3xl bg-secondary p-1 ${many ? 'w-fit' : 'w-full sm:w-fit'}`}
    >
      {tabs.map((t) => {
        const on = t.id === value
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={`flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-medium transition-colors sm:flex-none sm:gap-2 sm:px-4 ${on ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <span className="truncate">{t.label}</span>
            {t.count !== undefined && <span className="tabular-nums leading-none">{t.count}</span>}
          </button>
        )
      })}
    </div>
  )
  if (!many) return pills
  return (
    <>
      <div className="w-full sm:max-w-xs lg:hidden">
        <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className="h-12 w-full px-4 text-base text-foreground">
          {tabs.map((t) => (
            <option key={t.id} value={t.id}>{t.count !== undefined ? `${t.label} (${t.count})` : t.label}</option>
          ))}
        </Select>
      </div>
      {pills}
    </>
  )
}
