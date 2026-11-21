import { useMutation, useQueryClient } from '@tanstack/react-query'
import { resizeImage } from '@/lib/image'
import { supabase } from '@/lib/supabase/client'

// Owner photo uploads. Storage policies allow only the owner to write these public buckets.

/** Uploads the gym logo (square-ish, ~512px) and saves its path on the public profile. */
export function useUploadGymLogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (file: File) => {
      const blob = await resizeImage(file, 512, 0.9)
      const path = 'logo.jpg'
      const up = await supabase.storage.from('gym-branding').upload(path, blob, { contentType: 'image/jpeg', upsert: true, cacheControl: '3600' })
      if (up.error) throw up.error
      // Writing the path also bumps updated_at, which the logo URL uses to skip the old cached image.
      const { error } = await supabase.from('gym_public_profile').update({ logo_path: path }).eq('id', 1)
      if (error) throw error
    },
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: ['owner'] }), queryClient.invalidateQueries({ queryKey: ['public'] })]),
  })
}

export function useRemoveGymLogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('gym_public_profile').update({ logo_path: null }).eq('id', 1)
      if (error) throw error
      await supabase.storage.from('gym-branding').remove(['logo.jpg'])
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['public'] }),
  })
}

/** Shrinks an equipment photo to ~800px JPEG and uploads it under a new name. Returns the storage path to save on the item. */
export async function uploadEquipmentImage(file: File) {
  const blob = await resizeImage(file, 800)
  const path = `${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('equipment-images').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw error
  return path
}
