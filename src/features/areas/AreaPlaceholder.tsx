import { primaryBtn } from '@/components/shared/Field'
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm'
import { useAuth } from '@/features/auth/AuthProvider'

// Temporary: replaced by the real role dashboards. Account basics work for every role already.
export function AreaPlaceholder({ name }: { name: string }) {
  const { signOut, session } = useAuth()
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 py-8">
      <div>
        <h1 className="text-3xl font-black">{name} area</h1>
        <p className="mt-1 text-sm text-muted-foreground">Signed in as {session?.user.email}. The rest of this area is not built yet.</p>
      </div>
      <ChangePasswordForm />
      <button onClick={signOut} className={`${primaryBtn} w-full`}>Log out</button>
    </main>
  )
}
