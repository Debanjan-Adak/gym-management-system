import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/database.types'
import { useUserId } from '../api'

export type Category = Database['public']['Enums']['complaint_category']
export type Status = Database['public']['Enums']['complaint_status']

export const CATEGORY_LABEL: Record<Category, string> = {
  EQUIPMENT: 'Equipment',
  FACILITY: 'Facility',
  TRAINER: 'Trainer',
  STAFF: 'Staff',
  MANAGEMENT: 'Management',
  OTHER: 'Other',
}

export const STATUS_LABEL: Record<Status, string> = {
  SUBMITTED: 'Received',
  UNDER_REVIEW: 'Under review',
  IN_PROGRESS: 'In progress',
  RESOLVED: 'Resolved',
  REJECTED: 'Not accepted',
}

// Own complaints only; community complaints from others belong to the Community screen.
export function useMyComplaints() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'complaints'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('complaints')
        .select('id, category, title, status, visibility, created_at')
        .eq('created_by', userId)
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data
    },
  })
}

export function useComplaint(id: string) {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'complaint', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('complaints')
        .select('id, category, title, description, status, visibility, created_by, created_at, resolved_at')
        .eq('id', id)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useComplaintComments(id: string) {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'complaint', id, 'comments'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('complaint_comments')
        .select('id, comment, created_by, created_at')
        .eq('complaint_id', id)
        .order('created_at')
      if (error) throw error
      return data
    },
  })
}

export function useCreateComplaint() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { category: Category; title: string; description: string; shareWithMembers: boolean }) => {
      // RLS only allows status SUBMITTED, no assignee, and PRIVATE or COMMUNITY_PENDING visibility.
      const { data, error } = await supabase
        .from('complaints')
        .insert({
          created_by: userId,
          category: input.category,
          title: input.title,
          description: input.description,
          status: 'SUBMITTED',
          visibility: input.shareWithMembers ? 'COMMUNITY_PENDING' : 'PRIVATE',
        })
        .select('id')
        .single()
      if (error) throw error
      return data.id
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['member', userId, 'complaints'] }),
  })
}

export const commentKey = (complaintId: string) => ['complaint-send', complaintId]

export function useAddComment(complaintId: string) {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const key = ['member', userId, 'complaint', complaintId, 'comments']
  type Row = { id: string; comment: string; created_by: string; created_at: string }
  return useMutation({
    mutationKey: commentKey(complaintId),
    scope: { id: `complaint-send-${complaintId}` },
    gcTime: Infinity,
    meta: { ownToast: true },
    mutationFn: async (comment: string) => {
      const { data, error } = await supabase.from('complaint_comments').insert({ complaint_id: complaintId, created_by: userId, comment })
        .select('id, comment, created_by, created_at').single()
      if (error) throw error
      return data
    },
    onSuccess: (row) => { queryClient.setQueryData<Row[]>(key, (old) => (old && !old.some((m) => m.id === row.id) ? [...old, row] : old)) },
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: key }) },
  })
}
