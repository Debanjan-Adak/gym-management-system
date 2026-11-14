import type { Database } from '@/lib/supabase/database.types'

export type AppRole = Database['public']['Enums']['app_role']

// Landing precedence when a user holds several active roles (PRD Q3, provisional).
export const ROLE_PRECEDENCE: AppRole[] = ['OWNER', 'RECEPTIONIST', 'TRAINER', 'MEMBER']

export const ROLE_HOME: Record<AppRole, string> = {
  OWNER: '/owner/dashboard',
  RECEPTIONIST: '/reception/dashboard',
  TRAINER: '/trainer/dashboard',
  MEMBER: '/member/dashboard',
}

export function pickHome(roles: AppRole[]): string | null {
  const top = ROLE_PRECEDENCE.find((r) => roles.includes(r))
  return top ? ROLE_HOME[top] : null
}
