import { Text, brandFont, useBrandFonts } from '../../components/Typography'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { Link, useRouter } from 'expo-router'
import { ArrowDown, CalendarDays, CloudSun, Compass, Hotel, MapPin, Route, Sparkles, Utensils } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Platform, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppIcon, Control, ResponsiveContainer, SearchBar } from '../../components/TripUI'
import { useSession } from '../../features/auth/useSession'
import { CatalogMessage, EditorialHeading, EditorialLink, EditorialPhoto, PlaceStory, TemplateStory } from '../../features/catalog/EditorialUI'
import { useCatalogResource } from '../../features/catalog/useCatalogResource'
import { destinationService, tripTemplateService, recommendationService, type Place } from '../../services/catalog'
import { breakpoints, editorial, fontWeight, homeTabHeight, space } from '../../theme'

const wideHero = require('../../assets/ha-giang-editorial.jpg')
const mobileHero = require('../../assets/ha-giang-editorial-mobile.jpg')
const plannerImage = require('../../assets/trang-an-hero.jpg')

const actions = [
  { route: '/explore', title: 'Khám phá địa điểm', icon: Compass },
  { route: '/ai-planner', title: 'Lập lịch trình AI', icon: Sparkles },
  { route: '/trips/create', title: 'Tạo chuyến du lịch', icon: CalendarDays },
  { route: '/weather', title: 'Xem thời tiết', icon: CloudSun },
  { route: '/hotels', title: 'Tìm khách sạn', icon: Hotel },
  { route: '/restaurants', title: 'Tìm nhà hàng', icon: Utensils },
] as const
const months = Array.from({ length: 12 }, (_, i) => i + 1)
const vietnamMonth = () => Number(new Intl.DateTimeFormat('en-US', { month: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()))

function Hero() {
  const { width, height } = useWindowDimensions()
  const { top, bottom } = useSafeAreaInsets()
  const compact = width < 640
  const hasTabs = Platform.OS !== 'web' || width < breakpoints.desktop
  const portrait = width / height < 0.86
  const fontsReady = useBrandFonts()
  const opacity = useRef(new Animated.Value(1)).current
  const viewportHeight = height - (hasTabs ? homeTabHeight + bottom : 0)
  const headingSize = compact ? Math.min(69, Math.max(38, width * 0.142)) : Math.min(132, width * 0.075, height * 0.156)
  const italicSize = headingSize * 1.04

  useEffect(() => {
    let active = true
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!active || reduced) return
      opacity.setValue(0.86)
      Animated.timing(opacity, { toValue: 1, duration: 260, useNativeDriver: Platform.OS !== 'web' }).start()
    }).catch(() => undefined)
    return () => { active = false; opacity.stopAnimation() }
  }, [opacity])

  return <View testID="home-hero" style={[styles.hero, { minHeight: Math.max(viewportHeight, compact ? 510 : 460) }]}>
    <Image source={portrait ? mobileHero : wideHero} contentFit="cover"
      contentPosition={portrait ? 'bottom' : 'center'} priority="high" accessible={false} style={StyleSheet.absoluteFill} />
    <LinearGradient pointerEvents="none" colors={portrait ? ['#F6F4ED38', '#F6F4ED00'] : ['#F6F4ED36', '#F6F4ED00']}
      start={{ x: 0, y: 0 }} end={{ x: portrait ? 0 : 0.65, y: portrait ? 0.66 : 0 }} style={StyleSheet.absoluteFill} />
    <Animated.View style={[styles.heroCopy, {
      opacity, paddingTop: top + (compact ? 87 : 106),
      paddingBottom: compact ? 105 : 70,
      paddingHorizontal: compact ? 22 : width * 0.068,
      justifyContent: compact || portrait ? 'flex-start' : 'center',
    }]}>
      <View>
        <Text accessibilityRole="header" accessibilityLabel="Đi xa hơn. Trải nghiệm nhiều hơn."
          style={[styles.heroTitle, { fontSize: headingSize, lineHeight: headingSize * 1.13, letterSpacing: -headingSize * 0.05,
            fontFamily: fontsReady ? brandFont.display : undefined, fontWeight: fontsReady ? 'normal' : fontWeight.heavy }]}>
          Đi xa hơn.{'\n'}
          <Text style={{ fontFamily: fontsReady ? brandFont.serif : Platform.OS === 'android' ? 'serif' : 'Georgia',
            fontStyle: fontsReady ? 'normal' : 'italic', fontSize: italicSize, letterSpacing: -italicSize * 0.048 }}>Trải nghiệm{'\n'}nhiều hơn.</Text>
        </Text>
      </View>
      <Text style={[styles.heroSubtitle, compact && styles.heroSubtitleCompact]}>Mỗi hành trình là một câu chuyện của riêng bạn.</Text>
      <View style={styles.heroActions}>
        <EditorialLink href="/explore" label="Khám phá ngay" filled />
        <EditorialLink href="/ai-planner" label="Lập lịch trình AI" />
      </View>
    </Animated.View>
    <Text style={styles.heroCaption}>Hà Giang · Ảnh minh họa AI</Text>
  </View>
}

