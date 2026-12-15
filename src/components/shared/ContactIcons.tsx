import { Phone, WhatsappLogo } from '@phosphor-icons/react'
import { normalizeIndianPhone } from '@/lib/contact'
import { toast } from '@/lib/toast'

const round = 'grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-strong)] bg-secondary text-foreground transition-colors duration-200 lg:size-11'

/** The number as dialable digits: Indian numbers are tidied to +91…, any other number is kept as typed (digits and a leading +). */
function dialable(phone: string | null | undefined): string | null {
  const indian = normalizeIndianPhone(phone)
  if (indian) return indian
  const raw = (phone ?? '').trim().replace(/[^\d+]/g, '')
  const digits = raw.replace(/\D/g, '')
  return digits.length >= 7 && digits.length <= 15 ? (raw.startsWith('+') ? raw : `+${digits}`) : null
}

/** Call and WhatsApp as two round icon buttons, the same on every row that is a person. They open the phone's own apps.
 *  Without a usable number they still answer a tap, with a note saying so, so they never feel dead. */
export function ContactIcons({ phone, name }: { phone: string | null | undefined; name?: string | null }) {
  const num = dialable(phone)
  const who = name ? ` ${name}` : ''
  if (!num) {
    const missing = () => toast({ tone: 'info', title: 'No phone number saved', body: name ? `Add a number to ${name}'s details to call or message them.` : 'Add a number to their details first.' })
    return (
      <span className="flex items-center gap-2">
        <button type="button" onClick={missing} aria-label={`Call${who}: no number saved`} className={`${round} opacity-60`}><Phone size={20} aria-hidden="true" /></button>
        <button type="button" onClick={missing} aria-label={`WhatsApp${who}: no number saved`} className={`${round} opacity-60`}><WhatsappLogo size={20} aria-hidden="true" /></button>
      </span>
    )
  }
  return (
    <span className="flex items-center gap-2">
      <a href={`tel:${num}`} aria-label={`Call${who}`} title="Call" className={`${round} hover:bg-foreground hover:text-background`}>
        <Phone size={20} weight="bold" aria-hidden="true" />
      </a>
      <a href={`https://wa.me/${num.replace('+', '')}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp${who}`} title="WhatsApp" className={`${round} hover:bg-[var(--success)] hover:text-black`}>
        <WhatsappLogo size={20} weight="fill" aria-hidden="true" />
      </a>
    </span>
  )
}
