// The one place buttons, tags and segmented controls get their look. Everything else imports from here.
// Colours come from tokens (src/styles/tokens.css); sizes keep the 44px touch target.
// Docs: docs/md/UI.md, "Buttons, tags, tabs".

// ui-btn: the hover swell on a PC (styles/hover.css).
const base =
  'ui-btn inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-base font-[600] disabled:pointer-events-none disabled:opacity-50 aria-busy:pointer-events-none aria-busy:opacity-70 [&_svg]:size-5 [&_svg]:shrink-0'

const size = {
  /** Inline button: 44px. */
  md: 'h-11 px-6',
  /** Inside a row or beside a field: 44px, tighter. */
  sm: 'h-11 px-4',
  /** Form actions on a sheet: 48px. */
  lg: 'h-12 px-6',
  /** The one main action on a phone: 56px full width; keeps its own width on PC. */
  cta: 'h-14 px-6 max-lg:w-full lg:h-12',
  /** Icon only, round. */
  icon: 'size-11',
} as const

const look = {
  /** The one main action. The only place --accent fills a shape. */
  primary: 'bg-accent text-accent-foreground hover:brightness-110',
  /** Next to a primary: an orange ring on a faint orange wash, so every button is recognisably the same colour. */
  secondary: 'bg-secondary text-foreground hover:bg-[color-mix(in_oklab,var(--text)_12%,var(--surface-2))]',
  /** Text only. */
  quiet: 'bg-transparent text-muted-foreground hover:bg-foreground/10 hover:text-foreground',
  /** Leaving or deleting: a true red outline on a soft red fill, never the accent. */
  danger: 'border border-[var(--danger)] bg-[color-mix(in_oklab,var(--danger)_14%,transparent)] text-[var(--danger)] hover:bg-[color-mix(in_oklab,var(--danger)_24%,transparent)]',
  /** Danger, solid: the confirming step. */
  dangerSolid: 'bg-[var(--danger)] text-background hover:brightness-110',
} as const

export type BtnLook = keyof typeof look
export type BtnSize = keyof typeof size

/** btn('primary') is a 44px primary pill; btn('secondary', 'lg') a 48px outline pill. */
export function btn(variant: BtnLook = 'primary', s: BtnSize = 'md', extra = ''): string {
  return `${base} ${size[s]} ${look[variant]}${extra ? ` ${extra}` : ''}`
}

/** A field trigger (DateInput, MonthInput) dressed as one of the title row's round buttons, its text hidden. */
export const HEAD_ROUND = 'kit-round kit-press kit-tone-ink kit-card size-12 shrink-0 !justify-center !gap-0 rounded-full [&>span]:hidden'

// ---- Tags: solid status pills, white text. Pill, 32px, 16px bold, sentence case. Never the accent. ----
const tag = 'inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 text-base font-bold leading-5'
export type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info'
export const statusFill: Record<Tone, string> = {
  good: 'bg-[var(--status-good)]',
  warn: 'bg-[var(--status-warn)]',
  bad: 'bg-[var(--status-bad)]',
  info: 'bg-[var(--status-info)]',
  neutral: 'bg-[var(--status-neutral)]',
}
/** Status tag: solid fill, white text. */
export const tagCls = (t: Tone = 'neutral') => `${tag} ${statusFill[t]} text-[var(--status-fg)]`
/** Outline tag: 1px border, no fill. */
export const tagOutline = `${tag} border border-[var(--border-strong)] text-foreground`
/** Count badge: solid, ink on coral (or white on danger). */
export const countBadge = 'inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[var(--tile-coral)] px-2 text-xs font-bold leading-4 text-[var(--occ-fg)] tabular-nums'

// ---- Segmented control and tabs ----
/** Pill track. Selected = solid accent (the bright orange of the Add member button), the rest transparent and muted. */
export const segTrack = 'flex max-w-full flex-wrap rounded-full bg-secondary p-1'
export const segItem = (on: boolean) =>
  `flex h-11 min-w-0 flex-auto items-center justify-center gap-2 rounded-full px-4 text-base transition-colors duration-[var(--dur-press)] ${on ? 'font-bold text-accent-foreground' : 'font-medium text-muted-foreground hover:text-foreground'}`
export const segPill = 'rounded-full bg-accent'
/** Text tabs: 2px underline. Selected = bold text with the accent underline. */
export const underlineTab = (on: boolean) =>
  `flex h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-base transition-colors active:transform-none ${on ? 'border-accent font-bold text-foreground' : 'border-transparent font-medium text-muted-foreground hover:border-[var(--border-strong)] hover:text-foreground'}`

/** The phone list's one add button, floating above the bottom bar (with `data-floating`). */
export const floatingBtn = btn('primary', 'lg', 'fixed bottom-[calc(max(env(safe-area-inset-bottom),min(1rem,16px))+min(5.5rem,88px))] right-[min(1rem,16px)] z-30 !h-[min(3rem,56px)] !px-[min(1.5rem,24px)] !text-[length:min(1rem,22px)] shadow-lg shadow-black/40')
