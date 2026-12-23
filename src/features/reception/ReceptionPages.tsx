import { ChatText, ClockCountdown, CurrencyInr, Megaphone, Ranking, Receipt, SignOut } from '@phosphor-icons/react'
import { PageHead } from '@/components/kit'
import { dangerBtn } from '@/components/shared/Field'
import { useAuth } from '@/features/auth/AuthProvider'
import { AccountSettings } from '@/features/auth/AccountSettings'
import MemberDetailPage from '../owner/MemberDetailPage'
import { MenuGroup } from './MenuGroup'
import { TrainerPasswords } from './TrainerPasswords'

export { DeskPage } from './DeskPage'
export { ReceptionMembersPage } from './MembersPage'
export { ReceptionPaymentsPage } from './ReceptionPayments'

/** One member for the front desk: sell or renew, freeze, cancel, payments and refunds. */
/** The front desk sees the same member page as the owner (profile, health, money, visits), minus the owner-only actions. */
export function ReceptionMemberPage() {
  return <MemberDetailPage desk />
}

export function ReceptionMorePage() {
  const { signOut, session } = useAuth()
  return (
    <>
      <PageHead title="More" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MenuGroup title="Billing" links={[
          { to: '/reception/payments', label: 'Payments', Icon: CurrencyInr },
          { to: '/reception/bills', label: 'Bills', Icon: Receipt },
          { to: '/reception/dues', label: 'Dues', Icon: ClockCountdown },
          { to: '/reception/pay', label: 'My pay slip', Icon: Receipt },
        ]} />
        <MenuGroup title="Messages" links={[
          { to: '/reception/messages', label: 'Send messages', Icon: ChatText },
          { to: '/reception/community', label: 'Community', Icon: Megaphone },
          { to: '/reception/leaderboard', label: 'Leaderboard', Icon: Ranking },
        ]} />
        <TrainerPasswords className="lg:col-span-3" />
      </div>
      <div className="mt-6">
        <AccountSettings across />
        <div className="mt-8 lg:mt-6 lg:flex lg:flex-row-reverse lg:items-center lg:justify-end lg:gap-4">
        <p className="break-words text-base text-muted-foreground">{session?.user.email}</p>
        <button onClick={signOut} className={`${dangerBtn} mt-2 inline-flex items-center justify-center gap-2 lg:mt-0`}>
          <SignOut size={20} aria-hidden="true" />
          Log out
        </button>
        </div>
      </div>
    </>
  )
}
