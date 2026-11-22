import { ChatText, Phone, WhatsappLogo } from '@phosphor-icons/react'
import { smsHref, telHref, waHref } from '@/lib/contact'

// Call, WhatsApp and SMS open the phone's own apps. Nothing is sent by the app itself.

const btn = 'inline-flex h-12 items-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10'

export function ContactButtons({ phone, text, sms = true }: { phone: string | null | undefined; text?: string; sms?: boolean }) {
  const tel = telHref(phone)
  if (!tel) return <p className="text-sm text-muted-foreground">No phone number saved</p>
  return (
    <div className="flex flex-wrap gap-2">
      <a href={tel} className={btn}>
        <Phone size={18} weight="bold" aria-hidden="true" />
        Call
      </a>
      <a href={waHref(phone, text) ?? undefined} target="_blank" rel="noreferrer" className={btn}>
        <WhatsappLogo size={18} weight="bold" aria-hidden="true" />
        WhatsApp
      </a>
      {sms && (
        <a href={smsHref([phone], text) ?? undefined} className={btn}>
          <ChatText size={18} weight="bold" aria-hidden="true" />
          SMS
        </a>
      )}
    </div>
  )
}
