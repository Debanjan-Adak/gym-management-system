import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useUserId } from '@/features/member/api'
import { isMediaKey, mediaUrl, uploadImage } from '@/lib/media'
import { supabase } from '@/lib/supabase/client'
import { useRealtimeInvalidate } from '@/lib/supabase/realtime'
import type { Database } from '@/lib/supabase/database.types'

export type PostType = Database['public']['Enums']['gym_post_type']
export type Audience = Database['public']['Enums']['post_audience']
export type PostStatus = Database['public']['Enums']['post_status']

export const TYPE_LABEL: Record<PostType, string> = {
  ANNOUNCEMENT: 'Notice',
  OFFER: 'Offer',
  COMMUNITY: 'Community',
  LOST_FOUND: 'Lost and found',
}

export const AUDIENCE_LABEL: Record<Audience, string> = {
  ALL: 'Members and trainers',
  MEMBERS: 'Members only',
  TRAINERS: 'Trainers only',
  PUBLIC: 'Everyone, also the public website',
}

export const STATUS_LABEL: Record<PostStatus, string> = {
  DRAFT: 'Draft',
  PENDING_REVIEW: 'Waiting for review',
  PUBLISHED: 'Live',
  REJECTED: 'Not accepted',
  ARCHIVED: 'Removed',
}

// Older photos are still in Supabase Storage; new ones are in R2 (src/lib/media.ts).
const LEGACY_BUCKET = 'post-media'

/** The feed the caller may see. list_posts has no media_path, so image paths come from gym_posts (same RLS). */
export function useFeed() {
  const userId = useUserId()
  const queryKey = ['community', userId, 'feed']
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const { data: posts, error } = await supabase.rpc('list_posts', { p_limit: 50 })
      if (error) throw error
      if (posts.length === 0) return []
      const { data: media, error: mediaError } = await supabase
        .from('gym_posts')
        .select('id, media_path')
        .in('id', posts.map((p) => p.id))
        .not('media_path', 'is', null)
      if (mediaError) throw mediaError
      const paths = media.map((m) => m.media_path).filter((p): p is string => !!p)
      const urls = new Map<string, string>()
      for (const p of paths) if (isMediaKey(p)) urls.set(p, mediaUrl(p)!)
      const legacy = paths.filter((p) => !isMediaKey(p))
      if (legacy.length > 0) {
        const { data: signed } = await supabase.storage.from(LEGACY_BUCKET).createSignedUrls(legacy, 3600)
        for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl)
      }
      const byId = new Map(media.map((m) => [m.id, m.media_path ? urls.get(m.media_path) : undefined]))
      return posts.map((p) => ({ ...p, imageUrl: byId.get(p.id) }))
    },
  })
  useRealtimeInvalidate({ table: 'gym_posts', queryKey })
  return query
}

export type FeedPost = NonNullable<ReturnType<typeof useFeed>['data']>[number]

/** Staff only: posts from members and trainers that wait for review (RLS shows staff every post). */
export function usePendingPosts(enabled: boolean) {
  const userId = useUserId()
  return useQuery({
    queryKey: ['community', userId, 'pending'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('gym_posts')
        .select('id, post_type, title, body, created_at')
        .eq('status', 'PENDING_REVIEW')
        .order('created_at')
        .limit(50)
      if (error) throw error
      return data
    },
  })
}

export function useMyPosts() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['community', userId, 'mine'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_posts')
      if (error) throw error
      return data
    },
  })
}

/** Shrinks a photo so the longest side is at most 1600 px and the file is under 2 MB. */
async function resizeImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
    // Browsers without WebP encoding hand back PNG; use JPEG then.
    const out = blob && blob.type === 'image/webp' ? blob : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (out && out.size <= 2 * 1024 * 1024) return out
  }
  throw new Error('This photo is too large. Try another one.')
}

export type NewPost = { postType: PostType; audience: Audience; title: string; body: string; expiresAt: string | null; image: File | null }

export function useCreatePost() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (p: NewPost) => {
      const { data: id, error } = await supabase.rpc('create_post', {
        p_post_type: p.postType,
        p_audience: p.audience,
        p_title: p.title,
        p_body: p.body || undefined,
        p_expires_at: p.expiresAt ?? undefined,
      })
      if (error) throw error
      if (p.image) {
        const blob = await resizeImage(p.image)
        const path = await uploadImage('post', blob, id).catch(() => {
          throw new Error('The post is live, but the photo did not upload.')
        })
        const { error: setError } = await supabase.rpc('set_post_media', { p_post_id: id, p_path: path })
        if (setError) throw new Error('The post is live, but the photo did not attach.')
      }
      return id
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['community', userId] }),
  })
}

export function useModeratePost() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; action: 'approve' | 'reject' | 'archive' }) => {
      const { error } = await supabase.rpc('moderate_post', { p_post_id: v.id, p_action: v.action })
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['community', userId] }),
  })
}

export function useDeletePost() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('delete_post', { p_post_id: id })
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['community', userId] }),
  })
}
