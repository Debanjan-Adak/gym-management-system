// The ready-made WhatsApp messages. Fixed in code: staff pick one and send, there is nothing to write or edit.
// Each one knows who it is for, and builds the finished text for a person, so no {placeholders} are ever on screen.

export type Audience = 'ending' | 'expired' | 'inactive' | 'active' | 'owing' | 'birthday'
/** `name` is empty when the message is not for one person (sent to a group, or picked inside WhatsApp). */
type Words = { name: string; end: string; gym: string; /** What they owe, already in rupees. */ due?: string }
const hi = (name: string) => (name ? `Hi ${name}` : 'Hi')
export type Template = { id: string; label: string; audience: Audience; text: (w: Words) => string }

/** "plan ends on 7 Dec", or a wording that still reads well when the date is not known. */
const on = (end: string) => (end ? ` on ${end}` : ' soon')

const wish = (id: string, label: string, line: string): Template => ({
  id, label: `${label} wish`, audience: 'active',
  text: ({ name, gym }) => `${line.replace(', NAME', name ? `, ${name}` : '')} – ${gym}`,
})

export const REMINDERS: Template[] = [
  { id: 'ending', label: 'Plan ending soon', audience: 'ending', text: ({ name, end, gym }) => `${hi(name)}, your membership at ${gym} ends${on(end)}. Renew at the front desk to keep training.` },
  { id: 'expired', label: 'Plan expired', audience: 'expired', text: ({ name, end, gym }) => `${hi(name)}, your membership at ${gym} ended${end ? ` on ${end}` : ''}. Come by the front desk to renew.` },
  { id: 'due', label: 'Payment due', audience: 'owing', text: ({ name, due, gym }) => `${hi(name)}, ${due ? `${due} is` : 'a payment is'} left to pay at ${gym}. You can pay at the front desk.` },
  { id: 'birthday', label: 'Birthday', audience: 'birthday', text: ({ name, gym }) => `Happy birthday${name ? `, ${name}` : ''}. Have a great year ahead. From all of us at ${gym}.` },
  { id: 'miss-you', label: 'We miss you', audience: 'inactive', text: ({ name, gym }) => `${hi(name)}, we have not seen you in a while at ${gym}. Come back and train with us.` },
]

export const WISHES: Template[] = [
  wish('new-year', 'New Year', 'Happy New Year, NAME! Wishing you a strong, healthy year ahead. See you at the gym.'),
  wish('makar-sankranti', 'Makar Sankranti / Pongal / Lohri', 'Happy Makar Sankranti, Pongal and Lohri, NAME! Wishing you a harvest of good health and happiness.'),
  wish('republic-day', 'Republic Day', 'Happy Republic Day, NAME! Strong citizens, strong nation.'),
  wish('holi', 'Holi', 'Happy Holi, NAME! May your year be as bright as the colours today. Enjoy, and see you back at the gym.'),
  wish('eid', 'Eid', 'Eid Mubarak, NAME! Wishing you and your family peace, joy and good health.'),
  wish('independence-day', 'Independence Day', 'Happy Independence Day, NAME! Here is to freedom, fitness and a healthy India.'),
  wish('raksha-bandhan', 'Raksha Bandhan', 'Happy Raksha Bandhan, NAME! Wishing you and your loved ones a happy, healthy day.'),
  wish('ganesh-chaturthi', 'Ganesh Chaturthi', 'Happy Ganesh Chaturthi, NAME! May Bappa remove every obstacle on your way.'),
  wish('onam', 'Onam', 'Happy Onam, NAME! Wishing you a season of joy, good food and good health.'),
  wish('navratri', 'Navratri / Durga Puja / Dussehra', 'Happy Navratri, Durga Puja and Dussehra, NAME! Wishing you strength and good health this festive season.'),
  wish('diwali', 'Diwali', 'Happy Diwali, NAME! Wishing you light, health and happiness. Enjoy the sweets, we will see you after the festival.'),
  wish('gurpurab', 'Guru Nanak Jayanti', 'Happy Gurpurab, NAME! Wishing you peace, health and happiness.'),
  wish('christmas', 'Christmas', 'Merry Christmas, NAME! Wishing you a joyful, healthy holiday season.'),
]
