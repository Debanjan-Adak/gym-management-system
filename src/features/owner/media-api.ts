import { useMutation, useQueryClient } from '@tanstack/react-query'
import { resizeImage } from '@/lib/image'
import { deleteImage, uploadImage } from '@/lib/media'
import { supabase } from '@/lib/supabase/client'

// Owner photo uploads, to the public R2 bucket (src/lib/media.ts). The upload function lets only the owner write these.

/** Uploads the gym logo (square-ish, ~512px) and saves its path on the public profile. */
export function useUploadGymLogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (file: File) => {
      const blob = await resizeImage(file, 512, 0.9)
      const { data: before } = await supabase.from('gym_public_profile').select('logo_path').eq('id', 1).maybeSingle()
      const path = await uploadImage('branding', blob)
      const { error } = await supabase.from('gym_public_profile').update({ logo_path: path }).eq('id', 1)
      if (error) throw error
      await deleteImage(before?.logo_path)
    },
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: ['owner'] }), queryClient.invalidateQueries({ queryKey: ['public'] })]),
  })
}

export function useRemoveGymLogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { data: before } = await supabase.from('gym_public_profile').select('logo_path').eq('id', 1).maybeSingle()
      const { error } = await supabase.from('gym_public_profile').update({ logo_path: null }).eq('id', 1)
      if (error) throw error
      await deleteImage(before?.logo_path)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['public'] }),
  })
}

/** Shrinks an equipment photo to ~1200px JPEG and uploads it under a new name. Returns the key to save on the item. */
export async function uploadEquipmentImage(file: File) {
  return uploadImage('equipment', await resizeImage(file, 1200))
}
