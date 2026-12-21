import { CaretDown, Lock, SignOut } from '@phosphor-icons/react'
import { dangerBtn } from '@/components/shared/Field'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { AccountSettings } from '@/features/auth/AccountSettings'
import { HealthProfile } from '@/features/health/HealthProfile'
import { ShareToggle } from '@/features/progress/ShareToggle'
import { useMyProfile } from './api'
import { MyDetailsForm } from './MyDetailsForm'

export default function ProfilePage() {
  const { data, isPending, isError } = useMyProfile()
  const { session, signOut } = useAuth()
  const email = data?.email ?? session?.user.email ?? null

  if (isPending) return <SkeletonCard className="h-56 rounded-[var(--radius-lg)]" />
  if (isError) return <p role="alert">Couldn’t load your profile</p>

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
              <div className="px-4 pb-4"><AccountSettings /></div>
            </details>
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
