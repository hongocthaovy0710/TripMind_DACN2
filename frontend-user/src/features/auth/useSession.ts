import { useSyncExternalStore } from 'react'
import { sessionSnapshot, subscribeSession } from '../../services/auth'

export function useSession() {
  return useSyncExternalStore(subscribeSession, sessionSnapshot, sessionSnapshot)
}
