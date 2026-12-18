import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { Link } from 'expo-router'
import { ArrowUpRight, Clock3, ExternalLink, MapPin, Search } from 'lucide-react-native'
import { useCallback, useState } from 'react'
import { Keyboard, StyleSheet, View, useWindowDimensions } from 'react-native'
import { AppIcon, Control, ResponsiveContainer } from '../../components/TripUI'
import { Text, TextInput, brandFont, useBrandFonts } from '../../components/Typography'
import { CatalogMessage, EditorialLink } from './EditorialUI'
import { GeoapifyAttribution } from './PlaceDetails'
import { useCatalogResource } from './useCatalogResource'
import { externalPlaceService, type ExternalPlace } from '../../services/catalog'
import { colors, editorial, fontWeight, space } from '../../theme'

const placeHero = require('../../assets/catalog/trang-an.jpg')

type FinderKind = 'HOTEL' | 'FOOD'

export function LocalPlaceFinder({ kind }: { kind: FinderKind }) {
  const { width } = useWindowDimensions()
  const compact = width < 680
  const fontsReady = useBrandFonts()
  const [draft, setDraft] = useState('')
  const [submitted, setSubmitted] = useState('')
  const title = kind === 'HOTEL' ? 'Khách sạn quanh điểm đến' : 'Hương vị quanh bạn'
  const intro = kind === 'HOTEL'
    ? 'Tìm nơi lưu trú trong khu vực bạn sắp ghé. TripMind hiển thị thông tin có từ nguồn địa điểm; giá và phòng trống cần xác nhận trực tiếp với cơ sở.'
    : 'Khám phá nhà hàng quanh thành phố bạn chọn, kèm địa chỉ, giờ mở cửa và liên kết liên hệ khi nguồn có cung cấp.'
  const load = useCallback((signal: AbortSignal) => externalPlaceService.search({ q: '', area: submitted, category: kind }, signal), [kind, submitted])
  const results = useCatalogResource(submitted.length >= 2 ? load : null)

  const submit = () => {
    Keyboard.dismiss()
    const area = draft.trim().slice(0, 120)
    if (area.length >= 2) setSubmitted(area)
  }

  return <View style={styles.page}>
    <View style={[styles.hero, compact && styles.heroCompact]}>
      <Image source={placeHero} contentFit="cover" accessibilityLabel="Phong cảnh Tràng An, Ninh Bình" style={StyleSheet.absoluteFill} />
      <LinearGradient pointerEvents="none" colors={['#102B3580', '#102B3529', '#102B35B8']} locations={[0, 0.46, 1]}
        start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
      <ResponsiveContainer style={styles.heroInner}>
        <Text style={styles.eyebrow}>{kind === 'HOTEL' ? 'STAY · GEOAPIFY' : 'FOOD · GEOAPIFY'}</Text>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: compact ? 38 : 62, fontFamily: fontsReady ? brandFont.display : undefined }]}>{title}</Text>
        <Text style={styles.heroCopy}>{intro}</Text>
        <EditorialLink href="/photo-credits" label="Nguồn ảnh Tràng An" light />
      </ResponsiveContainer>
    </View>
    <ResponsiveContainer style={styles.content}>
      <View style={[styles.search, compact && styles.searchCompact]}>
        <View style={styles.inputWrap}>
          <AppIcon icon={MapPin} color={editorial.green} size={20} />
          <TextInput accessibilityLabel="Thành phố hoặc khu vực" placeholder="Ví dụ: Tokyo, Nhật Bản"
            placeholderTextColor={colors.secondary} value={draft} onChangeText={setDraft} maxLength={120}
            autoCorrect={false} enterKeyHint="search" returnKeyType="search" onSubmitEditing={submit} style={styles.input} />
        </View>
        <Control accessibilityRole="button" onPress={submit} disabled={draft.trim().length < 2}
          style={[styles.searchButton, draft.trim().length < 2 && styles.disabled]} hoveredStyle={styles.searchHover}>
          <AppIcon icon={Search} color="#FFFFFF" size={17} /><Text style={styles.searchLabel}>Tìm {kind === 'HOTEL' ? 'khách sạn' : 'nhà hàng'}</Text>
        </Control>
      </View>
      <Text style={styles.disclaimer}>Kết quả được lấy theo yêu cầu tìm kiếm. TripMind không hiển thị mức giá hoặc tình trạng đặt chỗ khi nguồn không cung cấp.</Text>
      {submitted.length < 2
        ? <View style={styles.hint}><AppIcon icon={MapPin} color={editorial.green} /><Text style={styles.body}>Nhập tên thành phố hoặc khu vực rồi bấm Tìm kiếm để xem kết quả.</Text></View>
        : <>
          <View style={styles.resultHeading}>
            <View><Text accessibilityRole="header" style={styles.resultTitle}>{kind === 'HOTEL' ? 'Nơi lưu trú' : 'Nhà hàng'} gần {submitted}</Text>
              {results.status === 'ready' && <Text style={styles.body}>{results.data.length} kết quả từ Geoapify</Text>}</View>
            <Control accessibilityRole="button" onPress={results.retry} style={styles.retry}><Text style={styles.retryText}>Tìm lại</Text></Control>
          </View>
          {results.status === 'loading' && <CatalogMessage loading message="Đang tìm địa điểm quanh khu vực…" />}
          {results.status === 'error' && <CatalogMessage message={results.message} retry={results.retry} />}
          {results.status === 'ready' && (results.data.length
            ? <View style={styles.grid}>{results.data.map(place => <PlaceResult key={place.externalId} place={place} />)}</View>
            : <CatalogMessage message="Chưa tìm thấy kết quả cho khu vực này. Hãy thử tên thành phố hoặc quận khác." />)}
          <GeoapifyAttribution />
        </>}
    </ResponsiveContainer>
  </View>
}

