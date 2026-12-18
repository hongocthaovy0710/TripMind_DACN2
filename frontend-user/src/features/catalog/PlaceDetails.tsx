import { Link, useLocalSearchParams } from 'expo-router'
import { ExternalLink } from 'lucide-react-native'
import { useCallback, useState, type ReactNode } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import { AppIcon, Control, ResponsiveContainer } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import { destinationService, externalPlaceService, type ExternalPlace } from '../../services/catalog'
import { colors, editorial, fontWeight, space } from '../../theme'
import { CatalogMessage, EditorialHeading, EditorialLink, EditorialPhoto, PlaceStory, TemplateStory } from './EditorialUI'
import { useCatalogResource } from './useCatalogResource'
import { TripPlaceAction } from '../trips/TripPlaceAction'
import { FavoriteButton } from './Favorites'
import { PlaceMap } from '../maps/PlaceMap'
import { DestinationImage } from './DestinationImage'

// Phase 08.1 enrichment points. Match the stored pair before showing its source or arrival label.
const verifiedLocations: Record<string, { latitude: number; longitude: number; marker: string } | undefined> = {
  'bai-sao': { latitude: 10.052473, longitude: 104.035193, marker: 'Bãi tắm Sao' },
  'bien-my-khe': { latitude: 16.075625, longitude: 108.246878, marker: 'Bãi biển Mỹ Khê, An Hải' },
  'bien-nha-trang': { latitude: 12.236305, longitude: 109.197912, marker: 'Bãi biển Trần Phú' },
  'dai-noi-hue': { latitude: 16.467684, longitude: 107.579080, marker: 'Cổng Ngọ Môn' },
  'pho-co-hoi-an': { latitude: 15.877117, longitude: 108.326023, marker: 'Chùa Cầu' },
  'trang-an': { latitude: 20.252686, longitude: 105.918077, marker: 'Khu đón khách tại bến thuyền Tràng An' },
}

export function DestinationDetailPage() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const data = useCatalogResource(useCallback((signal: AbortSignal) => destinationService.guide(slug, signal), [slug]))
  const [photo, setPhoto] = useState<{ slug: string; url: string }>()
  const { width } = useWindowDimensions()
  if (data.status !== 'ready') return <DetailLayout title="Điểm đến">
    <CatalogMessage loading={data.status === 'loading'} message={data.status === 'loading' ? 'Đang tải điểm đến…' : data.message}
      retry={data.status === 'error' && !data.missing ? data.retry : undefined} />
  </DetailLayout>

  const { place, location, images, seasons, openingHours, relatedPlaces, templates } = data.data
  const verified = verifiedLocations[place.slug]
  const coordinates = location.latitude == null || location.longitude == null ? verified ?? location : location
  const marker = verified && verified.latitude === coordinates.latitude && verified.longitude === coordinates.longitude
    ? verified.marker : undefined
  const mainImage = photo?.slug === slug ? images.find(item => item.url === photo.url) : images[0]
  return <DetailLayout title={place.name} subtitle={[place.region, place.category].join(' · ')}>
    <View style={styles.row}><TripPlaceAction place={{placeId:place.id}} />
      <FavoriteButton place={{placeId:place.id}} name={place.name} labeled /></View>
    <EditorialPhoto url={mainImage?.url ?? place.imageUrl} alt={mainImage?.alt ?? place.imageAlt} height={width < 600 ? 235 : 420} featured />
    {images.length > 1 && <View style={styles.row}>
      {images.map((image, index) => <Control key={image.url + '-' + index} accessibilityRole="button"
        accessibilityLabel={'Xem ảnh ' + (index + 1)} accessibilityState={{ selected: image.url === mainImage?.url }}
        onPress={() => setPhoto({ slug, url: image.url })} style={styles.link}>
        <Text style={styles.linkText}>Ảnh {index + 1}</Text>
      </Control>)}
    </View>}
    {!!place.description && <DetailSection title="Giới thiệu"><Text style={styles.copy}>{place.description}</Text></DetailSection>}
    <Location name={place.name} address={location.address} latitude={coordinates.latitude} longitude={coordinates.longitude}
      marker={marker} />
    {seasons.length > 0 && <DetailSection title="Thời điểm gợi ý">
      <Text style={styles.copy}>{seasons.map(item => 'Tháng ' + item.month).join(' · ')}</Text>
      {[...new Set(seasons.map(item => item.note).filter(Boolean))].map(note => <Text key={note} style={styles.copy}>{note}</Text>)}
    </DetailSection>}
    {openingHours.length > 0 && <DetailSection title="Giờ mở cửa">
      {openingHours.map(item => <Text style={styles.copy} key={item.weekday + '-' + item.opensAt}>
        {weekdays[item.weekday - 1] ?? ''} · {item.opensAt.slice(0, 5)}–{item.closesAt.slice(0, 5)}{item.closesNextDay ? ' hôm sau' : ''}
      </Text>)}
    </DetailSection>}
    {relatedPlaces.length > 0 && <DetailSection title="Điểm đến cùng khu vực">
      <View style={styles.row}>{relatedPlaces.map(item => <View key={item.id} style={{ width: width < 650 ? '100%' : '30%' }}>
        <PlaceStory place={item} height={180} />
      </View>)}</View>
    </DetailSection>}
    {templates.length > 0 && <DetailSection title="Lịch trình mẫu liên quan">
      {templates.map(template => <TemplateStory key={template.id} template={template} photograph={false} />)}
    </DetailSection>}
    <View style={styles.row}>
      <Text style={styles.source}>Nguồn nội dung: TripMind</Text>
      <EditorialLink href="/photo-credits" label="Nguồn ảnh" />
    </View>
  </DetailLayout>
}

