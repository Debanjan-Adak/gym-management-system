import { Block } from '@/components/kit/Block'
import { PageHead } from '@/components/kit/PageHead'
import { LogOutButton } from '@/features/auth/LogOutButton'
import { btn } from '@/components/shared/styles'
import { useAuth } from '@/features/auth/AuthProvider'
import { AccountSettings } from '@/features/auth/AccountSettings'
import { HealthProfile } from '@/features/health/HealthProfile'
import { ShareToggle } from '@/features/progress/ShareToggle'
import { useMyProfile } from './api'
import { MyDetailsForm } from './MyDetailsForm'

export default function ProfilePage() {
  const { data, isPending, isLoadingError: isError, refetch } = useMyProfile()
  const { session } = useAuth()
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
    <MyDetailsForm
      name={data?.full_name ?? null}
      email={email}
      phone={data?.phone ?? null}
      health={session && <HealthProfile memberId={session.user.id} self canEditTests={false} />}
      foot={<LogOutButton />}
      account={
        <div className="flex flex-col gap-4">
          <ShareToggle />
          <AccountSettings privacy={false} />
        </div>
      }
    />
  )
}
