import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'

// Public reads go through the Data API; RLS allows anon for exactly these rows.

export function useGymProfile() {
  return useQuery({
    queryKey: ['public', 'profile'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('gym_public_profile')
        .select('gym_name, description, address, city, state, postal_code, public_phone, public_email, website_url')
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function usePlans() {
  return useQuery({
    queryKey: ['public', 'plans'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('membership_plans')
        .select('id, name, description, duration_days, price')
        .eq('is_active', true)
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
        .select('id, name, category, brand, model, public_description, status')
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
