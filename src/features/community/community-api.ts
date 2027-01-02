import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { useUserId } from '@/features/member/api'
import { resizeImage } from '@/lib/image'
import { deleteImage, isMediaKey, mediaUrl, uploadImage } from '@/lib/media'
import { supabase } from '@/lib/supabase/client'
import { useRealtimeInvalidate } from '@/lib/supabase/realtime'
import type { Database } from '@/lib/supabase/database.types'
import { sendPost, type PostDeps } from './post-send'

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

/** Addresses to show stored photos, by their path. */
async function photoUrls(stored: (string | null)[]) {
  const paths = stored.filter((p): p is string => !!p)
  const urls = new Map<string, string>()
  for (const p of paths) if (isMediaKey(p)) urls.set(p, mediaUrl(p)!)
  const legacy = paths.filter((p) => !isMediaKey(p))
  if (legacy.length > 0) {
    const { data: signed } = await supabase.storage.from(LEGACY_BUCKET).createSignedUrls(legacy, 3600)
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl)
  }
  return urls
}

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
      const urls = await photoUrls(media.map((m) => m.media_path))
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
        .select('id, post_type, title, body, created_at, media_path')
        .eq('status', 'PENDING_REVIEW')
        .order('created_at')
        .limit(50)
      if (error) throw error
      // The reviewer sees the photo before letting it out.
      const urls = await photoUrls(data.map((p) => p.media_path))
      return data.map((p) => ({ ...p, imageUrl: p.media_path ? urls.get(p.media_path) : undefined }))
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

export type NewPost = { postType: PostType; audience: Audience; title: string; body: string; expiresAt: string | null; image: File | null; /** The post is already up: only its photo is missing. */ postId?: string }

export function useCreatePost() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  // A second tap before the first save settles joins it instead of creating a second post (state updates lag a tap).
  const inFlight = useRef<Promise<string> | null>(null)
  return useMutation({
    mutationFn: (p: NewPost) => {
      inFlight.current ??= sendPost(postDeps(p), p.image, p.postId).finally(() => { inFlight.current = null })
      return inFlight.current
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['community', userId] }),
  })
}

const postDeps = (p: NewPost): PostDeps => ({
  prepare: (file) => resizeImage(file, 1600),
  create: async () => {
    const { data, error } = await supabase.rpc('create_post', {
      p_post_type: p.postType,
      p_audience: p.audience,
      p_title: p.title,
      p_body: p.body || undefined,
      p_expires_at: p.expiresAt ?? undefined,
    })
    if (error) throw error
    return data
  },
  upload: (blob, id) => uploadImage('post', blob, id),
  attach: async (id, path) => {
    const { error } = await supabase.rpc('set_post_media', { p_post_id: id, p_path: path })
    if (error) throw error
  },
  remove: deleteImage,
})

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

export type PostComment = Database['public']['Functions']['list_post_comments']['Returns'][number]

/** Comments for the posts on screen, grouped by post. Staff and members see the same thread; authors show by first name and last initial ("Gym team" for the owner and front desk). */
export function usePostComments(postIds: string[]) {
  const userId = useUserId()
  const ids = [...postIds].sort()
  return useQuery({
    queryKey: ['community', userId, 'comments', ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_post_comments', { p_post_ids: ids })
      if (error) throw error
      const by = new Map<string, PostComment[]>()
      for (const c of data) by.set(c.post_id, [...(by.get(c.post_id) ?? []), c])
      return by
    },
  })
}

export function useAddComment() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: { postId: string; body: string }) => {
      const { error } = await supabase.rpc('add_post_comment', { p_post_id: v.postId, p_body: v.body })
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['community', userId, 'comments'] }),
  })
}

export function useDeleteComment() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('delete_post_comment', { p_comment_id: id })
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['community', userId, 'comments'] }),
  })
}

/** Like or unlike a post (members and trainers; the database refuses anyone else). The heart and count change at
 *  once and roll back with the error if the database refuses. */
export function useToggleVote() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const feedKey = ['community', userId, 'feed']
  return useMutation({
    mutationFn: async ({ postId, voted }: { postId: string; voted: boolean }) => {
      const { error } = voted
        ? await supabase.from('post_votes').delete().eq('post_id', postId).eq('user_id', userId)
        : await supabase.from('post_votes').insert({ post_id: postId, user_id: userId })
      if (error) throw error
    },
    onMutate: async ({ postId, voted }) => {
      await queryClient.cancelQueries({ queryKey: feedKey })
      const before = queryClient.getQueryData<FeedPost[]>(feedKey)
      queryClient.setQueryData<FeedPost[]>(feedKey, (old) =>
        old?.map((p) => (p.id === postId ? { ...p, i_voted: !voted, vote_count: Math.max(0, p.vote_count + (voted ? -1 : 1)) } : p)),
      )
      return { before }
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) queryClient.setQueryData(feedKey, ctx.before) },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['community'] }),
  })
}
