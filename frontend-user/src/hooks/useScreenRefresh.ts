import { useFocusEffect } from 'expo-router'
import { useCallback, useRef } from 'react'
import { AppState, Platform } from 'react-native'

export function useScreenRefresh(refresh: () => void, refreshOnFirstFocus = true) {
  const focusedBefore = useRef(false)

  useFocusEffect(useCallback(() => {
    if (refreshOnFirstFocus || focusedBefore.current) refresh()
    focusedBefore.current = true

    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return
      window.addEventListener('focus', refresh)
      return () => window.removeEventListener('focus', refresh)
    }

    let previous = AppState.currentState
    const subscription = AppState.addEventListener('change', current => {
      if (current === 'active' && previous !== 'active') refresh()
      previous = current
    })
    return () => subscription.remove()
  }, [refresh, refreshOnFirstFocus]))
}
