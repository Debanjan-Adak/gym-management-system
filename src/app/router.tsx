import { createBrowserRouter, Navigate, Outlet } from 'react-router'
import { OfflineBanner } from '@/components/shared/OfflineBanner'
import { RedirectIfSignedIn, RequireRole } from '@/features/auth/guards'

const Root = () => (
  <>
    <OfflineBanner />
    <Outlet />
  </>
)

// Each role area is lazy-loaded so a member never downloads owner code.
export const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: '/', lazy: async () => ({ Component: (await import('@/dev/Preview')).default }) },
      {
        element: <RedirectIfSignedIn />,
        children: [{ path: '/login', lazy: async () => ({ Component: (await import('@/features/auth/LoginPage')).default }) }],
      },
      { path: '/forgot-password', lazy: async () => ({ Component: (await import('@/features/auth/ForgotPasswordPage')).default }) },
      { path: '/reset-password', lazy: async () => ({ Component: (await import('@/features/auth/ResetPasswordPage')).default }) },
      { path: '/no-access', lazy: async () => ({ Component: (await import('@/features/auth/NoAccessPage')).default }) },
      {
        element: <RequireRole role="MEMBER" />,
        children: [{ path: '/member/*', lazy: async () => ({ Component: (await import('@/features/areas/member')).default }) }],
      },
      {
        element: <RequireRole role="TRAINER" />,
        children: [{ path: '/trainer/*', lazy: async () => ({ Component: (await import('@/features/areas/trainer')).default }) }],
      },
      {
        element: <RequireRole role="RECEPTIONIST" />,
        children: [{ path: '/reception/*', lazy: async () => ({ Component: (await import('@/features/areas/reception')).default }) }],
      },
      {
        element: <RequireRole role="OWNER" />,
        children: [{ path: '/owner/*', lazy: async () => ({ Component: (await import('@/features/areas/owner')).default }) }],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
