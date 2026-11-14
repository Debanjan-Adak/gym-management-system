import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'

// Foundation check only: reads the public gym profile through RLS (anon).
export default function App() {
  const { data, error, isPending } = useQuery({
    queryKey: ['gym-public-profile'],
    queryFn: async () => {
      const { data, error } = await supabase.from('gym_public_profile').select('gym_name, city').maybeSingle()
      if (error) throw error
      return data
    },
  })
  if (isPending) return <p>Loading…</p>
  if (error) return <p>Could not load gym profile.</p>
  return <h1>{data?.gym_name ?? 'Gym'}</h1>
}
