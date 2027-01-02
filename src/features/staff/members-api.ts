import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { resizeImage } from '@/lib/image'
import { isMediaKey, mediaUrl, uploadImage } from '@/lib/media'
import { supabase } from '@/lib/supabase/client'
import { fetchAll } from '@/lib/supabase/fetchAll'
import type { Database } from '@/lib/supabase/database.types'

// Member admin shared by owner, front desk and trainer screens. Every database function checks the caller's role;
// nothing here is a security boundary.

export type DirectoryRow = Database['public']['Functions']['staff_member_directory']['Returns'][number]
export type MemberClass = 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'BLOCKED' | 'DELETED'

export const CLASS_LABEL: Record<string, string> = {
  ACTIVE: 'Active', INACTIVE: 'Inactive', EXPIRED: 'Expired', BLOCKED: 'Blocked', DELETED: 'Deleted',
}

/** The tag for a row: a frozen plan still counts as active, but says "Frozen". */
export const classLabel = (m: Pick<DirectoryRow, 'member_class' | 'sub_status'>) =>
  m.member_class === 'ACTIVE' && m.sub_status === 'FROZEN' ? 'Frozen' : (CLASS_LABEL[m.member_class] ?? m.member_class)

export function useMemberDirectory(includeDeleted = false) {
  return useQuery({
    queryKey: ['staff', 'directory', includeDeleted],
    queryFn: async () => {
      return fetchAll((a, b) =>
        supabase.rpc('staff_member_directory', { p_include_deleted: includeDeleted }).order('full_name').order('user_id').range(a, b),
      )
    },
  })
}

/** A member's latest visit (staff may read attendance). Only runs once `userId` is set, i.e. while the quick view is open. */
export function useLastVisit(userId: string | null) {
  return useQuery({
    queryKey: ['staff', 'last-visit', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('attendance_sessions')
        .select('check_in, check_out')
        .eq('member_user_id', userId!)
        .order('check_in', { ascending: false })
        .limit(1)
      if (error) throw error
      return data[0] ?? null
    },
  })
}

/** Active fingerprint numbers per person, from the key board (owner and front desk only; anyone else gets none). */
export function useFingerprintIds() {
  return useQuery({
    queryKey: ['owner', 'device-mappings', 'by-person'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_device_mappings')
      if (error) throw error
      const byPerson = new Map<string, number[]>()
      for (const m of data ?? []) {
        const n = Number(m.device_member_identifier)
        if (!m.is_active || !m.member_user_id || !Number.isInteger(n)) continue
        const list = byPerson.get(m.member_user_id) ?? []
        if (!list.includes(n)) list.push(n)
        byPerson.set(m.member_user_id, list.sort((a, b) => a - b))
      }
      return byPerson
    },
  })
}

/** "ID 27" or "ID 21, 25"; undefined when the person has no fingerprint number. */
export const idLabel = (ids: number[] | undefined) => (ids?.length ? `ID ${ids.join(', ')}` : undefined)

function useRefresh() {
  const qc = useQueryClient()
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['staff'] }), qc.invalidateQueries({ queryKey: ['owner'] })])
}

