import { Image } from 'expo-image'
import { Link, useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowUpRight, ChevronDown, Compass, MapPin, Search, X } from 'lucide-react-native'
import { useCallback, useEffect, useState } from 'react'
import { Keyboard, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { AppIcon, Control, ResponsiveContainer } from '../components/TripUI'
import { Text, TextInput } from '../components/Typography'
import { CatalogMessage, EditorialLink, PlaceStory } from '../features/catalog/EditorialUI'
import { useCatalogResource } from '../features/catalog/useCatalogResource'
import { GeoapifyAttribution } from '../features/catalog/PlaceDetails'
import { ExploreResultsMap } from '../features/maps/ExploreResultsMap'
import { destinationService, externalPlaceService, type ExternalPlace, type PlaceSearch } from '../services/catalog'
import { colors, editorial, fontWeight, space } from '../theme'

const bannerImage = require('../assets/catalog/trang-an.jpg')
const PAGE_SIZE = 9
const sortOptions = [
  { id: 'relevance', name: 'Phù hợp nhất' },
  { id: 'featured', name: 'Nổi bật' },
  { id: 'name', name: 'Tên A–Z' },
] as const

export function ExplorePage() {
  const router = useRouter()
  const { q } = useLocalSearchParams<{ q?: string }>()
  const term = typeof q === 'string' ? q.trim().slice(0, 120) : ''
  const [draft, setDraft] = useState(term)
  const [page, setPage] = useState(0)
  const [categoryId, setCategory] = useState<number>()
  const [regionId, setRegion] = useState<number>()
  const [month, setMonth] = useState<number>()
  const [sort, setSort] = useState<PlaceSearch['sort']>('relevance')
  const [expanded, setExpanded] = useState<'region' | 'month' | null>(null)
  const [suggestionsEnabled, setSuggestionsEnabled] = useState(false)
  const [suggestionTerm, setSuggestionTerm] = useState('')
  const [externalQuery, setExternalQuery] = useState<{ q: string; area?: string; category?: string } | null>(null)
  const [mapView, setMapView] = useState<'tripmind' | 'geoapify' | null>(null)
  const { width } = useWindowDimensions()
  const compact = width < 720
  const columns = width >= 1420 ? 4 : width >= 1024 ? 3 : width >= 620 ? 2 : 1

  useEffect(() => {
    setDraft(term)
    setPage(0)
    setExternalQuery(null)
  }, [term])
  useEffect(() => {
    if (!suggestionsEnabled || draft.trim().length < 3) return
    const timer = setTimeout(() => setSuggestionTerm(draft.trim()), 650)
    return () => clearTimeout(timer)
  }, [draft, suggestionsEnabled])

  const loadResults = useCallback((signal: AbortSignal) => destinationService.search({
    q: term, page, size: PAGE_SIZE, categoryId, regionId, month, sort,
  }, signal), [term, page, categoryId, regionId, month, sort])
  const result = useCatalogResource(loadResults)
  const filters = useCatalogResource(destinationService.filters)
  const metadata = filters.status === 'ready' ? filters.data : null
  const region = metadata?.regions.find(item => item.id === regionId)
  const category = metadata?.categories.find(item => item.id === categoryId)
  const loadExternal = useCallback((signal: AbortSignal) => externalPlaceService.search(externalQuery!, signal), [externalQuery])
  const external = useCatalogResource(externalQuery ? loadExternal : null)
  const loadSuggestions = useCallback((signal: AbortSignal) => externalPlaceService.autocomplete(suggestionTerm, signal), [suggestionTerm])
  const showingSuggestions = suggestionsEnabled && suggestionTerm.length >= 3 && suggestionTerm === draft.trim()
  const suggestions = useCatalogResource(showingSuggestions ? loadSuggestions : null)

  function search(value: string) {
    Keyboard.dismiss()
    setSuggestionsEnabled(false)
    setPage(0)
    setExternalQuery(null)
    setDraft(value.trim())
    router.setParams({ q: value.trim() })
  }

  function reset() {
    search('')
    setCategory(undefined)
    setRegion(undefined)
    setMonth(undefined)
    setSort('relevance')
    setExpanded(null)
  }

  function findExternal() {
    setSuggestionsEnabled(false)
    const q = draft.trim().length >= 2 ? draft.trim() : ''
    const code = category?.code
    const externalCategory = code && ['CULTURE', 'NATURE', 'ENTERTAINMENT', 'OTHER'].includes(code) ? code : undefined
    setExternalQuery({ q, area: region?.name, category: externalCategory })
  }

  return <ResponsiveContainer style={[styles.page, compact && styles.pageCompact]}>
    <View style={[styles.banner, compact && styles.bannerCompact]}>
      <View style={[styles.bannerCopy, compact && styles.bannerCopyCompact]}>
        <Text accessibilityRole="header" style={[styles.headline, { fontSize: width < 420 ? 34 : width < 850 ? 43 : 58 }]}>
          Khám phá những{'\n'}<Text style={styles.serif}>chân trời mới.</Text>
        </Text>
        <Text style={styles.copy}>Tìm điểm đến ở Việt Nam theo khu vực, sở thích và thời điểm bạn muốn đi.</Text>
        <EditorialLink href="/photo-credits" label="Nguồn ảnh Tràng An" />
      </View>
      <Image source={bannerImage} contentFit="cover" style={[styles.bannerImage, compact && styles.bannerImageCompact]}
        accessibilityLabel="Phong cảnh Tràng An, Ninh Bình" />
    </View>

    <View style={styles.tools}>
      <View style={[styles.search, width < 390 && styles.searchCompact]}>
        <View style={styles.field}>
          <AppIcon icon={Search} />
          <TextInput accessibilityLabel="Tìm điểm đến" placeholder="Bạn muốn khám phá nơi nào?" placeholderTextColor={colors.secondary}
            maxLength={120} value={draft} onChangeText={setDraft} autoCorrect={false} enterKeyHint="search" returnKeyType="search"
            onSubmitEditing={() => search(draft)} style={styles.input} />
          {!!draft && <Control accessibilityRole="button" accessibilityLabel="Xóa từ khóa" onPress={() => search('')} style={styles.clear}>
            <AppIcon icon={X} size={18} />
          </Control>}
        </View>
        <Control accessibilityRole="button" onPress={() => search(draft)} style={styles.action} hoveredStyle={styles.actionHover}>
          <Text style={styles.actionLabel}>Tìm kiếm</Text>
        </Control>
      </View>
      {draft.trim().length >= 3 && <Control accessibilityRole="button" accessibilityState={{ expanded: suggestionsEnabled }}
        onPress={() => { setSuggestionTerm(''); setSuggestionsEnabled(!suggestionsEnabled) }} style={styles.textButton}>
        <Text style={styles.small}>{suggestionsEnabled ? 'Ẩn gợi ý Geoapify' : 'Gợi ý từ Geoapify'}</Text>
      </Control>}
      {suggestionsEnabled && draft.trim().length >= 3 && <View style={styles.suggestions}>
        {(!showingSuggestions || suggestions.status === 'loading') && <CatalogMessage loading message="Đang tìm gợi ý…" />}
        {showingSuggestions && suggestions.status === 'error' && <CatalogMessage message={suggestions.message} retry={suggestions.retry} />}
        {showingSuggestions && suggestions.status === 'ready' && (
          suggestions.data.length ? suggestions.data.map(place =>
            <ExploreChip key={place.externalId} label={place.address ?? place.name} onPress={() => search(place.name)} />)
            : <Text style={styles.copy}>Chưa có gợi ý phù hợp.</Text>
        )}
        <GeoapifyAttribution />
      </View>}
      <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <ExploreChip label="Tất cả danh mục" active={categoryId === undefined} onPress={() => { setCategory(undefined); setPage(0); setExternalQuery(null) }} />
        {metadata?.categories.map(item => <ExploreChip key={item.id} label={item.name} active={item.id === categoryId}
          onPress={() => { setCategory(item.id); setPage(0); setExternalQuery(null) }} />)}
      </ScrollView>
      {filters.status === 'error' && <CatalogMessage message="Chưa tải được danh mục và khu vực." retry={filters.retry} />}
      <View style={styles.filterRow}>
        <ExploreChip label={region?.name ?? 'Khu vực'} expanded={expanded === 'region'}
          onPress={() => setExpanded(expanded === 'region' ? null : 'region')} />
        <ExploreChip label={month ? 'Tháng ' + month : 'Tháng du lịch'} expanded={expanded === 'month'}
          onPress={() => setExpanded(expanded === 'month' ? null : 'month')} />
        {(!!term || !!categoryId || !!regionId || !!month || sort !== 'relevance') &&
          <Control accessibilityRole="button" onPress={reset} style={styles.textButton}><Text style={styles.small}>Xóa bộ lọc</Text></Control>}
      </View>
      {expanded === 'region' && <View style={styles.filterRow}>
        <ExploreChip label="Mọi khu vực" active={!regionId}
          onPress={() => { setRegion(undefined); setExpanded(null); setPage(0); setExternalQuery(null) }} />
        {metadata?.regions.map(item => <ExploreChip key={item.id} label={item.name} active={item.id === regionId}
          onPress={() => { setRegion(item.id); setExpanded(null); setPage(0); setExternalQuery(null) }} />)}
      </View>}
      {expanded === 'month' && <View style={styles.filterRow}>
        <ExploreChip label="Mọi tháng" active={!month} onPress={() => { setMonth(undefined); setExpanded(null); setPage(0) }} />
        {Array.from({ length: 12 }, (_, index) => index + 1).map(value => <ExploreChip key={value} label={'Tháng ' + value}
          active={month === value} onPress={() => { setMonth(value); setExpanded(null); setPage(0) }} />)}
      </View>}
    </View>

    <View style={styles.results}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionText}>
          <Text accessibilityRole="header" style={styles.heading}>Điểm đến TripMind</Text>
          {result.status === 'ready' && <Text accessibilityLiveRegion="polite" style={styles.copy}>
            {result.data.totalElements} điểm đến{term ? ' cho “' + term + '”' : ''}
          </Text>}
        </View>
        <View style={styles.filterRow} accessibilityLabel="Sắp xếp">
          {sortOptions.map(option => <ExploreChip key={option.id} label={option.name} active={sort === option.id}
            onPress={() => { setSort(option.id); setPage(0) }} />)}
        </View>
      </View>
      {result.status === 'loading' && <CatalogMessage message="Đang tìm điểm đến…" loading />}
      {result.status === 'error' && <CatalogMessage message={result.message} retry={result.retry} />}
      {result.status === 'ready' && result.data.items.length > 0 && <View style={styles.filterRow}>
        <ExploreChip label="Danh sách TripMind" active={mapView !== 'tripmind'} onPress={() => setMapView(null)} />
        <ExploreChip label="Bản đồ TripMind" active={mapView === 'tripmind'} onPress={() => setMapView('tripmind')} />
      </View>}
      {result.status === 'ready' && (result.data.items.length > 0 ? mapView === 'tripmind'
        ? <ExploreResultsMap places={result.data.items} />
        : <View style={styles.grid}>
        {result.data.items.map((place, index) => <View key={place.id} style={{ width: (100 / columns) + '%' as `${number}%`, padding: 7 }}>
          <PlaceStory place={place} height={columns === 1 ? 228 : 212} priority={index < columns} />
        </View>)}
      </View> : <CatalogMessage message="Chưa tìm thấy điểm đến phù hợp. Hãy đổi từ khóa hoặc xóa bộ lọc." />)}
      {result.status === 'ready' && result.data.totalPages > 1 && <View style={styles.filterRow}>
        {page > 0 && <ExploreChip label="Trang trước" onPress={() => setPage(page - 1)} />}
        <Text style={styles.copy}>Trang {page + 1} / {result.data.totalPages}</Text>
        {page + 1 < result.data.totalPages && <ExploreChip label="Trang sau" onPress={() => setPage(page + 1)} />}
      </View>}
    </View>

    <View style={styles.external}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionText}>
          <Text accessibilityRole="header" style={styles.heading}>Tìm thêm địa điểm</Text>
          <Text style={styles.copy}>Tìm theo tên hoặc khám phá địa điểm quanh khu vực đã chọn với Geoapify.</Text>
        </View>
        <Control accessibilityRole="button" accessibilityState={{ disabled: draft.trim().length < 2 && !region }}
          disabled={draft.trim().length < 2 && !region}
          onPress={findExternal} style={[styles.action, draft.trim().length < 2 && !region && styles.inactive]} hoveredStyle={styles.actionHover}>
          <AppIcon icon={Compass} color={editorial.ivory} size={17} />
          <Text style={styles.actionLabel}>Tìm với Geoapify</Text>
        </Control>
      </View>
      {!!externalQuery && <>
        {!!month && <Text style={styles.copy}>Bộ lọc tháng chỉ áp dụng cho danh mục TripMind.</Text>}
        {external.status === 'loading' && <CatalogMessage loading message="Đang tìm thêm địa điểm…" />}
        {external.status === 'error' && <CatalogMessage message={external.message} retry={external.retry} />}
        {external.status === 'ready' && external.data.length > 0 && <View style={styles.filterRow}>
          <ExploreChip label="Danh sách Geoapify" active={mapView !== 'geoapify'} onPress={() => setMapView(null)} />
          <ExploreChip label="Bản đồ Geoapify" active={mapView === 'geoapify'} onPress={() => setMapView('geoapify')} />
        </View>}
        {external.status === 'ready' && (external.data.length ? mapView === 'geoapify'
          ? <ExploreResultsMap places={external.data} />
          : <View style={styles.grid}>
          {external.data.map(place => <View key={place.externalId} style={{ width: (100 / Math.min(columns, 3)) + '%' as `${number}%`, padding: 7 }}>
            <ExternalCard place={place} />
          </View>)}
        </View> : <CatalogMessage message="Geoapify chưa tìm thấy địa điểm phù hợp." />)}
        <GeoapifyAttribution />
      </>}
    </View>
  </ResponsiveContainer>
}

