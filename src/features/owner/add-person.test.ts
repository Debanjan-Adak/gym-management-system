import { expect, it } from 'vitest'
import { loginMessage, staffFormErrors } from './add-person'

it('asks for a name, a real email and a 10-digit mobile', () => {
  expect(staffFormErrors({ full_name: ' ', email: 'a@b', phone: '12345' })).toEqual({ full_name: 'Enter a name', email: 'Enter a real email', phone: 'Enter a 10-digit mobile number' })
  expect(staffFormErrors({ full_name: 'Asha', email: 'asha@example.com', phone: '98765 43210' })).toEqual({})
})
it('writes the login with the gym name and says the password must be changed', () => {
  const t = loginMessage({ name: 'Asha Rao', gym: 'Iron House', url: 'https://app.test/login', email: 'asha@example.com', password: 'abcd-efgh-jkmn' })
  for (const part of ['Asha', 'Iron House', 'https://app.test/login', 'asha@example.com', 'abcd-efgh-jkmn', 'choose your own password']) expect(t).toContain(part)
})