export function useSetBlocked() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async ({ id, blocked }: { id: string; blocked: boolean }) => {
      const { error } = await supabase.rpc('set_member_blocked', { p_member: id, p_blocked: blocked })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useArchiveMember() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const { error } = await supabase.rpc('archive_member', { p_member: id, p_reason: reason })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useRestoreMember() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('restore_member', { p_member: id })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export type DetailsInput = { id: string; fullName: string; dob: string | null; avatarPath: string | null; phone: string | null }

export function useSetMemberDetails() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (v: DetailsInput) => {
      const { error } = await supabase.rpc('staff_set_member_details', {
        p_member: v.id, p_full_name: v.fullName, p_date_of_birth: v.dob as string, p_avatar_path: v.avatarPath as string,
        p_phone: v.phone ?? undefined,
      })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

/** Gender, address and joining date (for the member card). Read straight from profiles: the owner and front desk may read them. */
export function useGenderAddress(memberId: string | undefined) {
  return useQuery({
    queryKey: ['staff', 'gender-address', memberId],
    enabled: !!memberId,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('gender, address, created_at, card_colour').eq('id', memberId!).maybeSingle()
      if (error) throw error
      return data ?? { gender: null, address: null, created_at: null, card_colour: null }
    },
  })
}

export function useSetGenderAddress() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (v: { id: string; gender: string; address: string }) => {
      const { error } = await supabase.rpc('staff_set_member_gender_address', { p_member: v.id, p_gender: v.gender, p_address: v.address })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

/** The owner's correction of a saved gender. */
export function useOwnerSetGender() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (v: { id: string; gender: string }) => {
      const { error } = await supabase.rpc('owner_set_member_gender', { p_user: v.id, p_gender: v.gender })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

/** Shrinks a member's photo and uploads it to R2 under members/<member uuid>/; returns the key to save. */
export async function uploadMemberPhoto(memberId: string, file: File) {
  return uploadImage('member', await resizeImage(file, 800), memberId)
}

/** The day a member's account was made: "Member since" when they have no plan yet. */
export function useJoinedOn(memberId: string) {
  return useQuery({
    queryKey: ['staff', 'joined', memberId],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('created_at').eq('id', memberId).maybeSingle()
      if (error) throw error
      return data?.created_at ?? null
    },
  })
}

/** A short-lived link to a private member photo. */
export function usePhotoUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ['staff', 'photo', path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      if (isMediaKey(path)) return mediaUrl(path)!
      // Photos saved before the move to R2.
      const { data, error } = await supabase.storage.from('member-photos').createSignedUrl(path!, 60 * 60)
      if (error) throw error
      return data.signedUrl
    },
  })
}

// ---- Groups ----

export function useGroups(enabled = true) {
  return useQuery({
    queryKey: ['staff', 'groups'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('member_groups').select('id, name').order('name')
      if (error) throw error
      return data
    },
  })
}

export function useGroupActions() {
  const refresh = useRefresh()
  const create = useMutation({
    mutationFn: async (name: string) => {
      const { error } = await supabase.from('member_groups').insert({ name: name.trim() })
      if (error) throw error
    },
    onSuccess: refresh,
  })
  const rename = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase.from('member_groups').update({ name: name.trim() }).eq('id', id)
      if (error) throw error
    },
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('member_groups').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: refresh,
  })
  const add = useMutation({
    mutationFn: async ({ groupId, memberId }: { groupId: string; memberId: string }) => {
      const { error } = await supabase.from('member_group_members').insert({ group_id: groupId, member_user_id: memberId })
      if (error) throw error
    },
    onSuccess: refresh,
  })
  const drop = useMutation({
    mutationFn: async ({ groupId, memberId }: { groupId: string; memberId: string }) => {
      const { error } = await supabase.from('member_group_members').delete().eq('group_id', groupId).eq('member_user_id', memberId)
      if (error) throw error
    },
    onSuccess: refresh,
  })
  return { create, rename, remove, add, drop }
}

/** Several members in or out of a group at once. Without a groupId the group is made first; gives back the group's id. */
export function useGroupMembership() {
  const refresh = useRefresh()
  const addMany = useMutation({
    mutationFn: async ({ groupId, name, memberIds }: { groupId?: string; name: string; memberIds: string[] }) => {
      let id = groupId
      if (!id) {
        const { data, error } = await supabase.from('member_groups').insert({ name }).select('id').single()
        if (error) throw error
        id = data.id
      }
      const { error } = await supabase.from('member_group_members').insert(memberIds.map((m) => ({ group_id: id, member_user_id: m })))
      if (error) throw error
      return id
    },
    onSettled: refresh,
  })
  const removeMany = useMutation({
    mutationFn: async ({ groupId, memberIds }: { groupId: string; memberIds: string[] }) => {
      const { error } = await supabase.from('member_group_members').delete().eq('group_id', groupId).in('member_user_id', memberIds)
      if (error) throw error
    },
    onSuccess: refresh,
  })
  return { addMany, removeMany }
}