export default function HomePage() {
  const router = useRouter()
  const { width } = useWindowDimensions()
  const wide = width >= 840
  const { profile } = useSession()
  const [selectedMonth, setSelectedMonth] = useState(vietnamMonth)
  const featuredResource = useCatalogResource(destinationService.featured)
  const templatesResource = useCatalogResource(tripTemplateService.curated)
  const suggestedResource = useCatalogResource(destinationService.suggested)
  const loadSeason = useCallback((signal: AbortSignal) => destinationService.seasonal(selectedMonth, signal), [selectedMonth])
  const season = useCatalogResource(loadSeason)
  const accountId = profile?.id
  const loadRecommendations = useCallback((signal: AbortSignal) => {
    if (!accountId) throw new Error('No active account')
    return recommendationService.personalized(signal)
  }, [accountId, profile?.interestIds.join(',')])
  const rec = useCatalogResource(accountId ? loadRecommendations : null)
  const suggested = suggestedResource.status === 'ready' ? suggestedResource.data : []
  const genericRecommendations = suggested.length > 3 ? suggested.slice(3) : suggested
  const recommended = rec.status === 'ready' ? rec.data.places : genericRecommendations
  const seasonal = season.status === 'ready' ? season.data : undefined
  const seasonalLead = seasonal?.[0]
  const featured = featuredResource.status === 'ready' ? featuredResource.data : []
  const templates = templatesResource.status === 'ready' ? templatesResource.data : []

  return <View style={styles.page}>
    <Hero />
    <Band styleName="intro">
      <View style={styles.startHead}>
        <View style={styles.startTitle}><AppIcon icon={ArrowDown} size={20} /><Text style={styles.smallLabel}>Bắt đầu lên kế hoạch</Text></View>
        <SearchBar compact={width < 600} onSearch={term => router.push({ pathname: '/explore', params: term ? { q: term } : {} })} />
      </View>
      <View style={styles.actions}>
        {actions.map(({ route, icon, title }) => <Link key={route} href={route} asChild>
          <Control accessibilityRole="link" style={styles.quick} hoveredStyle={styles.quickHover}>
            <AppIcon icon={icon} size={21} color={editorial.forest} />
            <Text style={styles.quickLabel}>{title}</Text>
          </Control>
        </Link>)}
      </View>
    </Band>

    <Band>
      <EditorialHeading title="Điểm đến nổi bật"><EditorialLink href="/explore" label="Xem tất cả điểm đến" /></EditorialHeading>
      {featured?.length ? <View style={[styles.featureGrid, wide && styles.twoUp]}>
        <View style={styles.featureLead}><PlaceStory place={featured[0]} height={wide ? 450 : 280} /></View>
        {featured.length > 1 && <View style={styles.featureAside}>
          {featured.slice(1,3).map(place => <PlaceStory key={place.id} place={place} height={wide ? 162 : 225} />)}
        </View>}
      </View> : <SectionStatus resource={featuredResource} empty="Chưa có điểm đến nổi bật được công bố." />}
    </Band>

    <View style={styles.seasonBand}>
      <Band>
        <EditorialHeading title="Mùa nào nên đi đâu?" />
        <Text style={styles.copy}>Chọn tháng để xem gợi ý dựa trên đặc điểm theo mùa của từng vùng.</Text>
        <View accessibilityLabel="Chọn tháng du lịch" style={styles.months}>
          {months.map(month => <Control key={month} accessibilityRole="button" accessibilityLabel={`Tháng ${month}`}
            aria-pressed={month === selectedMonth}
            accessibilityState={{ selected: month === selectedMonth }} onPress={() => setSelectedMonth(month)}
            style={[styles.monthButton, month === selectedMonth && styles.monthActive]} hoveredStyle={month === selectedMonth ? styles.monthActive : styles.quickHover}>
            <Text style={[styles.monthText, month === selectedMonth && styles.monthTextActive]}>{month}</Text>
          </Control>)}
        </View>
        <Text accessibilityLiveRegion="polite" aria-atomic style={styles.smallLabel}>
          {seasonal?.length ? `${seasonal.length} gợi ý cho tháng ${selectedMonth}` : ''}
        </Text>
        {seasonalLead ? <View style={[styles.seasonLayout, wide && styles.twoUp]}>
          <View style={styles.featureLead}><EditorialPhoto url={seasonalLead.imageUrl} alt={seasonalLead.imageAlt} height={wide ? 360 : 230} featured /></View>
          <View style={styles.seasonText}>
            <Text style={styles.smallLabel}>{seasonalLead.region} · Tháng {selectedMonth}</Text>
            <Text accessibilityRole="header" style={styles.subTitle}>{seasonalLead.name}</Text>
            <Text style={styles.copy}>{seasonalLead.seasonalNote || seasonalLead.description || 'Xem thông tin điểm đến.'}</Text>
            <EditorialLink href={{ pathname: '/destinations/[slug]', params: { slug: seasonalLead.slug } }} label="Xem điểm đến" />
          </View>
        </View> : <SectionStatus resource={season} empty={`Chưa có gợi ý công khai cho tháng ${selectedMonth}.`} />}
        {!!seasonal && seasonal.length > 1 && <PlaceStrip places={seasonal.slice(1)} />}
      </Band>
    </View>

    <Band>
      <EditorialHeading title="Điểm đến đề xuất" />
      {suggested.length ? <PlaceStrip places={suggested.slice(0, 3)} />
        : <SectionStatus resource={suggestedResource} empty="Chưa có điểm đến công khai." />}
    </Band>

    <Band>
      <EditorialHeading title="Lịch trình được chọn lọc"><EditorialLink href="/itinerary-templates" label="Xem các lịch trình" /></EditorialHeading>
      {templates?.length ? <View style={[styles.featureGrid, wide && styles.twoUp]}>
        <View style={styles.featureLead}><TemplateStory template={templates[0]} coverHeight={wide ? 410 : 220} /></View>
        {templates.length > 1 && <View style={styles.featureAside}>
          {templates.slice(1,5).map(template => <TemplateStory key={template.id} template={template} photograph={false} />)}
        </View>}
      </View> : <SectionStatus resource={templatesResource} empty="Chưa có lịch trình mẫu được công bố." />}
    </Band>

    <Band>
      <EditorialHeading title={rec.status === 'ready' && rec.data.personalized ? 'Theo sở thích của bạn' : 'Gợi ý từ TripMind'}>
        {profile && <EditorialLink href="/profile/edit" label="Cập nhật sở thích" />}
      </EditorialHeading>
      {accountId && rec.status === 'error' && !!recommended.length && <CatalogMessage message={rec.message} retry={rec.retry} />}
      {recommended.length ? <PlaceStrip places={recommended.slice(0, 2)} />
        : <SectionStatus resource={accountId ? rec : suggestedResource} empty="Gợi ý sẽ xuất hiện khi có thêm điểm đến." />}
    </Band>

    <View style={styles.plannerOuter}>
      <ResponsiveContainer style={[styles.planner, wide && styles.twoUp]}>
        <View style={styles.plannerCopy}>
          <Text style={[styles.smallLabel, styles.onDark]}>AI Trip Planner · Đang phát triển</Text>
          <Text accessibilityRole="header" style={styles.plannerTitle}>Một hành trình vừa vặn với bạn.</Text>
          <Text style={[styles.copy, styles.onDark]}>Chuẩn bị điểm đến, sắp xếp thời gian tham quan và giữ mọi phần của chuyến đi ở cùng một nơi.</Text>
          <EditorialLink href="/ai-planner" label="Tìm hiểu AI Trip Planner" light />
        </View>
        <View style={styles.plannerPhoto}>
          <Image source={plannerImage} contentFit="cover" style={StyleSheet.absoluteFill} priority="low" accessible={false} />
          <Text style={styles.plannerCaption}>Tràng An · Ảnh minh họa AI</Text>
        </View>
      </ResponsiveContainer>
    </View>

    <Band>
      <EditorialHeading title="Cùng TripMind chuẩn bị chuyến đi" />
      <View style={[styles.utilities, wide && styles.twoUp]}>
        {[
          { icon: MapPin, title: 'Tìm cảm hứng', label: 'Mở Khám phá', route: '/explore' },
          { icon: Route, title: 'Tham khảo lịch trình', label: 'Xem lịch trình mẫu', route: '/itinerary-templates' },
          { icon: CalendarDays, title: 'Quản lý chuyến đi', label: 'Mở chuyến đi của tôi', route: '/trips' },
        ].map(({ icon, title, label, route }) => <View key={route} style={styles.utility}>
          <AppIcon icon={icon} size={24} />
          <Text style={styles.utilityTitle}>{title}</Text>
          <EditorialLink href={route} label={label} />
        </View>)}
      </View>
    </Band>
  </View>
}

