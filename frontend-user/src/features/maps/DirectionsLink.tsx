import { Link } from 'expo-router'
import { Navigation } from 'lucide-react-native'
import { Platform, StyleSheet } from 'react-native'
import { AppIcon, Control } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import type { Coordinate } from '../../services/maps'
import { colors, fontWeight, space } from '../../theme'

export function DirectionsLink({ position }: { position: Coordinate }) {
  const destination = encodeURIComponent(position[1] + ',' + position[0])
  const url = Platform.OS === 'ios'
    ? `https://maps.apple.com/?daddr=${destination}` as const
    : `https://www.google.com/maps/dir/?api=1&destination=${destination}` as const
  return <Link href={url} target="_blank" rel="noopener noreferrer" asChild>
    <Control accessibilityRole="link" style={styles.link} hoveredStyle={styles.hover}>
      <AppIcon icon={Navigation} size={16} color={colors.primary} />
      <Text style={styles.label}>Chỉ đường</Text>
    </Control>
  </Link>
}

const styles = StyleSheet.create({
  link: { minHeight: 44, paddingHorizontal: space.sm, borderWidth: 1, borderColor: colors.line,
    borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: space.xs },
  hover: { backgroundColor: colors.tint }, label: { color: colors.primary, fontWeight: fontWeight.bold, fontSize: 13 },
})
