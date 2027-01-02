import { CaretDown } from '@phosphor-icons/react'
import { ChevronDown, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, ChevronsUpDown, ChevronUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useWide } from '@/lib/useWide'
import { FilterChips } from './FilterChips'
import { SearchField, STICKY_PAGE, STICKY_PC } from './SearchField'

/** The one toolbar above every table: search on the left, then the filters in view, the page's one action on the right. On a phone the filters wrap onto the next line.
 *  The search stays at the top while the list scrolls: the whole line on a PC, the search and its action on a phone. */
export function DataToolbar({ search, onSearch, placeholder, status, columns, filters, action, stacked }: {
  /** For a list with many filters: search and action on one line, the filters on the next. */
  stacked?: boolean
  search: string
  onSearch: (v: string) => void
  placeholder: string
  /** Its first option means "all": it has no pill, no pill picked means all. */
  status?: { value: string; onChange: (v: string) => void; options: { value: string; label: string; count?: number }[] }
  columns?: { id: string; label: string; visible: boolean; onToggle: (v: boolean) => void }[]
  filters?: ReactNode
  action?: ReactNode
}) {
  const all = status?.options[0].value ?? ''
  const wide = useWide()
  const field = <SearchField value={search} onChange={onSearch} label={placeholder} className={`min-w-0 max-lg:flex-1 ${stacked ? 'lg:w-[28rem]' : 'lg:w-72'}`} />
  const act = action && <div className={`flex items-center gap-2 lg:ml-auto ${stacked ? '' : 'lg:order-last'}`}>{action}</div>
  return (
    <>
    {/* A phone's own bar, straight in the page: inside the toolbar it could only stick as long as the toolbar is in view. */}
    {!wide && <div className={`${STICKY_PAGE} flex items-center gap-2`}>{field}{act}</div>}
    <div className={`mb-4 flex flex-wrap items-center gap-2 ${STICKY_PC} lg:mb-2`}>
      {wide && field}
      {wide && act}
      {(status || filters || columns) && (
        <div role="group" aria-label="Filters" className={`kit-filters flex flex-wrap items-center gap-2 max-lg:w-full ${stacked ? 'lg:w-full' : ''}`}>
          {status && <FilterChips status value={status.value === all ? null : status.value} options={status.options.slice(1)} onChange={(v) => status.onChange(v ?? all)} />}
          {filters}
          {columns && wide && <ColumnsMenu columns={columns} />}
        </div>
      )}
    </div>
    </>
  )
}

/** Which columns the table shows (PC only: a phone shows rows). */
export function ColumnsMenu({ columns }: { columns: { id: string; label: string; visible: boolean; onToggle: (v: boolean) => void }[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex h-11 items-center gap-2 rounded-full kit-pill px-4 text-base font-bold max-lg:hidden">
        Columns<CaretDown size={16} weight="bold" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        {columns.map((c) => (
          <DropdownMenuCheckboxItem key={c.id} checked={c.visible} onCheckedChange={(v) => c.onToggle(!!v)} closeOnClick={false} className="min-h-11 text-base">{c.label}</DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** A sortable column header: the name and a chevron showing the direction. */
export function SortLabel({ label, sorted }: { label: string; sorted: false | 'asc' | 'desc' }) {
  return (
    <span data-tip={sorted ? 'Change the order' : `Sort by ${label}`} className="group/sort relative flex h-full items-center gap-2">
      {label}
      {/* Out of the flow: pointing at a column says it sorts without moving its name. */}
      {!sorted && <ChevronsUpDown className="absolute left-full top-1/2 -translate-y-1/2 opacity-0 group-hover/sort:opacity-60 [button:focus-visible_&]:opacity-60" size={14} strokeWidth={2} aria-hidden="true" />}
      {sorted === 'asc' && <ChevronUp className="shrink-0 opacity-60" size={16} strokeWidth={2} aria-hidden="true" />}
      {sorted === 'desc' && <ChevronDown className="shrink-0 opacity-60" size={16} strokeWidth={2} aria-hidden="true" />}
    </span>
  )
}

/** Under every table: rows per page, "1-10 of 42", and first / previous / next / last. */
export function DataPagination({ page, pageSize, total, onPage, onPageSize }: { page: number; pageSize: number; total: number; onPage: (p: number) => void; onPageSize: (n: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : page * pageSize + 1
  const to = Math.min(total, page * pageSize + pageSize)
  const btn = 'size-11 rounded-full disabled:pointer-events-none disabled:opacity-50'
  return (
    <div className={`mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 ${pages === 1 ? 'max-lg:hidden' : ''}`}>
      {/* A phone keeps to back and next, on one line. */}
      <div className="flex items-center gap-3 max-lg:hidden">
        <label className="text-sm max-sm:sr-only" id="rows-per-page">Rows per page</label>
        <Select value={String(pageSize)} onValueChange={(v) => onPageSize(Number(v))}>
          <SelectTrigger aria-labelledby="rows-per-page" className="h-11 w-fit whitespace-nowrap rounded-full px-4">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[5, 10, 25, 50].map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <p className="flex grow justify-end whitespace-nowrap text-sm max-lg:justify-start text-muted-foreground" aria-live="polite">
        <span><span className="text-foreground tabular-nums">{from}-{to}</span> of <span className="text-foreground tabular-nums">{total}</span></span>
      </p>
      <div className="ml-auto flex items-center gap-1">
        <Button size="icon" variant="outline" className={`${btn} max-lg:hidden`} onClick={() => onPage(0)} disabled={page === 0} aria-label="Go to first page"><ChevronFirst size={16} strokeWidth={2} aria-hidden="true" /></Button>
        <Button size="icon" variant="outline" className={btn} onClick={() => onPage(page - 1)} disabled={page === 0} aria-label="Go to previous page"><ChevronLeft size={16} strokeWidth={2} aria-hidden="true" /></Button>
        <Button size="icon" variant="outline" className={btn} onClick={() => onPage(page + 1)} disabled={page >= pages - 1} aria-label="Go to next page"><ChevronRight size={16} strokeWidth={2} aria-hidden="true" /></Button>
        <Button size="icon" variant="outline" className={`${btn} max-lg:hidden`} onClick={() => onPage(pages - 1)} disabled={page >= pages - 1} aria-label="Go to last page"><ChevronLast size={16} strokeWidth={2} aria-hidden="true" /></Button>
      </div>
    </div>
  )
}
