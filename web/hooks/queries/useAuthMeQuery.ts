'use client'

import { useQuery } from '@tanstack/react-query'
import { fetchCurrentUser } from '@/services/auth'

export const useAuthMeQuery = () => {
  return useQuery({
    queryKey: ['auth', 'me'],
    queryFn: fetchCurrentUser,
    retry: false,
  })
}
