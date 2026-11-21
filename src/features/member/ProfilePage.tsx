import { SignOut } from '@phosphor-icons/react'
import { primaryBtn } from '@/components/shared/Field'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm'
import { ShareToggle } from '@/features/progress/ShareToggle'
import { useMyProfile } from './api'
import { MyDetailsForm } from './MyDetailsForm'

export default function ProfilePage() {
  const { data, isPending, isError } = useMyProfile()
  const { session, signOut } = useAuth()
  const email = data?.email ?? session?.user.email

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Profile</h1>
      {isPending ? (
        <SkeletonCard className="h-32 rounded-[var(--radius-lg)]" />
      ) : isError ? (
        <p role="alert">Couldn't load your profile</p>
      ) : (
        <dl className="rounded-[var(--radius-lg)] border bg-card p-5">
          <dt className="text-xs text-muted-foreground">Name</dt>
          <dd className="mb-3 font-semibold">{data?.full_name ?? 'Not set'}</dd>
          <dt className="text-xs text-muted-foreground">Email</dt>
          <dd className="mb-3 font-semibold">{email ?? 'Not set'}</dd>
          <dt className="text-xs text-muted-foreground">Phone</dt>
          <dd className="font-semibold">{data?.phone ?? 'Not set'}</dd>
        </dl>
      )}
      <MyDetailsForm />

      <ShareToggle />

      <div className="mt-8">
        <ChangePasswordForm />
      </div>

      <button onClick={signOut} className={`${primaryBtn} mt-8 inline-flex w-full items-center justify-center gap-2`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </>
  )
}
