import { RouterProvider } from 'react-router'
import { router } from '@/app/router'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { RealtimeBridge } from '@/lib/supabase/RealtimeBridge'

export default function App() {
  return (
    <AuthProvider>
      <RealtimeBridge />
      <RouterProvider router={router} />
    </AuthProvider>
  )
}
