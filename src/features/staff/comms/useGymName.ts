import { useGymProfile } from '@/features/public/api'
import { useBillingSettings } from '../billing-api'
import { gymName } from './templates'

export const useGymName = () => gymName(useBillingSettings().data?.business_name, useGymProfile().data?.gym_name)