function Band({ children, styleName }: { children: ReactNode; styleName?: 'intro' }) {
  return <ResponsiveContainer style={[styles.band, styleName === 'intro' && styles.intro]}>{children}</ResponsiveContainer>
}

function SectionStatus({ resource, empty }: { resource: ReturnType<typeof useCatalogResource<unknown>>; empty: string }) {
  if (resource.status === 'loading') return <View style={styles.sectionSkeleton}>
    <View style={styles.skeletonMedia} />
    <CatalogMessage message="Đang tải danh mục…" loading />
  </View>
  if (resource.status === 'error') return <CatalogMessage message={resource.message} retry={resource.retry} />
  return <CatalogMessage message={empty} />
}

function PlaceStrip({ places }: { places: Place[] }) {
  const { width } = useWindowDimensions()
  return <View style={[styles.placeStrip, width >= 740 && styles.twoUp]}>
    {places.map(place => <View key={place.id} style={styles.stripCell}><PlaceStory place={place} /></View>)}
  </View>
}

const styles = StyleSheet.create({
  page: { backgroundColor: editorial.ivory },
  hero: { position: 'relative', overflow: 'hidden', backgroundColor: editorial.ivory },
  heroCopy: { flexGrow: 1, gap: space.md, alignItems: 'flex-start' },
  heroTitle: { color: editorial.forest },
  heroSubtitle: { color: editorial.ink, fontSize: 20, lineHeight: 28, maxWidth: 420, fontWeight: fontWeight.medium },
  heroSubtitleCompact: { fontSize: 16, lineHeight: 23, maxWidth: 290 },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, alignItems: 'center' },
  heroCaption: { position: 'absolute', bottom: space.sm, right: space.md, marginLeft: space.md,
    paddingHorizontal: space.sm, paddingVertical: 4, color: editorial.forest, backgroundColor: editorial.caption,
    borderRadius: 4, fontSize: 11 },
  band: { paddingVertical: 42, gap: space.lg },
  sectionSkeleton: { gap: space.sm },
  skeletonMedia: { height: 180, backgroundColor: editorial.sand, borderRadius: 4 },
  intro: { paddingTop: 36, paddingBottom: 32, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: editorial.sage },
  startHead: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: space.md },
  startTitle: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  smallLabel: { fontSize: 13, letterSpacing: 0.8, color: editorial.forest, fontWeight: fontWeight.bold },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  quick: { flexDirection: 'row', gap: space.xs, paddingHorizontal: space.sm, minHeight: 48, borderRadius: 5, alignItems: 'center' },
  quickHover: { backgroundColor: editorial.sand },
  quickLabel: { color: editorial.forest, fontSize: 14, fontWeight: fontWeight.semibold },
  twoUp: { flexDirection: 'row' },
  featureGrid: { gap: space.lg },
  featureLead: { flex: 1.55, minWidth: 0 },
  featureAside: { flex: 1, gap: space.md, minWidth: 0 },
  seasonBand: { backgroundColor: editorial.sand },
  copy: { color: editorial.ink, fontSize: 16, lineHeight: 25, maxWidth: 650 },
  months: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  monthButton: { height: 44, minWidth: 44, borderRadius: 30, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: editorial.sage, backgroundColor: editorial.ivory },
  monthActive: { backgroundColor: editorial.forest, borderColor: editorial.forest },
  monthText: { color: editorial.forest, fontWeight: fontWeight.bold },
  monthTextActive: { color: editorial.ivory },
  seasonLayout: { gap: space.lg, alignItems: 'stretch' },
  seasonText: { flex: 1, gap: space.sm, justifyContent: 'center', minWidth: 0 },
  subTitle: { color: editorial.forest, fontWeight: fontWeight.heavy, fontSize: 33 },
  placeStrip: { gap: space.md, flexWrap: 'wrap' },
  stripCell: { flex: 1, minWidth: 215 },
  plannerOuter: { backgroundColor: editorial.forest },
  planner: { paddingVertical: space.xl, gap: space.lg, minHeight: 360 },
  plannerCopy: { flex: 1, minWidth: 0, justifyContent: 'center', gap: space.md },
  plannerPhoto: { flex: 1, minHeight: 245, minWidth: 0, justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: editorial.green },
  plannerCaption: { color: editorial.ivory, margin: space.sm, fontSize: 11, alignSelf: 'flex-end', backgroundColor: editorial.forest, padding: 4 },
  onDark: { color: editorial.ivory },
  plannerTitle: { color: editorial.ivory, fontSize: 45, letterSpacing: -1, fontWeight: fontWeight.heavy, maxWidth: 520 },
  utilities: { gap: space.md },
  utility: { flex: 1, minWidth: 0, paddingTop: space.md, borderTopWidth: 1, borderColor: editorial.sage, gap: space.xs },
  utilityTitle: { color: editorial.forest, fontSize: 18, fontWeight: fontWeight.bold },
})
