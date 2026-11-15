// A small segmented filter with a count on each tab (counts use the dot font). Plain buttons, no extra library.
export function FilterTabs<T extends string>({
  tabs, value, onChange, label,
}: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-full bg-secondary p-1">
      {tabs.map((t) => {
        const on = t.id === value
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={`flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors ${on ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {t.label}
            {t.count !== undefined && <span className="font-dot text-base leading-none">{t.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
