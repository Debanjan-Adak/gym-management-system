import { CaretDown, Lock, SignOut } from '@phosphor-icons/react'
import { dangerBtn } from '@/components/shared/Field'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { FactRow, ProfileGroup } from '@/components/shared/ProfileHero'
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

  return (
    <div className="max-w-xl lg:grid lg:max-w-6xl lg:grid-cols-2 lg:items-start lg:gap-x-8">
     <div>
      {isPending ? (
        <SkeletonCard className="h-56 rounded-[var(--radius-lg)]" />
      ) : isError ? (
        <p role="alert">Couldn’t load your profile</p>
      ) : (
        <MyDetailsForm name={data?.full_name ?? null} email={email} phone={data?.phone ?? null} />
      )}

      <ProfileGroup title="Plan and payments">
        <FactRow label="Membership and payments" to="/member/membership">{''}</FactRow>
      </ProfileGroup>

      <ProfileGroup title="Attendance">
        <FactRow label="Your visits" to="/member/attendance">{''}</FactRow>
      </ProfileGroup>

     </div>
     <div>
      <section aria-label="Goals" className="mt-6 lg:mt-0">
        <h2 className="mb-2 text-lg font-extrabold">Health and goals</h2>
        {session && <HealthProfile memberId={session.user.id} self canEditTests={false} />}
      </section>

      <section aria-label="Sharing" className="mt-6">
        <h2 className="mb-2 text-lg font-extrabold">Sharing</h2>
        <ShareToggle />
      </section>

      {/* The password form is long and rarely used: closed until asked for. */}
      <section aria-label="Account" className="mt-6">
        <h2 className="mb-2 text-lg font-extrabold">Account</h2>
        <details className="group rounded-[var(--radius-lg)] border bg-card">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[var(--radius-lg)] px-4 font-semibold [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-4">
              <Lock size={20} className="text-muted-foreground" aria-hidden="true" />
              Password
            </span>
            <CaretDown size={18} className="text-muted-foreground transition-transform duration-[var(--dur-fast)] group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
          </summary>
          <div className="px-4 pb-4">
            <AccountSettings />
          </div>
        </details>

        {/* Quiet on purpose: the orange is for the one primary action on a screen, and leaving is not it. */}
        <button onClick={signOut} className={`${dangerBtn} mt-4`}>
          <SignOut size={20} aria-hidden="true" />
          Log out
        </button>
      </section>
     </div>
    </div>
  )
}