function ExploreChip({ label, active, expanded, onPress }: { label: string; active?: boolean; expanded?: boolean; onPress: () => void }) {
  return <Control accessibilityRole="button" accessibilityState={{ selected: active, expanded }}
    onPress={onPress} style={[styles.chip, active && styles.chipActive]} hoveredStyle={active ? styles.actionHover : styles.chipHover}>
    <Text style={[styles.small, active && styles.actionLabel]}>{label}</Text>
    {expanded !== undefined && <AppIcon icon={ChevronDown} size={15} />}
  </Control>
}

function ExternalCard({ place }: { place: ExternalPlace }) {
  return <Link href={{ pathname: '/destinations/external/[provider]/[externalId]', params: { provider: place.provider, externalId: place.externalId } }} asChild>
    <Control accessibilityRole="link" accessibilityLabel={'Xem ' + place.name} style={styles.externalCard}>
      <View style={styles.placeholder}><AppIcon icon={MapPin} size={28} /><Text style={styles.small}>Chưa có ảnh</Text></View>
      <View style={styles.externalCopy}>
        <Text style={styles.small}>Geoapify{place.region && place.region !== place.name ? ' · ' + place.region : ''}</Text>
        <View style={styles.externalTitleRow}><Text style={styles.externalTitle}>{place.name}</Text><AppIcon icon={ArrowUpRight} size={18} /></View>
        {!!place.address && <Text style={styles.copy}>{place.address}</Text>}
      </View>
    </Control>
  </Link>
}

