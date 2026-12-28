import { useQuery } from '@tanstack/react-query'
import { isMediaKey, mediaUrl } from '@/lib/media'
import { supabase } from '@/lib/supabase/client'

// Public reads go through the Data API; RLS allows anon for exactly these rows.

/** Public URL of the gym's logo; ?v= changes when the profile is saved, so a new logo is not hidden by the cache. */
/** The app's own icon, used wherever the gym has not uploaded a logo. */
export const APP_ICON = '/icons/markr-favicon-512.png'

export function gymLogoUrl(profile: { logo_path: string | null; updated_at: string } | null | undefined) {
  if (!profile?.logo_path) return null
  if (isMediaKey(profile.logo_path)) return mediaUrl(profile.logo_path)
  const { data } = supabase.storage.from('gym-branding').getPublicUrl(profile.logo_path)
  return `${data.publicUrl}?v=${encodeURIComponent(profile.updated_at)}`
}

/** The gym's icon in the side menu and on member cards: the logo it uploaded, else its built-in round one. */
export const gymIconUrl = (profile: Parameters<typeof gymLogoUrl>[0]) => (profile ? gymLogoUrl(profile) ?? '/icons/transform-circle.png' : null)

/** The logo at the top left of a bill: the one the gym uploaded, else its own icon on black, which shows on white paper. */
export const billLogoUrl = (profile: Parameters<typeof gymLogoUrl>[0]) => gymLogoUrl(profile) ?? '/icons/transform-bill.png'

/** Public URL of an equipment photo (the path already carries a unique name per upload). */
export function equipmentImageUrl(path: string | null | undefined) {
  if (!path) return null
  // Photos shipped with the app (public/equipment) are stored as a site path; uploads live in Storage.
  if (path.startsWith('/') || isMediaKey(path)) return mediaUrl(path)
  return supabase.storage.from('equipment-images').getPublicUrl(path).data.publicUrl
}

export function useGymProfile() {
  return useQuery({
    queryKey: ['public', 'profile'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('gym_public_profile')
        .select('gym_name, description, address, city, state, postal_code, public_phone, public_email, website_url, logo_path, closed_weekdays, updated_at')
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** ISO weekdays the gym is closed every week (6 = Saturday, 7 = Sunday). Empty while loading. */
export function useClosedWeekdays(): Set<number> {
  const { data } = useGymProfile()
  return new Set(data?.closed_weekdays ?? [])
}
/** ISO weekday (1 = Monday ... 7 = Sunday) of a YYYY-MM-DD date. */
export const isoWeekday = (d: string) => ((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) + 1

export function usePlans() {
  return useQuery({
    queryKey: ['public', 'plans'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('membership_plans')
        .select('id, name, description, duration_days, price, kind, free_yoga_classes')
        .eq('is_active', true)
        .eq('is_renewal', false)
        .order('price')
      if (error) throw error
      return data
    },
  })
}

export function useTrainers() {
  return useQuery({
    queryKey: ['public', 'trainers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('trainer_directory')
        .select('public_id, display_name, bio, experience_years, specializations, verified_qualifications')
      if (error) throw error
      return data
    },
  })
}

export function useEquipment() {
  return useQuery({
    queryKey: ['public', 'equipment'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('equipment')
        .select('id, name, category, brand, model, public_description, status, image_path')
        .eq('is_public', true)
        .neq('status', 'RETIRED')
        .order('category')
        .order('name')
      if (error) throw error
      return data
    },
  })
}

export function useOffers() {
  return useQuery({
    queryKey: ['public', 'offers'],
    queryFn: async () => {
      const now = new Date().toISOString()
      const { data, error } = await supabase
        .from('gym_posts')
        .select('id, title, body, published_at, expires_at')
        .eq('post_type', 'OFFER')
        .eq('audience', 'PUBLIC')
        .eq('status', 'PUBLISHED')
        .or(`expires_at.is.null,expires_at.gt.${now}`)
        .order('published_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

/** Factual results of one public trainer's clients (weeks tracked and rounded changes). No names unless the member chose to share. */
export function useTrainerResults(publicId: string) {
  return useQuery({
    queryKey: ['public', 'trainer-results', publicId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('trainer_results', { p_public_id: publicId })
      if (error) throw error
      return data
    },
  })
}
