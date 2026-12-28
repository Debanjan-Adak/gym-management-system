import { normalizeIndianPhone } from '@/lib/contact'

export type StaffForm = { full_name: string; email: string; phone: string }

export function staffFormErrors(f: StaffForm): Partial<StaffForm> {
  const out: Partial<StaffForm> = {}
  if (!f.full_name.trim()) out.full_name = 'Enter a name'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) out.email = 'Enter a real email'
  if (!normalizeIndianPhone(f.phone)) out.phone = 'Enter a 10-digit mobile number'
  return out
}

export const loginMessage = (v: { name: string; gym: string; url: string; email: string; password: string }) => [
  `Hi ${v.name.trim().split(/\s+/)[0]}, here is your login for ${v.gym}.`,
  `${v.url}\nEmail: ${v.email}\nTemporary password: ${v.password}`,
  'You must choose your own password when you first sign in.',
].join('\n\n')
