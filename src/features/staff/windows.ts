import { create } from 'zustand'

type Asked = { is: 'register'; kind?: 'MEMBER' | 'TRAINER' } | { is: 'bill'; memberId?: string } | null

/** Windows that open over whatever page is showing (registering someone, a new bill), so nobody is sent to another page and back. */
export const useWindows = create<{ asked: Asked }>(() => ({ asked: null }))

/** No kind: the window asks whether it is a member or a trainer. */
export const openRegister = (kind?: 'MEMBER' | 'TRAINER') => useWindows.setState({ asked: { is: 'register', kind } })
/** With a member, that member is already picked. */
export const openNewBill = (memberId?: string) => useWindows.setState({ asked: { is: 'bill', memberId } })
