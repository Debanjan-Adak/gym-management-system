import { CaretDown, Lock, SignOut } from '@phosphor-icons/react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm'
import { HealthProfile } from '@/features/health/HealthProfile'
import { ShareToggle } from '@/features/progress/ShareToggle'
import { useMyProfile } from './api'
import { MyDetailsForm } from './MyDetailsForm'

export default function ProfilePage() {
  const { data, isPending, isError } = useMyProfile()
  const { session, signOut } = useAuth()
  const email = data?.email ?? session?.user.email ?? null

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Profile</h1>
      {/* Phones: one column. PC: identity on the left, settings on the right. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        {isPending ? (
          <SkeletonCard className="h-56 rounded-[var(--radius-lg)]" />
        ) : isError ? (
          <p role="alert">Couldn’t load your profile</p>
        ) : (
          <MyDetailsForm name={data?.full_name ?? null} email={email} phone={data?.phone ?? null} />
        )}

        <div className="flex flex-col gap-4">
          <ShareToggle />

          {/* The password form is long and rarely used: closed until asked for. */}
          <details className="group rounded-[var(--radius-lg)] border bg-card">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-[var(--radius-lg)] px-5 font-semibold [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-3">
                <Lock size={20} className="text-muted-foreground" aria-hidden="true" />
                Password
              </span>
              <CaretDown size={18} className="text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <div className="px-5 pb-5">
              <ChangePasswordForm />
            </div>
          </details>

          {/* Quiet on purpose: the orange is for the one primary action on a screen, and leaving is not it. */}
          <button onClick={signOut} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[var(--danger)] lg:w-fit px-6 text-base font-semibold text-[var(--danger)] transition-colors duration-200 hover:bg-[var(--danger)]/10">
            <SignOut size={20} aria-hidden="true" />
            Log out
          </button>
        </div>
      </div>

      <h2 className="mb-3 mt-8 text-2xl font-black">Health profile</h2>
      {session && <HealthProfile memberId={session.user.id} self canEditTests={false} />}
    </>
  )
}