export function ExternalDetailPage() {
  const { provider, externalId } = useLocalSearchParams<{ provider: string; externalId: string }>()
  const data = useCatalogResource(useCallback((signal: AbortSignal) => externalPlaceService.details(provider, externalId, signal), [provider, externalId]))
  const { width } = useWindowDimensions()
  if (data.status !== 'ready') return <DetailLayout title="Địa điểm Geoapify">
    <CatalogMessage loading={data.status === 'loading'} message={data.status === 'loading' ? 'Đang tải chi tiết từ Geoapify…' : data.message}
      retry={data.status === 'error' && !data.missing ? data.retry : undefined} />
    <GeoapifyAttribution />
  </DetailLayout>
  const place = data.data
  const category = externalCategory(place.categories)
  const region = place.region === place.name ? null : place.region
  return <DetailLayout title={place.name} subtitle={[region, category, 'Geoapify'].filter(Boolean).join(' · ')}>
    <View style={styles.row}><TripPlaceAction place={{externalId}} />
      <FavoriteButton place={{externalId}} name={place.name} labeled /></View>
    <DestinationImage destination={{ id: externalId, name: place.name, region: region || place.region, country: place.address?.split(',').map(part => part.trim()).filter(Boolean).at(-1), latitude: place.latitude, longitude: place.longitude }}
      alt={`Ảnh ${place.name}`} style={{ width: '100%', height: width < 600 ? 240 : 380, borderRadius: 8 }} priority />
    <Location name={place.name} address={place.address} latitude={place.latitude} longitude={place.longitude} />
    {!!place.openingHours && <DetailSection title="Giờ mở cửa"><Text style={styles.copy}>{place.openingHours}</Text></DetailSection>}
    {!!(place.phone || place.website) && <DetailSection title="Liên hệ">
      {!!place.phone && <Text style={styles.copy} selectable>{place.phone}</Text>}
      {!!place.website && <OutsideLink href={place.website} label="Mở website" />}
    </DetailSection>}
    <GeoapifyAttribution place={place} />
  </DetailLayout>
}

const weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật']

export function externalCategory(categories: string[]) {
  const prefixes = [
    ['natural', 'Thiên nhiên'], ['leisure.park', 'Công viên'], ['museum', 'Bảo tàng'],
    ['heritage', 'Di sản'], ['tourism', 'Điểm tham quan'], ['entertainment', 'Giải trí'],
    ['catering', 'Ẩm thực'], ['accommodation', 'Lưu trú'],
  ]
  return prefixes.find(([id]) => categories.some(category => category === id || category.startsWith(id + '.')))?.[1]
}

function DetailLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return <ResponsiveContainer style={styles.page}>
    <EditorialLink href="/explore" label="Về Khám phá" />
    <EditorialHeading title={title} />
    {!!subtitle && <Text style={styles.source}>{subtitle}</Text>}
    {children}
  </ResponsiveContainer>
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.section}><Text accessibilityRole="header" style={styles.heading}>{title}</Text>{children}</View>
}

function Location({ marker, ...props }: {
  name: string; address: string | null; latitude: number | null; longitude: number | null; marker?: string
}) {
  return <DetailSection title="Vị trí">
    {marker && <Text style={styles.copy}>Mốc trên bản đồ · {marker}</Text>}
    <PlaceMap {...props} name={marker ?? props.name} />
    {marker && <GeoapifyAttribution />}
  </DetailSection>
}

function OutsideLink({ href, label }: { href: string; label: string }) {
  const url = href.startsWith('https://') ? href as `https://${string}` : href as `http://${string}`
  return <Link href={url} target="_blank" rel="noopener noreferrer" asChild>
    <Control accessibilityRole="link" style={styles.link}><Text style={styles.linkText}>{label}</Text>
      <AppIcon icon={ExternalLink} size={14} /></Control>
  </Link>
}

export function GeoapifyAttribution({ place }: { place?: Pick<ExternalPlace,'attribution'|'attributionUrl'> }) {
  return <View style={styles.row}>
    <Text style={styles.source}>Nguồn dữ liệu</Text>
    <OutsideLink href="https://www.geoapify.com/" label="Geoapify" />
    <OutsideLink href="https://www.openstreetmap.org/copyright" label="© OpenStreetMap contributors" />
    {!!place?.attribution && !/openstreetmap|geoapify/i.test(place.attribution) && (place.attributionUrl
      ? <OutsideLink href={place.attributionUrl} label={place.attribution} />
      : <Text style={styles.source}>{place.attribution}</Text>)}
  </View>
}

const styles = StyleSheet.create({
  page: { paddingVertical: space.xl, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  section: { gap: space.sm, paddingTop: space.md, borderTopWidth: 1, borderColor: colors.line },
  heading: { color: editorial.forest, fontWeight: fontWeight.heavy, fontSize: 23 },
  copy: { color: editorial.ink, fontSize: 16, lineHeight: 25, maxWidth: 860 },
  source: { color: editorial.ink, fontSize: 13, fontWeight: fontWeight.semibold },
  link: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, gap: space.xs, minHeight: 44, borderRadius: 8 },
  linkText: { color: editorial.forest, fontWeight: fontWeight.semibold, textDecorationLine: 'underline', flexShrink: 1 },
  placeholder: { height: 168, gap: space.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tint, borderRadius: 5 },
})
