import { CaretDown, Lock, SignOut } from '@phosphor-icons/react'
import { dangerBtn } from '@/components/shared/Field'
import { btn } from '@/components/shared/styles'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { AccountSettings, PrivacyLink } from '@/features/auth/AccountSettings'
import { HealthProfile } from '@/features/health/HealthProfile'
import { ShareToggle } from '@/features/progress/ShareToggle'
import { useMyProfile } from './api'
import { MyDetailsForm } from './MyDetailsForm'

export default function ProfilePage() {
  const { data, isPending, isError, refetch } = useMyProfile()
  const { session, signOut } = useAuth()
  const email = data?.email ?? session?.user.email ?? null

  if (isPending) return (
    <div className="flex max-w-xl flex-col gap-4">
      <SkeletonCard className="h-20 rounded-[var(--radius-lg)]" label="Loading your profile" />
      <SkeletonCard className="h-32 rounded-[var(--radius-lg)]" i={1} />
      <SkeletonCard className="h-24 rounded-[var(--radius-lg)]" i={2} />
    </div>
  )
  if (isError) return (
    <div role="alert" className="flex max-w-xl flex-col items-start gap-4 rounded-[var(--radius-lg)] border bg-card p-4">
      <p className="text-base font-semibold">Couldn’t load your profile.</p>
      <button type="button" onClick={() => refetch()} className={btn('secondary', 'lg')}>Try again</button>
    </div>
  )

  return (
    <div className="max-w-xl">
      <MyDetailsForm
        name={data?.full_name ?? null}
        email={email}
        phone={data?.phone ?? null}
        health={session && <HealthProfile memberId={session.user.id} self canEditTests={false} />}
        account={
          <div className="flex flex-col gap-4">
            <ShareToggle />
            {/* The password form is long and rarely used: closed until asked for. */}
            <details className="group rounded-[var(--radius-lg)] border bg-card">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[var(--radius-lg)] px-4 font-semibold [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-4">
                  <Lock size={20} className="text-muted-foreground" aria-hidden="true" />
                  Appearance and password
                </span>
                <CaretDown size={18} className="text-muted-foreground transition-transform duration-[var(--dur-fast)] group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
              </summary>
              <div className="px-4 pb-4"><AccountSettings privacy={false} /></div>
            </details>
            {/* Out of the folded box, so members find it without hunting. */}
            <PrivacyLink />
            <button onClick={signOut} className={dangerBtn}>
              <SignOut size={20} aria-hidden="true" />
              Log out
            </button>
          </div>
        }
      />
    </div>
  )
}
