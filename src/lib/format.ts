// Formatters are hoisted: Intl objects are expensive to create per render.
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const dateFmt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })

export const formatINR = (amount: number) => inr.format(amount)
export const formatDate = (iso: string) => dateFmt.format(new Date(iso))
export const formatDays = (days: number) => (days === 1 ? '1 day' : `${days} days`)
