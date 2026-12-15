import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/database.types'

type DeviceStatus = Database['public']['Enums']['device_status']
export type DeviceSettings = { enforce_membership_expiry: boolean; linked_people: number; linked_without_active_membership: number }

export function useSetDeviceStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { deviceId: string; status: DeviceStatus }) => {
      const { error } = await supabase.rpc('set_device_status', { p_device_id: input.deviceId, p_status: input.status })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner', 'devices'] }),
  })
}

export function useDeviceSettings() {
  return useQuery({
    queryKey: ['owner', 'device-settings'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_device_settings')
      if (error) throw error
      return data as DeviceSettings
    },
  })
}

export function useSetEnforcement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (enabled: boolean) => {
      const { error } = await supabase.rpc('set_membership_enforcement', { p_enabled: enabled })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner', 'device-settings'] }),
  })
}

export function useEnrollmentQueue() {
  return useQuery({
    queryKey: ['owner', 'enrollment-queue'],
    refetchInterval: 10_000, // the reader takes people off the queue
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_enrollment_queue')
      if (error) throw error
      return data
    },
  })
}

function useQueueMutation<T>(fn: (input: T) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner', 'enrollment-queue'] })
      queryClient.invalidateQueries({ queryKey: ['owner', 'device-mappings'] })
    },
  })
}

export function useEnqueueMember() {
  return useQueueMutation(async (userId: string) => {
    const { error } = await supabase.rpc('enqueue_member_for_fingerprint', { p_user_id: userId })
    if (error) throw error
  })
}

/** Put a waiting person at a place in the list: 1 is the top, a big number is the bottom. */
export function useMoveEnrollment() {
  return useQueueMutation(async ({ id, position }: { id: string; position: number }) => {
    const { error } = await supabase.rpc('move_enrollment_entry', { p_entry_id: id, p_position: position })
    if (error) throw error
  })
}

export function useCancelEnrollment() {
  return useQueueMutation(async (entryId: string) => {
    const { error } = await supabase.rpc('cancel_enrollment_entry', { p_entry_id: entryId })
    if (error) throw error
  })
}
