import { ChatText, ClockCountdown, CurrencyInr, HourglassMedium, Megaphone, Money, Ranking, Receipt, SignOut } from '@phosphor-icons/react'
import { PageHead } from '@/components/kit'
import { dangerBtn } from '@/components/shared/Field'
import { useAuth } from '@/features/auth/AuthProvider'
import { useWide } from '@/lib/useWide'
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

/** On a phone: every page the bottom bar has no room for, then the account. On a PC the rail and its More menu
 *  already list those pages, so this is only the account. */
export function ReceptionMorePage() {
  const { signOut, session } = useAuth()
  const wide = useWide()
  return (
    <>
      <PageHead title={wide ? 'Account' : 'More'} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
        {!wide && (
          <div className="grid grid-cols-1 gap-4">
            <MenuGroup title="Billing" links={[
              { to: '/reception/payments', label: 'Payments', Icon: CurrencyInr },
              { to: '/reception/bills', label: 'Bills', Icon: Receipt },
              { to: '/reception/dues', label: 'Dues', Icon: ClockCountdown },
              { to: '/reception/ending', label: 'Plans ending', Icon: HourglassMedium },
              { to: '/reception/pay', label: 'My pay slip', Icon: Money },
            ]} />
            <MenuGroup title="Messages" links={[
              { to: '/reception/messages', label: 'Send messages', Icon: ChatText },
              { to: '/reception/community', label: 'Community', Icon: Megaphone },
              { to: '/reception/leaderboard', label: 'Leaderboard', Icon: Ranking },
            ]} />
          </div>
        )}
        <TrainerPasswords />
        <div>
          <AccountSettings />
          <div className="mt-8">
            <p className="break-words text-base text-muted-foreground">{session?.user.email}</p>
            <button onClick={signOut} className={`${dangerBtn} mt-2 inline-flex items-center justify-center gap-2`}>
              <SignOut size={20} aria-hidden="true" />
              Log out
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
