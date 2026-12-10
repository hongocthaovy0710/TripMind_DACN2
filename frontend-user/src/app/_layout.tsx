import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { TypographyProvider } from '../components/Typography'
import { restoreSession, sessionSnapshot } from '../services/auth'

export default function RootLayout() {
  useEffect(() => {
    if (sessionSnapshot().status === 'loading') void restoreSession()
  }, [])

  return (
    <TypographyProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
    </TypographyProvider>
  )
}
