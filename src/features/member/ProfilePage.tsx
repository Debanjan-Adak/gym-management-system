import { SignOut } from '@phosphor-icons/react'
import { Block } from '@/components/kit/Block'
import { PageHead } from '@/components/kit/PageHead'
import { dangerBtn } from '@/components/shared/Field'
import { btn } from '@/components/shared/styles'
import { useAuth } from '@/features/auth/AuthProvider'
import { AccountSettings } from '@/features/auth/AccountSettings'
import { FeedbackButton } from '@/features/feedback/FeedbackButton'
import { HealthProfile } from '@/features/health/HealthProfile'
import { ShareToggle } from '@/features/progress/ShareToggle'
import { useMyProfile } from './api'
import { MyDetailsForm } from './MyDetailsForm'

export default function ProfilePage() {
  const { data, isPending, isLoadingError: isError, refetch } = useMyProfile()
  const { session, signOut } = useAuth()
  const email = data?.email ?? session?.user.email ?? null

  if (isPending) return (
    <>
      <PageHead title="Profile" />
      <div className="flex max-w-xl flex-col gap-2">
        <Block tone="orange" size="hero" label="Profile" loading />
        <Block tone="yellow" size="wide" label="Membership" loading />
      </div>
    </>
  )
  if (isError) return (
    <>
      <PageHead title="Profile" />
      <div role="alert" className="flex max-w-xl flex-col items-start gap-4 rounded-[var(--radius-lg)] border bg-card p-4">
        <p className="text-base font-semibold">Couldn’t load your profile.</p>
        <button type="button" onClick={() => refetch()} className={btn('secondary', 'lg')}>Try again</button>
      </div>
    </>
  )

  return (
    // Below 360px "Profile" and three 48px buttons do not fit on one line: 44px buttons, closer. On scroll they
    // keep that size: at 0.8 they would sit too close for a 44px tap area each.
    <div className="max-[359.98px]:[&_.title-row]:gap-2 max-[359.98px]:[&_.title-row>div]:gap-1 max-[359.98px]:[&_.title-row>div>button]:size-11 max-[359.98px]:[&_.title-row>div>button]:!min-h-11 max-[359.98px]:[&_.title-row>div]:!scale-100">
      <MyDetailsForm
        name={data?.full_name ?? null}
        email={email}
        phone={data?.phone ?? null}
        health={session && <HealthProfile memberId={session.user.id} self canEditTests={false} />}
        account={
          <div className="flex flex-col gap-4">
            <ShareToggle />
            <AccountSettings privacy={false} />
          </div>
        }
      />
      {/* The PC rail has no More, where feedback lives on a phone. */}
      <div className="mt-4 hidden lg:block"><FeedbackButton /></div>
      <button onClick={signOut} className={`mt-4 w-full lg:w-auto ${dangerBtn}`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </div>
  )
}
