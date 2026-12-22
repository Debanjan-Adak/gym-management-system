import { Phone, WhatsappLogo } from '@phosphor-icons/react'
import { normalizeIndianPhone } from '@/lib/contact'
import { toast } from '@/lib/toast'

const round = 'grid size-11 shrink-0 max-[359px]:size-10 place-items-center rounded-full bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.12)] transition-transform duration-[var(--dur-press)] active:scale-[0.97] motion-reduce:active:scale-100 lg:size-12'

/** The number as dialable digits: Indian numbers are tidied to +91…, any other number is kept as typed (digits and a leading +). */
export function dialable(phone: string | null | undefined): string | null {
  const indian = normalizeIndianPhone(phone)
  if (indian) return indian
  const raw = (phone ?? '').trim().replace(/[^\d+]/g, '')
  const digits = raw.replace(/\D/g, '')
  return digits.length >= 7 && digits.length <= 15 ? (raw.startsWith('+') ? raw : `+${digits}`) : null
}

/** Call and WhatsApp as two round icon buttons, the same on every row that is a person. They open the phone's own apps.
 *  Without a usable number they still answer a tap, with a note saying so, so they never feel dead. */
export function ContactIcons({ phone, name, text, only }: {
  phone: string | null | undefined; name?: string | null
  /** The message already written when WhatsApp opens. */
  text?: string
  /** Leaves out the call button where the row is short of room. */
  only?: 'whatsapp'
}) {
  const num = dialable(phone)
  const who = name ? ` ${name}` : ''
  if (!num) {
    const missing = () => toast({ tone: 'info', title: 'No phone number saved', body: name ? `Add a number to ${name}'s details to call or message them.` : 'Add a number to their details first.' })
    return (
      <span className="flex items-center gap-2">
        {!only && <button type="button" onClick={missing} aria-label={`Call${who}: no number saved`} className={`${round} text-[#075E54]`}><Phone size={24} weight="fill" aria-hidden="true" /></button>}
        <button type="button" onClick={missing} aria-label={`WhatsApp${who}: no number saved`} className={round}><WhatsappLogo size={28} weight="fill" color="#25D366" aria-hidden="true" /></button>
      </span>
    )
  }
  return (
    <span className="flex items-center gap-2">
      {!only && <a href={`tel:${num}`} aria-label={`Call${who}`} title="Call" className={`${round} text-[#075E54] hover:bg-[#e7e7e7]`}>
        <Phone size={24} weight="fill" aria-hidden="true" />
      </a>}
      <a href={`https://wa.me/${num.replace('+', '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp${who}`} title="WhatsApp" className={`${round} hover:bg-[#e7e7e7]`}>
        <WhatsappLogo size={28} weight="fill" color="#25D366" aria-hidden="true" />
      </a>
    </span>
  )
}
