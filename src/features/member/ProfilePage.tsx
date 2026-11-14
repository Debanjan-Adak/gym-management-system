import { useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase/client'
import { useMyProfile } from './api'

export default function ProfilePage() {
  const { data, isPending, isError } = useMyProfile()
  const { session, signOut } = useAuth()
  const [resetSent, setResetSent] = useState(false)
  const email = data?.email ?? session?.user.email

  const sendReset = async () => {
    if (!email) return
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
    setResetSent(true)
  }

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Profile</h1>
      {isPending ? (
        <div className="h-32 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" />
      ) : isError ? (
        <p role="alert">Couldn't load your profile.</p>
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
      <p className="mt-3 text-sm text-muted-foreground">To change your details, ask at the front desk.</p>

      <h2 className="mb-2 mt-8 text-xl font-extrabold">Password</h2>
      {resetSent ? (
        <p role="status" className="text-sm">A password reset link is on its way to your email.</p>
      ) : (
        <button onClick={sendReset} className="rounded-full border px-5 text-sm">Email me a reset link</button>
      )}

      <button onClick={signOut} className={`${primaryBtn} mt-8 w-full`}>Log out</button>
    </>
  )
}
