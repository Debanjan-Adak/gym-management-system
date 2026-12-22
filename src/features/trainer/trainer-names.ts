import { useMyClients } from './trainer-api'

/** Names of this trainer's own clients by member id. Nobody else's name is ever looked up. */
export function useNames() {
  const clients = useMyClients()
  return new Map((clients.data ?? []).map((c) => [c.member_user_id, c.full_name ?? c.email ?? 'Client']))
}
