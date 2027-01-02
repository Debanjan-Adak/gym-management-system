import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useUserId } from '@/features/member/api'
import { optimistic, patch } from '@/lib/optimistic'
import { supabase } from '@/lib/supabase/client'
import { useRealtimeInvalidate } from '@/lib/supabase/realtime'

/** The caller's chats, plus their trainer or clients they have not messaged yet (conversation_id is null). */
export function useMyChats() {
  const userId = useUserId()
  const queryKey = ['chat', userId, 'list']
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_chats')
      if (error) throw error
      return data
    },
  })
  // RLS only delivers messages from the caller's own chats.
  useRealtimeInvalidate({ table: 'messages', queryKey })
  return query
}

/** How many chats hold a message the caller has not read. */
export const useUnreadChats = () => useMyChats().data?.filter((c) => c.unread_count > 0).length

export type ChatRow = NonNullable<ReturnType<typeof useMyChats>['data']>[number]

export function useOpenChat() {
  return useMutation({
    mutationFn: async (otherUserId: string) => {
      const { data, error } = await supabase.rpc('open_trainer_chat', { p_other: otherUserId })
      if (error) throw error
      return data
    },
  })
}

export function useMessages(conversationId: string) {
  const userId = useUserId()
  const queryKey = ['chat', userId, 'thread', conversationId]
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('id, sender_user_id, body, created_at, deleted_at')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw error
      return data.reverse()
    },
  })
  useRealtimeInvalidate({ table: 'messages', filter: `conversation_id=eq.${conversationId}`, queryKey })
  return query
}

export const sendKey = (conversationId: string) => ['chat-send', conversationId]
export type Message = NonNullable<ReturnType<typeof useMessages>['data']>[number]

export function useSendMessage(conversationId: string) {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: sendKey(conversationId),
    // One after another, so they arrive in the order written. Kept until sent: the words are never lost.
    scope: { id: `chat-send-${conversationId}` },
    gcTime: Infinity,
    meta: { ownToast: true },
    mutationFn: async (body: string) => {
      const { data, error } = await supabase
        .from('messages')
        .insert({ conversation_id: conversationId, sender_user_id: userId, message_type: 'TEXT', body })
        .select('id, sender_user_id, body, created_at, deleted_at')
        .single()
      if (error) throw error
      return data
    },
    onSuccess: (row) => {
      queryClient.setQueryData<Message[]>(['chat', userId, 'thread', conversationId], (old) => (old && !old.some((m) => m.id === row.id) ? [...old, row] : old))
    },
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: ['chat', userId] }) },
  })
}

export function useMarkChatRead() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  // The unread dot goes as the chat opens.
  return useMutation(optimistic(queryClient, {
    mutationFn: async (conversationId: string) => {
      const { error } = await supabase.rpc('mark_chat_read', { p_conversation_id: conversationId })
      if (error) throw error
    },
    patches: [patch<ChatRow[], string>(['chat', userId, 'list'], (old, id) => old.map((c) => (c.conversation_id === id ? { ...c, unread_count: 0 } : c)))],
  }))
}
