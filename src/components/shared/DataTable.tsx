import { ChevronDown, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, ChevronUp, CircleX, Columns3, Filter, ListFilter } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { RowTag } from '@/components/shared/ListCard'
import { toneOf } from '@/components/shared/StatusTag'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

/** The one toolbar above every table: search on the left, then the status filter and the column picker as dropdowns, the
 *  page's one action on the right. Built from the shadcn data-table example (input, filter, view, add). */
export function DataToolbar({ search, onSearch, placeholder, status, columns, filters, action }: {
  search: string
  onSearch: (v: string) => void
  placeholder: string
  status?: { label?: string; value: string; onChange: (v: string) => void; options: { value: string; label: string; count?: number }[] }
  columns?: { id: string; label: string; visible: boolean; onToggle: (v: boolean) => void }[]
  filters?: ReactNode
  action?: ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  const current = status?.options.find((o) => o.value === status.value)
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3 max-md:w-full">
        <div className="relative max-md:w-full">
          <Input
            ref={input}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            type="text"
            className={cn('h-11 min-w-60 rounded-full ps-9 max-md:w-full', search && 'pe-9')}
          />
          <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center justify-center ps-3 text-muted-foreground/80">
            <ListFilter size={16} strokeWidth={2} aria-hidden="true" />
          </div>
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => { onSearch(''); input.current?.focus() }}
              className="absolute inset-y-0 end-0 flex h-full w-9 items-center justify-center rounded-e-full text-muted-foreground/80 hover:text-foreground"
            >
              <CircleX size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
        {status && (
          <DropdownMenu>
            <DropdownMenuTrigger className={cn(buttonVariants({ variant: 'outline' }), 'h-11 rounded-full px-4')}>
              <Filter className="-ms-1 me-2 opacity-60" size={16} strokeWidth={2} aria-hidden="true" />
              {status.label ?? 'Status'}
              {current && <span className="-me-2 ms-3"><RowTag tone={toneOf(current.label)}>{current.label}</RowTag></span>}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-52">
              <DropdownMenuRadioGroup value={status.value} onValueChange={(v) => status.onChange(String(v))}>
                {status.options.map((o) => (
                  <DropdownMenuRadioItem key={o.value} value={o.value}>
                    <span className="flex grow items-center justify-between gap-6">
                      <RowTag tone={toneOf(o.label)}>{o.label}</RowTag>
                      {o.count !== undefined && <span className="text-xs text-muted-foreground tabular-nums">{o.count}</span>}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {columns && columns.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger className={cn(buttonVariants({ variant: 'outline' }), 'h-11 rounded-full px-4 max-md:hidden')}>
              <Columns3 className="-ms-1 me-2 opacity-60" size={16} strokeWidth={2} aria-hidden="true" />
              View
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                {columns.map((c) => (
                  <DropdownMenuCheckboxItem key={c.id} checked={c.visible} onCheckedChange={(v) => c.onToggle(!!v)} closeOnClick={false}>{c.label}</DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {filters}
      </div>
      {action && <div className="flex items-center gap-3">{action}</div>}
    </div>
  )
}

/** A sortable column header: the name and a chevron showing the direction. */
export function SortLabel({ label, sorted }: { label: string; sorted: false | 'asc' | 'desc' }) {
  return (
    <span className="flex h-full items-center gap-2">
      {label}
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
    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex items-center gap-3">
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
      <p className="flex grow justify-end whitespace-nowrap text-sm text-muted-foreground" aria-live="polite">
        <span><span className="text-foreground tabular-nums">{from}-{to}</span> of <span className="text-foreground tabular-nums">{total}</span></span>
      </p>
      <div className="ml-auto flex items-center gap-1">
        <Button size="icon" variant="outline" className={btn} onClick={() => onPage(0)} disabled={page === 0} aria-label="Go to first page"><ChevronFirst size={16} strokeWidth={2} aria-hidden="true" /></Button>
        <Button size="icon" variant="outline" className={btn} onClick={() => onPage(page - 1)} disabled={page === 0} aria-label="Go to previous page"><ChevronLeft size={16} strokeWidth={2} aria-hidden="true" /></Button>
        <Button size="icon" variant="outline" className={btn} onClick={() => onPage(page + 1)} disabled={page >= pages - 1} aria-label="Go to next page"><ChevronRight size={16} strokeWidth={2} aria-hidden="true" /></Button>
        <Button size="icon" variant="outline" className={btn} onClick={() => onPage(pages - 1)} disabled={page >= pages - 1} aria-label="Go to last page"><ChevronLast size={16} strokeWidth={2} aria-hidden="true" /></Button>
      </div>
    </div>
  )
}
