import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from './client'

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

/** One channel for the whole signed-in app. Changes are collected for 300 ms, then each affected key root refetches once. */
export function RealtimeBridge() {
  const queryClient = useQueryClient()
  const { session } = useAuth()
  const userId = session?.user.id

  useEffect(() => {
    if (!userId) return
    const pending = new Set<string>()
    let timer: ReturnType<typeof setTimeout> | undefined
    const flush = () => {
      timer = undefined
      for (const root of pending) queryClient.invalidateQueries({ queryKey: [root] })
      pending.clear()
    }
    const onChange = (table: string) => {
      for (const root of TABLE_KEYS[table]) pending.add(root)
      timer ??= setTimeout(flush, 300)
    }

    let channel = supabase.channel('app-realtime')
    for (const table of Object.keys(TABLE_KEYS)) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => onChange(table))
    }
    channel.subscribe((status) => {
      // After a dropped connection comes back, catch up on anything missed.
      if (status === 'SUBSCRIBED') queryClient.invalidateQueries()
    })

    return () => {
      if (timer) clearTimeout(timer)
      supabase.removeChannel(channel)
    }
  }, [queryClient, userId])

  return null
}