function PlaceResult({ place }: { place: ExternalPlace }) {
  const website = place.website?.startsWith('https://') ? place.website as `https://${string}`
    : place.website?.startsWith('http://') ? place.website as `http://${string}` : undefined
  return <View style={styles.card}>
    <View style={styles.cardTop}>
      <View style={styles.pin}><AppIcon icon={MapPin} color={editorial.green} size={18} /></View>
      <View style={styles.cardCopy}>
        <Text accessibilityRole="header" style={styles.cardTitle}>{place.name}</Text>
        {!!place.region && <Text style={styles.meta}>{place.region}</Text>}
      </View>
    </View>
    {!!place.address && <Text style={styles.body}>{place.address}</Text>}
    {!!place.openingHours && <View style={styles.detailRow}><AppIcon icon={Clock3} color={editorial.green} size={15} /><Text style={styles.detailText}>{place.openingHours}</Text></View>}
    <View style={styles.actions}>
      <FavoriteButton place={{ externalId: place.externalId }} name={place.name} />
      <Link href={{ pathname: '/destinations/external/[provider]/[externalId]', params: { provider: place.provider, externalId: place.externalId } }} asChild>
        <Control accessibilityRole="link" style={styles.detailButton} hoveredStyle={styles.detailHover}>
          <Text style={styles.detailButtonText}>Xem chi tiết</Text><AppIcon icon={ArrowUpRight} size={16} color={editorial.forest} />
        </Control>
      </Link>
      {!!website && <Link href={website} target="_blank" rel="noopener noreferrer" asChild>
        <Control accessibilityRole="link" style={styles.detailButton} hoveredStyle={styles.detailHover}>
          <Text style={styles.detailButtonText}>Website</Text><AppIcon icon={ExternalLink} size={14} color={editorial.forest} />
        </Control>
      </Link>}
    </View>
  </View>
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: editorial.ivory },
  hero: { minHeight: 400, position: 'relative', justifyContent: 'center', overflow: 'hidden', backgroundColor: editorial.forest },
  heroCompact: { minHeight: 340 },
  heroInner: { flex: 1, justifyContent: 'center', paddingVertical: 62, gap: space.md },
  eyebrow: { color: colors.accent, letterSpacing: 2, fontSize: 12, fontWeight: fontWeight.bold },
  title: { maxWidth: 860, color: '#FFFFFF', fontWeight: fontWeight.heavy },
  heroCopy: { maxWidth: 720, color: '#FFFFFFE8', fontSize: 16, lineHeight: 25 },
  content: { paddingTop: space.xl, paddingBottom: space.xxl, gap: space.md },
  search: { flexDirection: 'row', gap: space.sm, alignItems: 'stretch', maxWidth: 900 },
  searchCompact: { flexDirection: 'column' },
  inputWrap: { flex: 1, minWidth: 0, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.sm,
    paddingHorizontal: space.md, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  input: { flex: 1, minWidth: 0, minHeight: 50, color: editorial.forest, fontSize: 16 },
  searchButton: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs,
    paddingHorizontal: space.md, borderRadius: 11, backgroundColor: editorial.forest },
  searchHover: { backgroundColor: editorial.green },
  disabled: { opacity: 0.5 },
  searchLabel: { color: '#FFFFFF', fontWeight: fontWeight.bold },
  disclaimer: { color: editorial.ink, fontSize: 13, lineHeight: 20, maxWidth: 900 },
  hint: { minHeight: 100, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md,
    borderRadius: 12, backgroundColor: colors.tint },
  body: { color: editorial.ink, fontSize: 14, lineHeight: 22 },
  resultHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, marginTop: space.sm },
  resultTitle: { color: editorial.forest, fontSize: 24, fontWeight: fontWeight.heavy },
  retry: { minHeight: 42, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 24, borderWidth: 1, borderColor: editorial.sage },
  retryText: { color: editorial.forest, fontWeight: fontWeight.bold },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  card: { flexGrow: 1, flexBasis: 280, maxWidth: 480, minWidth: 260, gap: space.sm, padding: space.md,
    backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: 14 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  pin: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.tint },
  cardCopy: { flex: 1, minWidth: 0, gap: 4 },
  cardTitle: { color: editorial.forest, fontSize: 18, lineHeight: 23, fontWeight: fontWeight.bold },
  meta: { color: editorial.green, fontSize: 12, fontWeight: fontWeight.semibold },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  detailText: { flex: 1, color: editorial.ink, fontSize: 13, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: 'auto', paddingTop: space.xs },
  detailButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.sm, borderRadius: 22, borderWidth: 1, borderColor: colors.line },
  detailHover: { backgroundColor: colors.tint },
  detailButtonText: { color: editorial.forest, fontWeight: fontWeight.semibold, fontSize: 13 },
})
import { FavoriteButton } from './Favorites'