const styles = StyleSheet.create({
  page: { paddingVertical: space.xl, gap: space.xl },
  pageCompact: { paddingVertical: space.lg, gap: space.lg },
  banner: { flexDirection: 'row', backgroundColor: colors.tint, overflow: 'hidden', minHeight: 276, borderRadius: 5 },
  bannerCompact: { flexDirection: 'column' },
  bannerCopy: { flex: 1, justifyContent: 'center', minWidth: 0, padding: space.lg, gap: space.md },
  bannerCopyCompact: { padding: space.md, gap: space.sm },
  bannerImage: { width: '43%', minHeight: 276 },
  bannerImageCompact: { width: '100%', minHeight: 0, height: 138 },
  headline: { color: editorial.forest, fontWeight: fontWeight.heavy, letterSpacing: -0.9 },
  serif: { fontStyle: 'italic', fontWeight: '400' },
  copy: { color: editorial.ink, fontSize: 14, lineHeight: 22, flexShrink: 1 },
  small: { color: editorial.forest, fontSize: 13, fontWeight: fontWeight.semibold, flexShrink: 1 },
  tools: { gap: space.sm },
  search: { flexDirection: 'row', alignItems: 'stretch', maxWidth: 850, gap: space.sm },
  searchCompact: { flexDirection: 'column' },
  field: { flex: 1, minWidth: 0, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: space.sm,
    borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: space.sm, backgroundColor: colors.paper },
  input: { color: editorial.forest, fontSize: 15, flex: 1, minWidth: 0, minHeight: 47 },
  action: { minHeight: 46, borderRadius: 9, paddingHorizontal: space.md, justifyContent: 'center', alignItems: 'center',
    flexDirection: 'row', gap: space.sm, backgroundColor: editorial.forest },
  actionHover: { backgroundColor: colors.hover },
  actionLabel: { color: editorial.ivory, fontWeight: fontWeight.bold, fontSize: 13 },
  inactive: { backgroundColor: colors.mid },
  clear: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  textButton: { alignSelf: 'flex-start', paddingHorizontal: space.sm, minHeight: 44, justifyContent: 'center', borderRadius: 6 },
  suggestions: { gap: space.xs, padding: space.sm, maxWidth: 850, borderRadius: 8, backgroundColor: colors.paper },
  chips: { gap: space.sm, paddingVertical: 4, paddingHorizontal: 3 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  chip: { paddingHorizontal: 15, paddingVertical: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row', gap: space.xs, borderRadius: 40, borderColor: colors.line, borderWidth: 1 },
  chipActive: { backgroundColor: editorial.forest, borderColor: editorial.forest },
  chipHover: { backgroundColor: colors.tint },
  results: { gap: space.md },
  sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  sectionText: { flexShrink: 1, gap: space.xs },
  heading: { color: editorial.forest, fontWeight: fontWeight.heavy, fontSize: 26 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -7 },
  external: { gap: space.md, backgroundColor: colors.tint, padding: space.md, borderRadius: 8 },
  externalCard: { borderRadius: 5, backgroundColor: editorial.ivory, overflow: 'hidden' },
  placeholder: { height: 118, gap: space.xs, backgroundColor: editorial.sand, alignItems: 'center', justifyContent: 'center' },
  externalCopy: { padding: space.sm, gap: space.xs },
  externalTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  externalTitle: { color: editorial.forest, fontSize: 19, fontWeight: fontWeight.heavy, flexShrink: 1 },
})
