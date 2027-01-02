import { PageHead } from '@/components/kit/PageHead'
import { LogOutButton } from '@/features/auth/LogOutButton'
import { btn } from '@/components/shared/styles'
import { useAuth } from '@/features/auth/AuthProvider'
import { AccountSettings } from '@/features/auth/AccountSettings'
import { HealthProfile } from '@/features/health/HealthProfile'
import { ShareToggle } from '@/features/progress/ShareToggle'
import { useWide } from '@/lib/useWide'
import { useMyProfile } from './api'
import { MyDetailsForm, ProfileSkeleton } from './MyDetailsForm'

export default function ProfilePage() {
  const { data, isPending, isLoadingError: isError, refetch } = useMyProfile()
  const { session } = useAuth()
  const wide = useWide()
  const email = data?.email ?? session?.user.email ?? null

  if (isPending) return <ProfileSkeleton />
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
      foot={<LogOutButton quiet={wide} />}
      account={
        <div className="flex flex-col gap-4">
          <ShareToggle />
          <AccountSettings privacy={false} />
        </div>
      }
    />
  )
}
