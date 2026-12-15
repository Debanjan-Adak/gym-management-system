/** In-page tabs as plain text with an orange underline, the same look as the section tabs at the top of a page. */
export function UnderlineTabs<T extends string>({
  tabs, value, onChange, label, className = '',
}: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void; label: string; className?: string }) {
  return (
    <div role="tablist" aria-label={label} className={`-mx-4 flex overflow-x-auto border-b px-4 [scrollbar-width:none] lg:mx-0 lg:px-0 ${className}`}>
      {tabs.map((t) => {
        const on = t.id === value
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={`-mb-px flex max-lg:first:ml-auto max-lg:last:mr-auto h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-[3px] px-3 text-sm transition-colors ${on ? 'border-accent font-semibold text-foreground' : 'border-transparent font-medium text-muted-foreground hover:text-foreground'}`}
          >
            {t.label}
            {t.count !== undefined && <span className="tabular-nums">{t.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
