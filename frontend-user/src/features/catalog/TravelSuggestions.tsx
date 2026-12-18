import { Bus, Hotel, MapPin, Mountain, Utensils } from 'lucide-react-native'
import { useCallback, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { AppIcon, Control } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import { externalPlaceService, type ExternalPlace } from '../../services/catalog'
import { colors, fontWeight, space } from '../../theme'
import { DestinationImage } from './DestinationImage'
import { CatalogMessage } from './EditorialUI'
import { GeoapifyAttribution } from './PlaceDetails'
import { useCatalogResource } from './useCatalogResource'
import { FavoriteButton } from './Favorites'

const suggestionCache = new Map<string, { expiresAt: number; places: ExternalPlace[] }>()
const groups = [
  { code: 'HOTEL', title: 'Lưu trú', icon: Hotel },
  { code: 'FOOD', title: 'Ăn uống', icon: Utensils },
  { code: 'OTHER', title: 'Tham quan', icon: Mountain },
  { code: 'TRANSIT', title: 'Điểm dừng phương tiện công cộng', icon: Bus },
] as const

async function loadSuggestions(area: string, category: string, signal: AbortSignal) {
  if (!area) return []
  const key = `${area.trim().toLocaleLowerCase()}|${category}`
  const cached = suggestionCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.places
  const places = await externalPlaceService.search({ q: '', area, category }, signal)
  for (const [cacheKey, value] of suggestionCache) if (value.expiresAt <= Date.now()) suggestionCache.delete(cacheKey)
  if (suggestionCache.size >= 120) {
    const oldest = suggestionCache.keys().next().value
    if (oldest) suggestionCache.delete(oldest)
  }
  suggestionCache.set(key, { expiresAt: Date.now() + 10 * 60 * 1000, places })
  return places
}

export function TravelSuggestions({ area }: { area: string }) {
  const [selected, setSelected] = useState<(typeof groups)[number]['code']>()
  const load = useCallback((signal: AbortSignal) => loadSuggestions(area, selected ?? '', signal), [area, selected])
  const resource = useCatalogResource(selected && area ? load : null)
  if (!area) return null
  return <View style={styles.root}>
    <Text accessibilityRole="header" style={styles.title}>Gợi ý quanh điểm đến</Text>
    <View style={styles.groups}>
      {groups.map(group => <Control key={group.code} accessibilityRole="button" accessibilityState={{ expanded: selected === group.code }}
        onPress={() => setSelected(current => current === group.code ? undefined : group.code)} style={styles.groupButton}>
        <AppIcon icon={group.icon} size={17} color={colors.primary} /><Text style={styles.groupTitle}>{group.title}</Text>
      </Control>)}
    </View>
    {selected && <>
      {resource.status === 'loading' && <CatalogMessage loading message="Đang tìm địa điểm…" />}
      {resource.status === 'error' && <CatalogMessage message={resource.message} retry={!resource.missing ? resource.retry : undefined} />}
      {resource.status === 'ready' && !resource.data.length && <Text style={styles.note}>Chưa tìm thấy kết quả ở khu vực này.</Text>}
      {resource.status === 'ready' && resource.data.slice(0, 3).map(place => <SuggestionCard key={place.externalId} place={place} />)}
      <GeoapifyAttribution />
    </>}
  </View>
}

function SuggestionCard({ place }: { place: ExternalPlace }) {
  const location = [place.name, place.address, place.region].filter(Boolean).join(', ')
  return <View style={styles.card}>
    <DestinationImage destination={{ id: place.externalId, name: place.name, region: place.region || place.address,
      country: place.address?.split(',').map(part => part.trim()).filter(Boolean).at(-1),
      latitude: place.latitude, longitude: place.longitude }} alt={`Ảnh minh họa ${place.name}`} style={styles.image} />
    <View style={styles.copy}>
      <Text numberOfLines={2} style={styles.name}>{place.name}</Text>
      {!!(place.address || place.region) && <Text numberOfLines={2} style={styles.note}>{place.address || place.region}</Text>}
      <Control accessibilityRole="link" accessibilityLabel={`Mở ${place.name} trên bản đồ`} style={styles.mapButton}
        onPress={() => { void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`).catch(() => undefined) }}>
        <AppIcon icon={MapPin} size={14} color={colors.primary} /><Text style={styles.mapText}>Xem bản đồ</Text>
      </Control>
      <FavoriteButton place={{externalId:place.externalId}} name={place.name} />
    </View>
  </View>
}

const styles = StyleSheet.create({
  root: { gap: space.sm }, title: { color: colors.dark, fontSize: 17, fontWeight: fontWeight.heavy },
  note: { color: colors.secondary, fontSize: 12, lineHeight: 18 },
  groups: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  groupButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.xs,
    paddingHorizontal: space.sm, borderWidth: 1, borderColor: colors.line, borderRadius: 10 },
  groupTitle: { color: colors.dark, flexShrink: 1, fontSize: 14, fontWeight: fontWeight.bold },
  card: { flexDirection: 'row', gap: space.sm, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    padding: space.xs, backgroundColor: colors.paper },
  image: { width: 82, minHeight: 88, borderRadius: 9 }, copy: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 3 },
  name: { color: colors.dark, fontSize: 13, lineHeight: 18, fontWeight: fontWeight.bold },
  mapButton: { minHeight: 32, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 2 },
  mapText: { color: colors.primary, fontSize: 12, fontWeight: fontWeight.bold },
})
