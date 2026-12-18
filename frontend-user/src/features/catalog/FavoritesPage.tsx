import { useFocusEffect, type Href } from 'expo-router'
import { Heart, MapPin } from 'lucide-react-native'
import { useCallback, useState } from 'react'
import { Linking, StyleSheet, View, useWindowDimensions } from 'react-native'
import { ActionLink, Control, EmptyState, ResponsiveContainer } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import type { PlaceRef } from '../../services/trips'
import { colors, radius, space } from '../../theme'
import { Chip, Field, ui } from '../trips/TripControls'
import { TripPlaceAction } from '../trips/TripPlaceAction'
import { DestinationImage } from './DestinationImage'
import { CatalogMessage, EditorialHeading } from './EditorialUI'
import { FavoriteButton, useFavorites, type Favorite } from './Favorites'

function Facet({ title, values, value, set }: { title: string; values: string[]; value: string; set: (value: string) => void }) {
  if (values.length < 2 && !value) return null
  return <View style={ui.stack}><Text style={ui.label}>{title}</Text>
    <View style={ui.row}><Chip active={!value} label="Tất cả" press={() => set('')} />
      {values.map(option => <Chip key={option} active={value === option} label={option} press={() => set(option)} />)}
    </View>
  </View>
}

export function FavoritesPage() {
  const { listing, reload } = useFavorites()
  const [search, setSearch] = useState('')
  const [country, setCountry] = useState('')
  const [city, setCity] = useState('')
  const [category, setCategory] = useState('')
  const { width } = useWindowDimensions()
  const cols = width >= 1140 ? 3 : width >= 690 ? 2 : 1
  useFocusEffect(useCallback(() => { reload() }, [reload]))
  const options = (field: 'country' | 'city' | 'category', items = listing.items) =>
    Array.from(new Set(items.map(item => item[field]).filter((item): item is string => !!item))).sort((a, b) => a.localeCompare(b, 'vi'))
  const visible = listing.items.filter(item => (!country || item.country === country) && (!city || item.city === city)
    && (!category || item.category === category)
    && [item.name, item.city, item.country, item.description].join(' ').toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')))
  return <ResponsiveContainer style={ui.page}>
    <EditorialHeading title="Địa điểm yêu thích" />
    {listing.loading && !listing.items.length && <CatalogMessage loading message="Đang tải địa điểm yêu thích…" />}
    {listing.error && <CatalogMessage message={listing.error} retry={reload} />}
    {!listing.loading && !listing.error && !listing.items.length && <EmptyState icon={Heart} title="Chưa có địa điểm yêu thích"
      detail="Nhấn trái tim ở những nơi bạn muốn lưu lại." href="/explore" action="Khám phá địa điểm" tonal />}
    {!!listing.items.length && <>
      <View style={ui.panel}>
        <Field label="Tìm địa điểm yêu thích" value={search} onChangeText={setSearch} maxLength={120} />
        <Facet title="Quốc gia" values={options('country')} value={country} set={value => { setCountry(value); setCity('') }} />
        <Facet title="Thành phố hoặc khu vực" values={options('city', listing.items.filter(p => !country || p.country === country))}
          value={city} set={setCity} />
        <Facet title="Danh mục" values={options('category')} value={category} set={setCategory} />
      </View>
      {!visible.length && <CatalogMessage message="Không có địa điểm phù hợp. Hãy đổi từ khóa hoặc bộ lọc." />}
      <View style={styles.grid}>{visible.map(item => <View key={item.key}
        style={{ width: (100 / cols + '%') as `${number}%`, padding: space.xs }}><FavoriteCard item={item} /></View>)}</View>
    </>}
  </ResponsiveContainer>
}

function FavoriteCard({ item }: { item: Favorite }) {
  const place: PlaceRef = item.placeId ? { placeId: item.placeId } : { externalId: item.externalId! }
  const detail: Href = item.slug ? { pathname: '/destinations/[slug]', params: { slug: item.slug } }
    : { pathname: '/destinations/external/[provider]/[externalId]', params: { provider: 'geoapify', externalId: item.externalId! } }
  const map = item.latitude != null && item.longitude != null ? [item.latitude, item.longitude].join(',')
    : [item.name, item.city, item.country].filter(Boolean).join(', ')
  return <View style={styles.card}>
    <DestinationImage destination={{ id: item.key, name: item.name, region: item.city, country: item.country,
      latitude: item.latitude, longitude: item.longitude }} preferredUrl={item.imageUrl}
      alt={'Ảnh minh họa ' + item.name} style={styles.photo} />
    <View style={styles.body}>
      <Text style={ui.title}>{item.name}</Text>
      <Text style={ui.small}>{[item.city, item.country, item.category].filter(Boolean).join(' · ')}</Text>
      {!!item.description && <Text style={ui.copy} numberOfLines={3}>{item.description}</Text>}
      {!!item.attribution && <Text style={ui.small}>{item.attribution}</Text>}
      <View style={ui.row}>
        <ActionLink href={detail} label="Xem chi tiết" variant="quiet" />
        <Control accessibilityRole="link" style={styles.toggle}
          onPress={() => { void Linking.openURL('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(map)) }}>
          <MapPin size={18} color={colors.primary} /><Text style={ui.small}>Mở bản đồ</Text>
        </Control>
        <FavoriteButton place={place} name={item.name} labeled />
      </View>
      <TripPlaceAction place={place} />
    </View>
  </View>
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space.xs },
  card: { flex: 1, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, borderRadius: radius.card, backgroundColor: colors.paper },
  photo: { height: 208, width: '100%' },
  body: { gap: space.sm, padding: space.md },
  toggle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.xs },
})
