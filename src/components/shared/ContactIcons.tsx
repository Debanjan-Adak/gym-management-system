import { Phone, WhatsappLogo } from '@phosphor-icons/react'
import { telHref, waHref } from '@/lib/contact'

const round = 'grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-strong)] bg-secondary text-foreground transition-colors duration-200 lg:size-11'

/** Call and WhatsApp as two round icon buttons, the same on every row that is a person. They open the phone's own apps;
 *  without a saved number they show greyed out so the rows still line up. */
export function ContactIcons({ phone, name }: { phone: string | null | undefined; name?: string | null }) {
  const tel = telHref(phone)
  const who = name ? ` ${name}` : ''
  if (!tel) {
    return (
      <span className="flex items-center gap-2 opacity-60" title="No phone number saved">
        <span className={round} aria-hidden="true"><Phone size={20} /></span>
        <span className={round} aria-hidden="true"><WhatsappLogo size={20} /></span>
      </span>
    )
  }
  return (
    <span className="flex items-center gap-2">
      <a href={tel} aria-label={`Call${who}`} title="Call" className={`${round} hover:bg-foreground hover:text-background`}>
        <Phone size={20} weight="bold" aria-hidden="true" />
      </a>
      <a href={waHref(phone) ?? undefined} target="_blank" rel="noreferrer" aria-label={`WhatsApp${who}`} title="WhatsApp" className={`${round} hover:bg-[var(--success)] hover:text-black`}>
        <WhatsappLogo size={20} weight="fill" aria-hidden="true" />
      </a>
    </span>
  )
}
