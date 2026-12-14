import { useMemo, useState } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import { ActionLink } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import type { ExternalPlace, Place } from '../../services/catalog'
import { coordinate } from '../../services/maps'
import { colors, fontWeight, space } from '../../theme'
import { externalCategory } from '../catalog/PlaceDetails'
import { Chip } from '../trips/TripControls'
import { MapCanvas } from './MapCanvas'
import type { Marker } from './mapStyle'

export function ExploreResultsMap({ places }: { places: (Place | ExternalPlace)[] }) {
  const { width } = useWindowDimensions()
  const [selected, select] = useState<string>()
  const id = (place: Place | ExternalPlace) => 'slug' in place ? place.id : place.externalId
  const points = useMemo<Marker[]>(() => places.flatMap(place => {
    const position = coordinate(place.latitude, place.longitude)
    return position ? [{ id: id(place), title: place.name, label: '●', position, kind: 'stop' }] : []
  }), [places])
  const fallbackPlace = places[0]
  const fallbackPosition = fallbackPlace ? coordinate(fallbackPlace.latitude, fallbackPlace.longitude) : null
  const scope = points.map(point => point.id).join(',')
  const active = places.find(place => id(place) === selected)
  const split = width >= 1024
  return <View style={[styles.layout, split && styles.split]}>
    <View style={styles.map}>
      <MapCanvas points={points} selected={selected} select={select} scope={scope} height={split ? 450 : 350}
        fallback={fallbackPlace ? {
          destination: { id: id(fallbackPlace), name: fallbackPlace.name,
            region: 'slug' in fallbackPlace ? fallbackPlace.region : fallbackPlace.address,
            latitude: fallbackPlace.latitude, longitude: fallbackPlace.longitude },
          preferredUrl: 'slug' in fallbackPlace ? fallbackPlace.imageUrl : undefined,
          position: fallbackPosition ?? undefined,
        } : undefined} />
    </View>
    {!!points.length && <View style={styles.list}>
      <Text style={styles.help}>{points.length} / {places.length} địa điểm trong kết quả này có tọa độ.</Text>
      {points.map(point => <Chip key={point.id} active={selected === point.id} label={point.title} press={() => select(point.id)} />)}
      {active && <View style={styles.info} accessibilityLiveRegion="polite">
        <Text style={styles.name}>{active.name}</Text>
        <Text style={styles.help}>{'slug' in active ? active.category : externalCategory(active.categories) ?? 'Geoapify'}</Text>
        <ActionLink label="Xem chi tiết" href={'slug' in active
          ? { pathname: '/destinations/[slug]', params: { slug: active.slug } }
          : { pathname: '/destinations/external/[provider]/[externalId]',
            params: { provider: active.provider, externalId: active.externalId } }} />
      </View>}
    </View>}
  </View>
}

const styles = StyleSheet.create({
  layout: { gap: space.md }, split: { flexDirection: 'row-reverse', alignItems: 'flex-start' },
  map: { flex: 3, minWidth: 0 }, list: { flex: 2, minWidth: 0, gap: space.xs, alignItems: 'flex-start' },
  info: { alignSelf: 'stretch', gap: space.xs, borderRadius: 12, padding: space.md, backgroundColor: colors.tint },
  name: { color: colors.text, fontWeight: fontWeight.bold }, help: { color: colors.secondary, fontSize: 13 },
})
