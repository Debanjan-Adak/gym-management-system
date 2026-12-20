import { ChatText, Phone, WhatsappLogo } from '@phosphor-icons/react'
import { smsHref, telHref, waHref } from '@/lib/contact'

// Call, WhatsApp and SMS open the phone's own apps. Nothing is sent by the app itself.

const btn = 'inline-flex h-12 min-w-0 items-center justify-center gap-2 rounded-full bg-white px-2 text-sm font-bold text-black transition-[background-color,transform] duration-[var(--dur-fast)] hover:bg-[var(--success)] active:scale-[0.97] motion-reduce:active:scale-100 sm:gap-2 sm:px-4'

export function ContactButtons({ phone, text, sms = true }: { phone: string | null | undefined; text?: string; sms?: boolean }) {
  const tel = telHref(phone)
  if (!tel) return <p className="text-sm text-muted-foreground">No phone number saved</p>
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-2 sm:flex sm:flex-wrap">
      <a href={tel} className={btn}>
        <Phone size={18} weight="bold" aria-hidden="true" className="shrink-0" />
        Call
      </a>
      <a href={waHref(phone, text) ?? undefined} target="_blank" rel="noreferrer" className={btn}>
        <WhatsappLogo size={20} weight="fill" aria-hidden="true" className="shrink-0 text-[#25D366]" />
        WhatsApp
      </a>
      {sms && (
        <a href={smsHref([phone], text) ?? undefined} className={btn}>
          <ChatText size={18} weight="bold" aria-hidden="true" className="shrink-0" />
          SMS
        </a>
      )}
    </div>
  )
}
