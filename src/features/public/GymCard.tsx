type Gym = Partial<Record<'gym_name' | 'description' | 'address' | 'city' | 'state' | 'postal_code' | 'public_phone' | 'public_email', string | null>>
const line = (...parts: (string | null | undefined)[]) => parts.map((p) => p?.trim()).filter(Boolean)

/** The gym as visitors see it at the top of the website. The owner's Public profile page shows this same card while they type. */
export function GymCard({ gym, heading: H = 'h1', className = '' }: { gym?: Gym | null; heading?: 'h1' | 'p'; className?: string }) {
  const place = line(gym?.address, gym?.city, gym?.state, gym?.postal_code)
  const contact = line(gym?.public_phone, gym?.public_email)
  return (
    <section className={`rounded-[var(--radius-lg)] bg-tile-paper p-4 text-tile-paper-fg ${className}`}>
      <H className="break-words text-5xl font-black leading-[0.95]">{gym?.gym_name?.trim() || 'Welcome'}</H>
      {gym?.description?.trim() && <p className="mt-2 max-w-prose whitespace-pre-line break-words">{gym.description.trim()}</p>}
      {place.length > 0 && <p className="mt-8 text-base">{place.join(', ')}</p>}
      {contact.length > 0 && <p className={`${place.length ? '' : 'mt-8'} break-words text-base`}>{contact.join(' · ')}</p>}
    </section>
  )
}
