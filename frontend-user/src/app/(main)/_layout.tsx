import { Slot } from 'expo-router'
import { AppShell } from '../../navigation/AppShell'

export default function MainLayout() {
  return <AppShell><Slot /></AppShell>
}
