import { ChatText, Fingerprint, Megaphone, Money, Ranking } from '@phosphor-icons/react'
import { PageHead } from '@/components/kit'
import { useWide } from '@/lib/useWide'
import { AccountPanel } from '@/features/auth/AccountPanel'
import { usePendingPosts } from '@/features/community/community-api'
import MemberDetailPage from '../owner/MemberDetailPage'
import { MenuGroup } from './MenuGroup'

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
  const wide = useWide()
  const posts = usePendingPosts(true).data?.length
  return (
    <>
      <PageHead title={wide ? 'Account' : 'More'} />
      {!wide && (
        <div className="mb-6 grid grid-cols-1 gap-4">
          <MenuGroup title="Messages" links={[
            { to: '/reception/messages', label: 'Send messages', Icon: ChatText },
            { to: '/reception/community', label: 'Community', Icon: Megaphone, count: posts },
            { to: '/reception/leaderboard', label: 'Leaderboard', Icon: Ranking },
          ]} />
          <MenuGroup title="Gym" links={[
            { to: '/reception/fingerprints', label: 'Fingerprint readers', Icon: Fingerprint },
            { to: '/reception/pay', label: 'My pay slip', Icon: Money },
          ]} />
        </div>
      )}
      <AccountPanel />
    </>
  )
}
