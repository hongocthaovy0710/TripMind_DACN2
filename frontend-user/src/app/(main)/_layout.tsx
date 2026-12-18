import { Slot } from 'expo-router'
import { AppShell } from '../../navigation/AppShell'
import { FavoritesProvider } from '../../features/catalog/Favorites'

export default function MainLayout() {
  return <FavoritesProvider><AppShell><Slot /></AppShell></FavoritesProvider>
}
