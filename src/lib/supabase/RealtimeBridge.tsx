import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from './client'
import { useLiveLogin } from './realtime'

const MONEY = ['owner', 'staff', 'member', 'billing']

/** Which query-key roots to refresh when a table changes. Broad on purpose: only queries on screen refetch. */
const TABLE_KEYS: Record<string, string[]> = {
  attendance_sessions: ['owner', 'staff', 'member', 'trainer', 'occupancy', 'expected-arrivals', 'trainers-present'],
  occupancy_state: ['occupancy', 'owner', 'member', 'gym-capacity', 'trainers-present'],
  payments: MONEY,
  payment_refunds: MONEY,
  subscriptions: MONEY,
  subscription_freezes: MONEY,
  invoices: MONEY,
  expenses: ['owner', 'staff'],
  equipment_costs: ['owner'],
  equipment: ['owner', 'public'],
  equipment_issues: ['owner', 'public'],
  complaints: ['owner', 'member'],
  complaint_comments: ['owner', 'member'],
  registration_requests: ['owner', 'staff'],
  notifications: ['member'],
  training_appointments: ['trainer', 'owner', 'member', 'staff'],
  trainer_clients: ['trainer', 'owner', 'member', 'staff'],
  workout_sessions: ['member', 'trainer'],
  gym_posts: ['community'],
  messages: ['chat'],
  body_measurements: ['progress'],
  membership_plans: ['owner', 'staff', 'public', 'billing'],
  gym_closures: ['closures', 'owner', 'trainer'],
  member_groups: ['staff'],
  member_group_members: ['staff'],
  fingerprint_enrollment_queue: ['owner'],
  devices: ['owner'],
  member_device_mappings: ['owner'],
  arrival_votes: ['expected-arrivals', 'member', 'owner'],
}

type Sub = { table: string; filter?: string }

/** A member only hears about their own rows (and the gym-wide tables their screens show). Staff, owner and trainers hear every table. */
function memberSubs(uid: string): Sub[] {
  const mine = (table: string, col = 'member_user_id'): Sub => ({ table, filter: `${col}=eq.${uid}` })
  return [
    mine('notifications', 'user_id'),
    mine('attendance_sessions'),
    mine('workout_sessions'),
    mine('payments'),
    mine('subscriptions'),
    mine('invoices'),
    mine('body_measurements'),
    mine('arrival_votes'),
    mine('training_appointments'),
    mine('trainer_clients'),
    mine('complaints', 'created_by'),
    { table: 'occupancy_state' },
    { table: 'messages' },
    { table: 'gym_posts' },
    { table: 'gym_closures' },
    { table: 'membership_plans' },
    { table: 'complaint_comments' },
  ]
}

/** One channel for the whole signed-in app. Changes are collected for 300 ms, then each affected key root refetches once. */
export function RealtimeBridge() {
  const queryClient = useQueryClient()
  const { session, roles } = useAuth()
  const userId = session?.user.id
  const rolesKey = roles.join(',')
  const live = useLiveLogin()

  useEffect(() => {
    if (!userId || !rolesKey || !live) return // roles still loading
    const memberOnly = rolesKey === 'MEMBER'
    const pending = new Set<string>()
    let timer: ReturnType<typeof setTimeout> | undefined
    const flush = () => {
      timer = undefined
      for (const root of pending) queryClient.invalidateQueries({ queryKey: [root] })
      pending.clear()
    }
    const subs: Sub[] = memberOnly ? memberSubs(userId) : Object.keys(TABLE_KEYS).map((table) => ({ table }))
    const onChange = (table: string) => {
      for (const root of TABLE_KEYS[table]) pending.add(root)
      timer ??= setTimeout(flush, 300)
    }

    let channel = supabase.channel('app-realtime')
    for (const { table, filter } of subs) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, () => onChange(table))
    }
    channel.subscribe((status) => {
      // After a dropped connection comes back, catch up on anything missed.
      if (status === 'SUBSCRIBED') queryClient.invalidateQueries()
    })

    return () => {
      if (timer) clearTimeout(timer)
      supabase.removeChannel(channel)
    }
  }, [queryClient, userId, rolesKey, live])

  return null
}
