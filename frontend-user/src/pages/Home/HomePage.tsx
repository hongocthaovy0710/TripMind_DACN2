import { Text, TextInput, brandFont, useBrandFonts } from '../../components/Typography'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { Link, useRouter } from 'expo-router'
import { ArrowDown, ArrowLeft, ArrowRight, CalendarDays, CloudSun, Compass, Hotel, MapPin, Pause, Play, Route, Search, Sparkles, Utensils, X } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, AppState, Easing, Keyboard, Linking, PanResponder, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppIcon, Control, ResponsiveContainer } from '../../components/TripUI'
import { useSession } from '../../features/auth/useSession'
import { FavoriteButton } from '../../features/catalog/Favorites'
import { CatalogMessage, EditorialHeading, EditorialLink } from '../../features/catalog/EditorialUI'
import { DestinationImage } from '../../features/catalog/DestinationImage'
import { GeoapifyAttribution } from '../../features/catalog/PlaceDetails'
import { useCatalogResource } from '../../features/catalog/useCatalogResource'
import { destinationService, tripTemplateService, externalPlaceService, type Place, type Template } from '../../services/catalog'
import { catalogPhotos } from '../../features/catalog/catalogPhotos'
import { breakpoints, colors, editorial, fontWeight, homeTabHeight, space } from '../../theme'
import { loginLink } from '../../navigation/routes'

const plannerImage = require('../../assets/ha-giang-editorial.jpg')
const creditHaLong = catalogPhotos['/catalog-images/ha-long.jpg']
const trangAnHero = require('../../assets/trang-an-hero.jpg')

const heroSlides = [
  { image: creditHaLong.asset, place: 'Vịnh Hạ Long', region: 'Quảng Ninh · Việt Nam', credit: `${creditHaLong.author} · CC BY 4.0`, creditUrl: creditHaLong.source },
  { image: trangAnHero, place: 'Tràng An', region: 'Ninh Bình · Việt Nam', credit: 'Ảnh minh họa AI', creditUrl: undefined },
] as const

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
  const fontsReady = useBrandFonts()
  const [activeSlide, setActiveSlide] = useState(0)
  const [previousSlide, setPreviousSlide] = useState<number | null>(null)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [isPlaying, setIsPlaying] = useState(true)
  const [pageVisible, setPageVisible] = useState(true)
  const crossFade = useRef(new Animated.Value(1)).current
  const zoom = useRef(new Animated.Value(1)).current
  const viewportHeight = height - (hasTabs ? homeTabHeight + bottom : 0)
  const heroHeight = Math.max(compact ? 620 : 680, Math.min(viewportHeight, compact ? 760 : 950))
  const headingSize = compact ? Math.min(56, Math.max(39, width * 0.115)) : Math.min(84, Math.max(57, width * 0.052))

  useEffect(() => {
    let active = true
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => { if (active) setReducedMotion(reduced) }).catch(() => undefined)
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion)
    return () => { active = false; subscription.remove() }
  }, [])

  useEffect(() => {
    if (Platform.OS !== 'web') return
    const updateVisibility = () => setPageVisible(!document.hidden)
    updateVisibility()
    document.addEventListener('visibilitychange', updateVisibility)
    return () => document.removeEventListener('visibilitychange', updateVisibility)
  }, [])

  const goToSlide = useCallback((target: number) => {
    if (target === activeSlide) return
    setPreviousSlide(activeSlide)
    setActiveSlide(target)
    zoom.stopAnimation()
    zoom.setValue(1)
    if (reducedMotion) { setPreviousSlide(null); crossFade.setValue(1); return }
    crossFade.setValue(0)
    Animated.timing(crossFade, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' })
      .start(({ finished }) => { if (finished) setPreviousSlide(null) })
  }, [activeSlide, crossFade, reducedMotion, zoom])

  const shiftSlide = (delta: number) => goToSlide((activeSlide + delta + heroSlides.length) % heroSlides.length)

  useEffect(() => {
    if (reducedMotion || !isPlaying || !pageVisible) { zoom.stopAnimation(); return }
    const timeout = setTimeout(() => shiftSlide(1), 7_000)
    Animated.timing(zoom, { toValue: 1.055, duration: 7_000, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }).start()
    return () => { clearTimeout(timeout); zoom.stopAnimation() }
  }, [activeSlide, isPlaying, pageVisible, reducedMotion, zoom])

  const backgroundIndex = previousSlide ?? activeSlide
  const currentSlide = heroSlides[activeSlide]
  const previousSource = heroSlides[backgroundIndex].image
  const backgroundImageStyle = previousSlide === null
    ? [StyleSheet.absoluteFill, { transform: [{ scale: zoom }] }]
    : StyleSheet.absoluteFill

  return <View testID="home-hero" style={[styles.hero, { height: heroHeight, minHeight: 580 }]}>
    <Animated.View style={backgroundImageStyle}>
      <Image source={previousSource} contentFit="cover" contentPosition="center" priority="high" cachePolicy="memory-disk" accessible={false} style={StyleSheet.absoluteFill} />
    </Animated.View>
    {previousSlide !== null && <Animated.View style={[StyleSheet.absoluteFill, { opacity: crossFade, transform: [{ scale: zoom }] }]}>
      <Image source={currentSlide.image} contentFit="cover" contentPosition="center" priority="high" cachePolicy="memory-disk" accessible={false} style={StyleSheet.absoluteFill} />
    </Animated.View>}
    <LinearGradient pointerEvents="none" colors={['#102B3555', '#102B351C', '#102B3505']}
      locations={[0, 0.46, 1]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
    <View style={[styles.heroCopy, {
      paddingTop: top + (compact ? 92 : 126),
      paddingBottom: compact ? 132 : 118,
      paddingHorizontal: compact ? 22 : Math.max(56, width * 0.115),
    }]}>
      <Text style={styles.heroEyebrow}>TRIPMIND — THE WORLD IS YOURS</Text>
      <Text accessibilityRole="header" accessibilityLabel="Thế giới đang chờ bạn khám phá."
        style={[styles.heroTitle, { fontSize: headingSize, lineHeight: headingSize * 1.12,
          fontFamily: fontsReady ? brandFont.display : undefined, fontWeight: fontsReady ? 'normal' : '700' }]}>
        Thế giới đang{'\n'}<Text style={styles.heroTitleAccent}>chờ bạn khám phá.</Text>
      </Text>
      <Text style={[styles.heroSubtitle, compact && styles.heroSubtitleCompact]}>Mỗi điểm đến là một câu chuyện mới. Hãy để TripMind cùng bạn tạo nên hành trình đáng nhớ.</Text>
      <View style={styles.heroActions}>
        <EditorialLink href="/explore" label="Khám phá ngay" filled />
        <EditorialLink href="/ai-planner" label="Lập lịch trình với AI" light />
      </View>
    </View>
    <View style={[styles.sliderControls, compact && styles.sliderControlsCompact]}>
      <View style={styles.sliderIndicators} accessibilityLabel="Chọn ảnh hero">
        {heroSlides.map((slide, index) => <Control key={slide.place} accessibilityRole="button"
          accessibilityLabel={`Ảnh ${index + 1}: ${slide.place}`} accessibilityState={{ selected: activeSlide === index }}
          onPress={() => goToSlide(index)} style={[styles.slideDot, activeSlide === index && styles.slideDotActive]} />)}
      </View>
      <View style={styles.sliderActions}>
        <Control accessibilityRole="button" accessibilityLabel="Ảnh trước" onPress={() => shiftSlide(-1)} style={styles.sliderButton}>
          <AppIcon icon={ArrowLeft} color="#FFFFFF" size={18} />
        </Control>
        <Control accessibilityRole="button" accessibilityLabel="Ảnh tiếp theo" onPress={() => shiftSlide(1)} style={styles.sliderButton}>
          <AppIcon icon={ArrowRight} color="#FFFFFF" size={18} />
        </Control>
        <Control accessibilityRole="button" accessibilityLabel={isPlaying ? 'Tạm dừng tự động chuyển ảnh' : 'Phát tự động chuyển ảnh'}
          accessibilityState={{ selected: isPlaying }} onPress={() => setIsPlaying(value => !value)} style={styles.sliderButton}>
          <AppIcon icon={isPlaying ? Pause : Play} color="#FFFFFF" size={16} />
        </Control>
      </View>
    </View>
    <View style={[styles.heroMetadata, compact && styles.heroMetadataCompact]}>
      <Text style={styles.heroPlace}>{currentSlide.place} <Text style={styles.heroRegion}>· {currentSlide.region}</Text></Text>
      {currentSlide.creditUrl
        ? <Text accessibilityRole="link" onPress={() => { void Linking.openURL(currentSlide.creditUrl!) }} style={styles.heroCredit}>Ảnh: {currentSlide.credit} · Nguồn</Text>
        : <Text style={styles.heroCredit}>{currentSlide.credit}</Text>}
    </View>
    <Image source={heroSlides[(activeSlide + 1) % heroSlides.length].image} contentFit="cover" cachePolicy="memory-disk"
      accessible={false} style={styles.preloadImage} priority="low" />
  </View>
}

function HomeGlobalSearch() {
  const router = useRouter()
  const { width } = useWindowDimensions()
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const loadSuggestions = useCallback((signal: AbortSignal) => externalPlaceService.autocomplete(debouncedQuery, signal), [debouncedQuery])
  const suggestions = useCatalogResource(focused && debouncedQuery.length >= 3 ? loadSuggestions : null)

  useEffect(() => {
    if (!focused || query.trim().length < 3) { setDebouncedQuery(''); return }
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 450)
    return () => clearTimeout(timer)
  }, [focused, query])

  const goToExplore = (term = query.trim()) => {
    Keyboard.dismiss()
    setFocused(false)
    router.push({ pathname: '/explore', params: term ? { q: term } : {} })
  }

  const showSuggestions = focused && debouncedQuery.length >= 3 && debouncedQuery === query.trim()
  return <ResponsiveContainer style={styles.searchDock}>
    <View style={[styles.globalSearch, width < 640 && styles.globalSearchCompact]}>
      <View style={styles.globalSearchField}>
        <AppIcon icon={Search} size={21} color={editorial.green} />
        <TextInput accessibilityLabel="Tìm thành phố hoặc điểm đến bất kỳ" accessibilityHint="Gõ ít nhất ba ký tự để xem gợi ý địa điểm quốc tế"
          value={query} onChangeText={setQuery} onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 180)} onSubmitEditing={() => goToExplore()}
          placeholder="Bạn muốn khám phá nơi nào?" placeholderTextColor="#718096" maxLength={120}
          autoCorrect={false} returnKeyType="search" enterKeyHint="search" style={styles.globalSearchInput} />
        {!!query && <Control accessibilityRole="button" accessibilityLabel="Xóa từ khóa" onPress={() => { setQuery(''); setDebouncedQuery('') }} style={styles.clearSearch}>
          <AppIcon icon={X} size={18} color={editorial.forest} />
        </Control>}
      </View>
      <Control accessibilityRole="button" onPress={() => goToExplore()} style={styles.globalSearchSubmit} hoveredStyle={styles.globalSearchSubmitHover}>
        <Text style={styles.globalSearchSubmitLabel}>Tìm kiếm</Text>
      </Control>
      {showSuggestions && <View style={styles.globalSuggestionPanel}>
        {suggestions.status === 'loading' && <CatalogMessage loading message="Đang tìm địa điểm…" />}
        {suggestions.status === 'error' && <CatalogMessage message={suggestions.message} retry={suggestions.retry} />}
        {suggestions.status === 'ready' && (suggestions.data.length ? suggestions.data.slice(0, 5).map(place =>
          <Control key={place.externalId} accessibilityRole="button" onPress={() => goToExplore(place.name)} style={styles.suggestionRow} hoveredStyle={styles.suggestionHover}>
            <AppIcon icon={MapPin} size={17} color={editorial.green} />
            <View style={styles.suggestionCopy}>
              <Text numberOfLines={1} style={styles.suggestionTitle}>{place.name}</Text>
              {!!place.address && <Text numberOfLines={1} style={styles.suggestionAddress}>{place.address}</Text>}
            </View>
            <AppIcon icon={ArrowRight} size={16} color={editorial.green} />
          </Control>
        ) : <Text style={styles.suggestionEmpty}>Chưa có gợi ý. Nhấn Tìm kiếm để mở kết quả toàn cầu.</Text>)}
        <GeoapifyAttribution />
      </View>}
    </View>
  </ResponsiveContainer>
}

function DestinationGallery({ places, label, autoPlay = false, variant = 'overlay', fitSparseResults = false }: {
  places: Place[]; label: string; autoPlay?: boolean; variant?: 'overlay' | 'editorial'; fitSparseResults?: boolean
}) {
  const { width } = useWindowDimensions()
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const offset = useRef(0)
  const viewportWidth = useRef(0)
  const contentWidth = useRef(0)
  const [measuredWidth, setMeasuredWidth] = useState(0)
  const gap = 16
  const galleryWidth = Math.max(320, Math.min(1410, measuredWidth || width - 64))
  const visibleCards = fitSparseResults && places.length > 0 && places.length <= 4
    ? Math.min(places.length, width >= 1280 ? 4 : width >= 640 ? 2 : 1)
    : width >= 1280 ? 5 : width >= 960 ? 3 : width >= 640 ? 2 : 1
  const cardWidth = variant === 'editorial'
    ? width >= 1280 ? 360 : width >= 960 ? 330 : width >= 640 ? 300 : Math.max(245, width - 58)
    : fitSparseResults && places.length > 0 && places.length <= 4 || width >= 1280
      ? Math.max(245, (galleryWidth - (visibleCards - 1) * gap) / visibleCards)
      : width >= 960 ? 258 : width >= 640 ? 286 : Math.max(245, width - 58)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [pageVisible, setPageVisible] = useState(true)
  const [appActive, setAppActive] = useState(AppState.currentState === 'active')
  const [isDragging, setIsDragging] = useState(false)
  const [autoAdvanceKey, setAutoAdvanceKey] = useState(0)

  useEffect(() => {
    let mounted = true
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReducedMotion(value) }).catch(() => undefined)
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion)
    return () => { mounted = false; subscription.remove() }
  }, [])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setAppActive(state === 'active'))
    return () => subscription.remove()
  }, [])

  useEffect(() => {
    if (Platform.OS !== 'web') return
    const updateVisibility = () => setPageVisible(!document.hidden)
    updateVisibility()
    document.addEventListener('visibilitychange', updateVisibility)
    return () => document.removeEventListener('visibilitychange', updateVisibility)
  }, [])

  const move = useCallback((direction: -1 | 1) => {
    const measuredViewport = viewportWidth.current || Math.max(width - 64, 320)
    const measuredContent = contentWidth.current || places.length * (cardWidth + gap)
    const maxOffset = Math.max(0, measuredContent - measuredViewport)
    const current = Math.max(0, Math.min(maxOffset, offset.current))
    const target = direction > 0
      ? (current >= maxOffset - 2 ? 0 : Math.min(maxOffset, current + cardWidth + gap))
      : (current <= 2 ? maxOffset : Math.max(0, current - cardWidth - gap))
    offset.current = target
    scroll.current?.scrollTo({ x: target, animated: true })
  }, [cardWidth, gap, places.length, width])

  useEffect(() => {
    if (!autoPlay || places.length < 2 || reducedMotion || !pageVisible || !appActive || isDragging) return
    const timer = setTimeout(() => {
      move(1)
      setAutoAdvanceKey(value => value + 1)
    }, 4_500)
    return () => clearTimeout(timer)
  }, [autoAdvanceKey, autoPlay, appActive, isDragging, move, pageVisible, places.length, reducedMotion])

  const handleArrow = (direction: -1 | 1) => {
    move(direction)
    setAutoAdvanceKey(value => value + 1)
  }

  return <View style={styles.gallery} onLayout={event => {
    const nextWidth = event.nativeEvent.layout.width
    if (Math.abs(nextWidth - measuredWidth) > 1) setMeasuredWidth(nextWidth)
  }}>
    {places.length > 1 && <View style={styles.galleryControls}>
      <Control accessibilityRole="button" accessibilityLabel={`Cuộn ${label} sang trái`} onPress={() => handleArrow(-1)} style={styles.galleryButton}>
        <AppIcon icon={ArrowLeft} color={editorial.forest} size={17} />
      </Control>
      <Control accessibilityRole="button" accessibilityLabel={`Cuộn ${label} sang phải`} onPress={() => handleArrow(1)} style={styles.galleryButton}>
        <AppIcon icon={ArrowRight} color={editorial.forest} size={17} />
      </Control>
    </View>}
    <ScrollView ref={scroll} horizontal accessibilityLabel={label} showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.galleryTrack} snapToInterval={cardWidth + gap} decelerationRate="fast"
      onLayout={event => { viewportWidth.current = event.nativeEvent.layout.width }}
      onContentSizeChange={contentSize => { contentWidth.current = contentSize }}
      onScrollBeginDrag={() => { setIsDragging(true); setAutoAdvanceKey(value => value + 1) }}
      onScrollEndDrag={() => setIsDragging(false)}
      onMomentumScrollEnd={event => { offset.current = event.nativeEvent.contentOffset.x; setIsDragging(false) }}
      onScroll={event => { offset.current = event.nativeEvent.contentOffset.x }} scrollEventThrottle={100}>
      {places.map((place, index) => <DestinationCard key={place.id} place={place} width={cardWidth} priority={index < 2} variant={variant} />)}
    </ScrollView>
  </View>
}

function SeasonGallery({ places, month }: { places: Place[]; month: number }) {
  const fade = useRef(new Animated.Value(0)).current
  useEffect(() => {
    fade.setValue(0)
    Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: Platform.OS !== 'web' }).start()
  }, [fade, month])
  return <Animated.View style={{ opacity: fade }}>
    <DestinationGallery places={places} label={`Gợi ý theo mùa tháng ${month}`} autoPlay fitSparseResults />
    <Text style={styles.seasonDisclaimer}>
      Thông tin theo mùa được lấy từ danh mục TripMind, không phải dự báo thời tiết. {places.length < 10
        ? `Hiện danh mục có ${places.length} gợi ý đã được biên tập cho tháng này; TripMind không nhân bản địa điểm để tăng số lượng.`
        : 'Thời tiết và thời điểm mùa có thể thay đổi theo từng năm.'}
    </Text>
  </Animated.View>
}

function RecommendationCoverflow({ templates, authenticated }: { templates: Template[]; authenticated: boolean }) {
  const router = useRouter()
  const { width } = useWindowDimensions()
  const [active, setActive] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [pageVisible, setPageVisible] = useState(true)
  const [autoAdvanceKey, setAutoAdvanceKey] = useState(0)
  const [stageWidth, setStageWidth] = useState(0)
  const compact = width < 720
  const cardWidth = compact
    ? Math.max(220, (stageWidth || width - 112) - 4)
    : Math.min(760, (stageWidth || width - 120) * (width < 1180 ? 0.48 : 0.54))
  const stageHeight = compact ? 390 : 470
  const displayed = !compact && templates.length > 2 ? [-1, 0, 1] : !compact && templates.length > 1 ? [-1, 0] : [0]
  const move = useCallback((delta: number) => setActive(index => (index + delta + templates.length) % templates.length), [templates.length])

  useEffect(() => setActive(index => Math.min(index, Math.max(0, templates.length - 1))), [templates.length])

  useEffect(() => {
    let mounted = true
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReducedMotion(value) }).catch(() => undefined)
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion)
    return () => { mounted = false; subscription.remove() }
  }, [])

  useEffect(() => {
    if (Platform.OS !== 'web') return
    const updateVisibility = () => setPageVisible(!document.hidden)
    updateVisibility()
    document.addEventListener('visibilitychange', updateVisibility)
    return () => document.removeEventListener('visibilitychange', updateVisibility)
  }, [])

  useEffect(() => {
    if (templates.length < 2 || hovered || reducedMotion || !pageVisible) return
    const timer = setTimeout(() => {
      move(1)
      setAutoAdvanceKey(value => value + 1)
    }, 4_500)
    return () => clearTimeout(timer)
  }, [active, autoAdvanceKey, hovered, move, pageVisible, templates.length, reducedMotion])

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 16 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderRelease: (_event, gesture) => {
      if (Math.abs(gesture.dx) > 45) {
        move(gesture.dx < 0 ? 1 : -1)
        setAutoAdvanceKey(value => value + 1)
      }
    },
  })).current

  function select(index: number) {
    setActive(index)
    setAutoAdvanceKey(value => value + 1)
  }

  const selectedTemplate = templates[active]
  const openTemplate = () => selectedTemplate && router.push({ pathname: '/itinerary-templates/[slug]', params: { slug: selectedTemplate.slug } })
  const useTemplate = () => selectedTemplate && router.push(authenticated
    ? { pathname: '/trips/create', params: { template: selectedTemplate.id } }
    : loginLink(`/itinerary-templates/${selectedTemplate.slug}`))

  return <View style={styles.coverflow}>
    <View style={styles.coverflowRow}>
      {templates.length > 1 && <Control accessibilityRole="button" accessibilityLabel="Lịch trình đề xuất trước" onPress={() => { move(-1); setAutoAdvanceKey(value => value + 1) }}
        onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
        style={[styles.coverflowArrow, compact && styles.coverflowArrowCompact]} hoveredStyle={styles.coverflowArrowHover}>
        <AppIcon icon={ArrowLeft} size={19} color={editorial.forest} />
      </Control>}
      <View {...pan.panHandlers} onLayout={event => setStageWidth(event.nativeEvent.layout.width)} style={[styles.coverflowStage, { height: stageHeight }]}>
      {displayed.map(offset => {
        const index = (active + offset + templates.length) % templates.length
        const template = templates[index]
        if (!template || displayed.some(other => other !== offset && (active + other + templates.length) % templates.length === index)) return null
        const isCenter = offset === 0
        const translate = compact ? 0 : offset * (cardWidth * 0.5)
        return <Control key={template.id} accessibilityRole="button"
          accessibilityLabel={isCenter ? `Mở lịch trình ${template.title}, ${template.region}` : `Đưa lịch trình ${template.title} vào giữa`}
          accessibilityState={{ selected: isCenter }} onPress={() => isCenter
            ? router.push({ pathname: '/itinerary-templates/[slug]', params: { slug: template.slug } })
            : select(index)} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
          style={[styles.coverflowCard, { width: cardWidth, height: isCenter ? stageHeight - 30 : stageHeight - 76,
            zIndex: isCenter ? 3 : 2, opacity: isCenter ? 1 : 0.72, marginLeft: -cardWidth / 2,
            transform: [{ perspective: 1100 }, { translateX: translate }, { scale: isCenter ? 1 : 0.84 }, { rotateY: `${offset * -9}deg` }] }]}
          hoveredStyle={styles.coverflowCardHover}>
          <DestinationImage destination={{ id: template.id, name: template.region, region: template.region }}
            preferredUrl={template.coverUrl} alt={`Ảnh minh họa lịch trình ${template.title}`} style={StyleSheet.absoluteFill} priority={isCenter} />
          <LinearGradient pointerEvents="none" colors={['#102B3520', '#102B3540', '#102B35E8']}
            locations={[0, 0.48, 1]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={styles.coverflowContent}>
            <Text style={styles.coverflowRegion}>{template.region} · {template.dayCount} ngày</Text>
            <Text numberOfLines={2} style={styles.coverflowTitle}>{template.title}</Text>
            {!!template.description && <Text numberOfLines={3} style={styles.coverflowNote}>{template.description}</Text>}
            <View style={styles.coverflowLink}><Text style={styles.coverflowLinkText}>{isCenter ? 'Xem lịch trình' : 'Chọn lịch trình này'}</Text>
              <AppIcon icon={ArrowRight} size={17} color="#FFFFFF" /></View>
          </View>
        </Control>
      })}
      </View>
      {templates.length > 1 && <Control accessibilityRole="button" accessibilityLabel="Lịch trình đề xuất tiếp theo" onPress={() => { move(1); setAutoAdvanceKey(value => value + 1) }}
        onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
        style={[styles.coverflowArrow, compact && styles.coverflowArrowCompact]} hoveredStyle={styles.coverflowArrowHover}>
        <AppIcon icon={ArrowRight} size={19} color={editorial.forest} />
      </Control>}
    </View>
    {templates.length > 1 && <View style={styles.coverflowDots} accessibilityLabel="Chọn lịch trình đề xuất">
      {templates.map((template, index) => <Control key={template.id} accessibilityRole="button" accessibilityLabel={`Lịch trình ${index + 1}: ${template.title}`}
        accessibilityState={{ selected: active === index }} onPress={() => select(index)}
        style={[styles.coverflowDot, active === index && styles.coverflowDotActive]} />)}
    </View>}
    {!!selectedTemplate && <View style={styles.templateCoverflowActions}>
      <Control accessibilityRole="link" accessibilityLabel={`Xem lịch trình ${selectedTemplate.title}`} onPress={openTemplate}
        style={styles.templateCoverflowAction}><Text style={styles.templateCoverflowActionText}>Xem lịch trình</Text>
        <AppIcon icon={ArrowRight} size={16} color={editorial.forest} /></Control>
      <Control accessibilityRole="link" accessibilityLabel={`Sử dụng lịch trình ${selectedTemplate.title}`} onPress={useTemplate}
        style={[styles.templateCoverflowAction, styles.templateCoverflowActionPrimary]}>
        <Text style={[styles.templateCoverflowActionText, styles.templateCoverflowActionPrimaryText]}>Sử dụng lịch trình này</Text>
        <AppIcon icon={ArrowRight} size={16} color={editorial.ivory} /></Control>
    </View>}
  </View>
}

function DestinationCard({ place, width, priority = false, variant = 'overlay' }: {
  place: Place; width: number; priority?: boolean; variant?: 'overlay' | 'editorial'
}) {
  const note = place.seasonalNote || place.description
  if (variant === 'editorial') return <View style={{ width }}><Link href={{ pathname: '/destinations/[slug]', params: { slug: place.slug } }} asChild>
    <Control accessibilityRole="link" accessibilityLabel={`Xem ${place.name}, ${place.region}`}
      style={StyleSheet.flatten([styles.destinationEditorialCard, { width }])} hoveredStyle={styles.destinationCardHover}>
      <View style={styles.destinationEditorialMedia}>
        <DestinationImage destination={{ id: place.id, name: place.name, region: place.region }} preferredUrl={place.imageUrl}
          alt={`Ảnh ${place.name}`} priority={priority} style={StyleSheet.absoluteFill} />
        <LinearGradient pointerEvents="none" colors={['#102B3500', '#102B3540']} locations={[0.56, 1]}
          start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.destinationEditorialBadge}><Text style={styles.destinationEditorialBadgeText}>{place.category}</Text></View>
      </View>
      <View style={styles.destinationEditorialContent}>
        <Text numberOfLines={1} style={styles.destinationEditorialRegion}>{place.region}</Text>
        <View style={styles.destinationEditorialTitleRow}>
          <Text numberOfLines={2} style={styles.destinationEditorialTitle}>{place.name}</Text>
          <AppIcon icon={ArrowRight} color={editorial.green} size={19} />
        </View>
        {!!note && <Text numberOfLines={2} style={styles.destinationEditorialNote}>{note}</Text>}
        <View style={styles.destinationEditorialLink}><Text style={styles.destinationEditorialLinkText}>Khám phá địa điểm</Text>
          <AppIcon icon={ArrowRight} color={editorial.forest} size={16} /></View>
      </View>
    </Control>
  </Link><View style={styles.destinationFavorite}><FavoriteButton place={{ placeId: place.id }} name={place.name} /></View></View>
  return <View style={{ width }}><Link href={{ pathname: '/destinations/[slug]', params: { slug: place.slug } }} asChild>
    <Control accessibilityRole="link" accessibilityLabel={`Xem ${place.name}, ${place.region}`} style={StyleSheet.flatten([styles.destinationCard, { width }])}
      hoveredStyle={styles.destinationCardHover}>
      <View style={styles.destinationCardMedia}>
        <DestinationImage destination={{ id: place.id, name: place.name, region: place.region }} preferredUrl={place.imageUrl}
          alt={`Ảnh ${place.name}`} priority={priority} style={StyleSheet.absoluteFill} />
        <LinearGradient pointerEvents="none" colors={['#102B3500', '#102B3570', '#102B35F0']} locations={[0, 0.52, 1]}
          start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.destinationCardContent}>
          <Text numberOfLines={1} style={styles.destinationCardRegion}>{place.region} · {place.category}</Text>
          <Text numberOfLines={2} style={styles.destinationCardTitle}>{place.name}</Text>
          {!!note && <Text numberOfLines={3} style={styles.destinationCardNote}>{note}</Text>}
          <View style={styles.destinationCardLink}><Text style={styles.destinationCardLinkText}>Khám phá điểm đến</Text><AppIcon icon={ArrowRight} color="#FFFFFF" size={16} /></View>
        </View>
      </View>
    </Control>
  </Link><View style={styles.destinationFavorite}><FavoriteButton place={{ placeId: place.id }} name={place.name} /></View></View>
}

export default function HomePage() {
  const { width } = useWindowDimensions()
  const wide = width >= 840
  const { status } = useSession()
  const [selectedMonth, setSelectedMonth] = useState(vietnamMonth)
  const [seasonAutoPlay, setSeasonAutoPlay] = useState(true)
  const [seasonReducedMotion, setSeasonReducedMotion] = useState(false)
  const [seasonPageVisible, setSeasonPageVisible] = useState(true)
  const [seasonHovered, setSeasonHovered] = useState(false)
  const [seasonFocused, setSeasonFocused] = useState(false)
  const seasonCache = useRef(new Map<number, { expiresAt: number; places: Place[] }>())
  useEffect(() => {
    let mounted = true
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setSeasonReducedMotion(value) }).catch(() => undefined)
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setSeasonReducedMotion)
    return () => { mounted = false; subscription.remove() }
  }, [])
  useEffect(() => { if (seasonReducedMotion) setSeasonAutoPlay(false) }, [seasonReducedMotion])
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const update = () => setSeasonPageVisible(!document.hidden)
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  const loadFeatured = useCallback((signal: AbortSignal) => destinationService.search({
    q: '', page: 0, size: 24, sort: 'featured',
  }, signal), [])
  const featuredResource = useCatalogResource(loadFeatured)
  const templatesResource = useCatalogResource(tripTemplateService.curated)
  const loadSeason = useCallback(async (signal: AbortSignal) => {
    const cached = seasonCache.current.get(selectedMonth)
    if (cached && cached.expiresAt > Date.now()) return cached.places
    const places = await destinationService.seasonal(selectedMonth, signal)
    seasonCache.current.set(selectedMonth, { expiresAt: Date.now() + 6 * 60 * 60 * 1000, places })
    return places
  }, [selectedMonth])
  const season = useCatalogResource(loadSeason)
  const seasonal = season.status === 'ready' ? season.data : undefined
  useEffect(() => {
    if (!seasonAutoPlay || seasonReducedMotion || !seasonPageVisible || seasonHovered || seasonFocused || season.status !== 'ready') return
    const timer = setTimeout(() => setSelectedMonth(month => month === 12 ? 1 : month + 1), 3_000)
    return () => clearTimeout(timer)
  }, [seasonAutoPlay, seasonReducedMotion, seasonPageVisible, seasonHovered, seasonFocused, season.status, selectedMonth])
  const featured = featuredResource.status === 'ready' ? featuredResource.data.items : []
  const templates = templatesResource.status === 'ready' ? templatesResource.data : []

  return <View style={styles.page}>
    <Hero />
    <HomeGlobalSearch />
    <Band styleName="intro">
      <View style={styles.startHead}>
        <View style={styles.startTitle}><AppIcon icon={ArrowDown} size={20} /><Text style={styles.smallLabel}>Bắt đầu lên kế hoạch</Text></View>
        <Text style={styles.copy}>Tìm kiếm toàn cầu, từ thành phố đến địa danh cụ thể.</Text>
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
      {featured?.length ? <DestinationGallery places={featured} label="Điểm đến nổi bật" autoPlay />
        : <SectionStatus resource={featuredResource} empty="Chưa có điểm đến nổi bật được công bố." />}
    </Band>

    <View style={styles.seasonBand} onPointerEnter={() => setSeasonHovered(true)} onPointerLeave={() => setSeasonHovered(false)}
      onPointerDown={() => setSeasonAutoPlay(false)} onFocusCapture={() => setSeasonFocused(true)} onBlurCapture={() => setSeasonFocused(false)}>
      <Band>
        <EditorialHeading title="Mùa nào nên đi đâu?">
          <Control accessibilityRole="button" accessibilityLabel={seasonAutoPlay ? 'Tạm dừng tự chuyển tháng' : 'Tiếp tục tự chuyển tháng'}
            accessibilityState={{ selected: seasonAutoPlay, disabled: seasonReducedMotion }} disabled={seasonReducedMotion}
            onPress={() => setSeasonAutoPlay(value => !value)}
            style={styles.seasonPlayButton}>
            <AppIcon icon={seasonAutoPlay ? Pause : Play} size={15} color={editorial.forest} />
            <Text style={styles.seasonPlayText}>{seasonReducedMotion ? 'Đã giảm chuyển động' : seasonAutoPlay ? 'Tạm dừng' : 'Tự chuyển tháng'}</Text>
          </Control>
        </EditorialHeading>
        <Text style={styles.copy}>Chọn tháng để xem gợi ý dựa trên đặc điểm theo mùa của từng vùng.</Text>
        <ScrollView horizontal accessibilityLabel="Chọn tháng du lịch" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.months}>
          {months.map(month => <Control key={month} accessibilityRole="button" accessibilityLabel={`Tháng ${month}`}
            aria-pressed={month === selectedMonth}
            accessibilityState={{ selected: month === selectedMonth }} onPress={() => { setSelectedMonth(month); setSeasonAutoPlay(false) }}
            onFocus={() => setSeasonFocused(true)} onBlur={() => setSeasonFocused(false)}
            style={[styles.monthButton, month === selectedMonth && styles.monthActive]} hoveredStyle={month === selectedMonth ? styles.monthActive : styles.quickHover}>
            <Text style={[styles.monthText, month === selectedMonth && styles.monthTextActive]}>{month}</Text>
          </Control>)}
        </ScrollView>
        <Text accessibilityLiveRegion="polite" aria-atomic style={styles.smallLabel}>
          {seasonal?.length ? `${seasonal.length} gợi ý cho tháng ${selectedMonth}` : ''}
        </Text>
        {seasonal?.length ? <SeasonGallery key={selectedMonth} places={seasonal} month={selectedMonth} />
          : <SectionStatus resource={season} empty={`Chưa có gợi ý công khai cho tháng ${selectedMonth}.`} />}
      </Band>
    </View>

    <Band>
      <EditorialHeading title="Lịch trình đề xuất"><EditorialLink href="/itinerary-templates" label="Xem tất cả lịch trình" /></EditorialHeading>
      {templates.length ? <RecommendationCoverflow templates={templates} authenticated={status === 'authenticated'} />
        : <SectionStatus resource={templatesResource} empty="Chưa có lịch trình mẫu được công bố." />}
    </Band>

    <View style={styles.plannerOuter}>
      <ResponsiveContainer style={styles.plannerShell}>
        <View style={[styles.planner, wide && styles.plannerWide]}>
          <View style={styles.plannerCopy}>
            <View style={styles.plannerEyebrow}><AppIcon icon={Sparkles} size={16} color={editorial.green} />
              <Text style={styles.plannerEyebrowText}>LẬP KẾ HOẠCH CÙNG TRIPMIND AI</Text></View>
            <Text accessibilityRole="header" style={styles.plannerTitle}>Chuyến đi của bạn, sắp xếp thật nhẹ nhàng.</Text>
            <Text style={styles.plannerLead}>Bắt đầu từ nơi bạn muốn đến. TripMind giúp gom điểm tham quan, thời gian và những điều bạn yêu thích vào một hành trình rõ ràng.</Text>
            <View style={styles.plannerFeatures}>
              {[
                { icon: MapPin, title: 'Điểm đến hợp gu', detail: 'Khám phá nhiều nơi trong một chuyến đi' },
                { icon: CalendarDays, title: 'Lịch trình theo ngày', detail: 'Dễ xem, dễ điều chỉnh khi cần' },
                { icon: Route, title: 'Lưu lại hành trình', detail: 'Mở lại kế hoạch của bạn bất cứ lúc nào' },
              ].map(item => <View key={item.title} style={styles.plannerFeature}>
                <View style={styles.plannerFeatureIcon}><AppIcon icon={item.icon} size={18} color={editorial.green} /></View>
                <View style={styles.plannerFeatureCopy}><Text style={styles.plannerFeatureTitle}>{item.title}</Text>
                  <Text style={styles.plannerFeatureDetail}>{item.detail}</Text></View>
              </View>)}
            </View>
            <EditorialLink href="/ai-planner" label="Bắt đầu lập lịch trình" filled />
          </View>
          <View style={[styles.plannerPhoto, !wide && styles.plannerPhotoCompact]}>
            <Image source={plannerImage} contentFit="cover" style={StyleSheet.absoluteFill} priority="low" accessible={false} />
            <LinearGradient pointerEvents="none" colors={['#102B3510', '#102B3500', '#102B35A8']}
              locations={[0, 0.43, 1]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={styles.plannerPhotoLabel}><Text style={styles.plannerPhotoLabelText}>TRIPMIND · GỢI Ý HÀNH TRÌNH</Text></View>
            <View style={styles.plannerFloatingCard}>
              <View style={styles.plannerFloatingHead}><AppIcon icon={Sparkles} size={15} color={editorial.green} />
                <Text style={styles.plannerFloatingKicker}>KẾ HOẠCH CỦA BẠN</Text></View>
              <Text style={styles.plannerFloatingTitle}>Từ ý tưởng đến chuyến đi đáng nhớ.</Text>
              <View style={styles.plannerFloatingTags}>
                {['Điểm đến', 'Lịch trình', 'Sở thích'].map(tag => <Text key={tag} style={styles.plannerFloatingTag}>{tag}</Text>)}
              </View>
            </View>
          </View>
        </View>
      </ResponsiveContainer>
    </View>

    <Band>
      <EditorialHeading title="Mọi thứ cho hành trình, ở cùng một nơi" />
      <View style={[styles.utilities, wide && styles.twoUp]}>
        {[
          { icon: MapPin, title: 'Tìm cảm hứng mới', detail: 'Khám phá địa điểm theo thành phố, vùng miền và sở thích.', label: 'Mở Khám phá', route: '/explore' },
          { icon: Route, title: 'Xem lịch trình mẫu', detail: 'Tham khảo các hành trình đã được sắp xếp theo ngày.', label: 'Xem lịch trình mẫu', route: '/itinerary-templates' },
          { icon: CalendarDays, title: 'Giữ chuyến đi trong tầm tay', detail: 'Lưu, cập nhật và xem lại kế hoạch của bạn bất cứ lúc nào.', label: 'Chuyến đi của tôi', route: '/trips' },
        ].map(({ icon, title, detail, label, route }) => <View key={route} style={styles.utility}>
          <View style={styles.utilityIcon}><AppIcon icon={icon} size={23} color={editorial.green} /></View>
          <Text style={styles.utilityTitle}>{title}</Text>
          <Text style={styles.utilityDetail}>{detail}</Text>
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

const styles = StyleSheet.create({
  destinationFavorite: { position: 'absolute', top: space.sm, right: space.sm },
  page: { backgroundColor: editorial.ivory },
  hero: { position: 'relative', overflow: 'hidden', backgroundColor: editorial.ivory },
  heroCopy: { flexGrow: 1, justifyContent: 'center', gap: space.md, alignItems: 'flex-start' },
  heroEyebrow: { color: editorial.ivory, fontSize: 12, letterSpacing: 2.2, fontWeight: fontWeight.bold, marginBottom: 4 },
  heroTitle: { color: '#FFFFFF', maxWidth: 900 },
  heroTitleAccent: { color: colors.accent },
  heroSubtitle: { color: '#F7F8FA', fontSize: 20, lineHeight: 30, maxWidth: 620, fontWeight: fontWeight.medium },
  heroSubtitleCompact: { fontSize: 16, lineHeight: 24, maxWidth: 310 },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, alignItems: 'center' },
  sliderControls: { position: 'absolute', bottom: 35, left: '6%', right: '6%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 2 },
  sliderControlsCompact: { bottom: 76, left: 22, right: 22 },
  sliderIndicators: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  slideDot: { width: 10, height: 10, borderRadius: 6, backgroundColor: '#FFFFFF99', borderWidth: 1, borderColor: '#FFFFFFCC' },
  slideDotActive: { width: 30, backgroundColor: colors.accent, borderColor: colors.accent },
  sliderActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  sliderButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: '#FFFFFF80', backgroundColor: '#102B354D' },
  heroMetadata: { position: 'absolute', left: '6%', bottom: 105, maxWidth: 350, gap: 3, zIndex: 2 },
  heroMetadataCompact: { left: 22, bottom: 137 },
  heroPlace: { color: '#FFFFFF', fontWeight: fontWeight.bold, fontSize: 14 },
  heroRegion: { fontWeight: fontWeight.medium, color: '#FFFFFFD8' },
  heroCredit: { color: '#FFFFFFE8', fontSize: 11, textDecorationLine: 'underline' },
  preloadImage: { position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 },
  searchDock: { position: 'relative', marginTop: -42, zIndex: 5 },
  globalSearch: { position: 'relative', zIndex: 5, flexDirection: 'row', gap: 8, alignItems: 'center', padding: 8,
    minHeight: 74, borderWidth: 1, borderColor: '#D5DEE2', borderRadius: 17, backgroundColor: '#FFFFFF',
    shadowColor: '#102B35', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.13, shadowRadius: 22, elevation: 7 },
  globalSearchCompact: { minHeight: 64, padding: 6, borderRadius: 14 },
  globalSearchField: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  globalSearchInput: { minWidth: 0, flex: 1, minHeight: 48, color: editorial.forest, fontSize: 17 },
  clearSearch: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  globalSearchSubmit: { minHeight: 50, paddingHorizontal: 23, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: editorial.forest },
  globalSearchSubmitHover: { backgroundColor: editorial.green },
  globalSearchSubmitLabel: { color: '#FFFFFF', fontSize: 15, fontWeight: fontWeight.bold },
  globalSuggestionPanel: { position: 'absolute', top: 80, left: 0, right: 0, padding: space.sm, borderWidth: 1,
    borderColor: colors.line, borderRadius: 13, backgroundColor: '#FFFFFF', zIndex: 12, elevation: 12,
    shadowColor: '#102B35', shadowOffset: { width: 0, height: 9 }, shadowOpacity: 0.14, shadowRadius: 20 },
  suggestionRow: { minHeight: 56, paddingHorizontal: space.sm, flexDirection: 'row', gap: space.sm, alignItems: 'center', borderRadius: 8 },
  suggestionHover: { backgroundColor: editorial.sand },
  suggestionCopy: { flex: 1, minWidth: 0, gap: 3 },
  suggestionTitle: { color: editorial.forest, fontWeight: fontWeight.bold, fontSize: 14 },
  suggestionAddress: { color: editorial.ink, fontSize: 12 },
  suggestionEmpty: { color: editorial.ink, padding: space.md, fontSize: 14 },
  heroCaption: { position: 'absolute', bottom: space.sm, right: space.md, marginLeft: space.md,
    paddingHorizontal: space.sm, paddingVertical: 4, color: '#FFFFFF', backgroundColor: editorial.caption,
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
  seasonPlayButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    paddingHorizontal: 13, borderRadius: 30, borderWidth: 1, borderColor: editorial.sage, backgroundColor: editorial.ivory },
  seasonPlayText: { color: editorial.forest, fontSize: 12, fontWeight: fontWeight.bold },
  copy: { color: editorial.ink, fontSize: 16, lineHeight: 25, maxWidth: 650 },
  months: { flexDirection: 'row', gap: space.xs, paddingVertical: 2, paddingRight: space.md },
  monthButton: { height: 44, minWidth: 44, borderRadius: 30, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: editorial.sage, backgroundColor: editorial.ivory },
  monthActive: { backgroundColor: editorial.forest, borderColor: editorial.forest },
  monthText: { color: editorial.forest, fontWeight: fontWeight.bold },
  monthTextActive: { color: editorial.ivory },
  gallery: { gap: space.sm },
  galleryControls: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.xs },
  galleryButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 22,
    borderWidth: 1, borderColor: editorial.sage, backgroundColor: editorial.ivory },
  galleryTrack: { gap: 16, paddingVertical: 2, paddingRight: space.md },
  destinationCard: { height: 370, overflow: 'hidden', borderRadius: 12, backgroundColor: editorial.forest },
  destinationCardHover: { transform: [{ translateY: -4 }], boxShadow: '0px 15px 35px rgba(16,43,53,0.20)' },
  destinationCardMedia: { flex: 1, position: 'relative', justifyContent: 'flex-end', backgroundColor: editorial.sage },
  destinationCardContent: { padding: space.md, gap: 7 },
  destinationCardRegion: { color: '#FFFFFFD8', fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase', fontWeight: fontWeight.bold },
  destinationCardTitle: { color: '#FFFFFF', fontSize: 26, lineHeight: 31, fontWeight: fontWeight.heavy },
  destinationCardNote: { color: '#FFFFFFE8', fontSize: 13, lineHeight: 20 },
  destinationCardLink: { marginTop: 5, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#FFFFFF75', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  destinationCardLinkText: { color: '#FFFFFF', fontSize: 13, fontWeight: fontWeight.bold },
  destinationEditorialCard: { height: 446, overflow: 'hidden', borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4E8E3' },
  destinationEditorialMedia: { height: 235, position: 'relative', backgroundColor: editorial.sage },
  destinationEditorialBadge: { position: 'absolute', left: 14, bottom: 14, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20, backgroundColor: '#102B35D9' },
  destinationEditorialBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: fontWeight.bold, letterSpacing: 0.8, textTransform: 'uppercase' },
  destinationEditorialContent: { flex: 1, padding: 17, gap: 7 },
  destinationEditorialRegion: { color: editorial.green, fontSize: 12, fontWeight: fontWeight.bold },
  destinationEditorialTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  destinationEditorialTitle: { flex: 1, color: editorial.forest, fontSize: 21, lineHeight: 27, fontWeight: fontWeight.heavy },
  destinationEditorialNote: { color: editorial.ink, fontSize: 13, lineHeight: 19, flex: 1 },
  destinationEditorialLink: { paddingTop: 10, marginTop: 2, borderTopWidth: StyleSheet.hairlineWidth, borderColor: editorial.sage,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  destinationEditorialLinkText: { color: editorial.forest, fontSize: 12, fontWeight: fontWeight.bold },
  coverflow: { gap: space.xs, width: '100%', alignSelf: 'stretch' },
  coverflowRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 12 },
  coverflowStage: { position: 'relative', flex: 1, minWidth: 0, justifyContent: 'center', alignItems: 'center', overflow: 'visible' },
  coverflowCard: { position: 'absolute', left: '50%', top: 15, borderRadius: 24, overflow: 'hidden',
    justifyContent: 'flex-end', backgroundColor: editorial.forest, borderWidth: 1, borderColor: '#FFFFFF75',
    shadowColor: editorial.forest, shadowOffset: { width: 0, height: 18 }, shadowOpacity: 0.22, shadowRadius: 28, elevation: 5 },
  coverflowCardHover: { boxShadow: '0px 24px 55px rgba(16,43,53,0.30)' },
  coverflowContent: { gap: 8, paddingHorizontal: space.lg, paddingVertical: space.lg },
  coverflowRegion: { color: '#FFFFFFDE', fontSize: 11, fontWeight: fontWeight.bold, letterSpacing: 1.1, textTransform: 'uppercase' },
  coverflowTitle: { color: '#FFFFFF', fontSize: 31, lineHeight: 38, fontWeight: fontWeight.heavy, letterSpacing: -0.4 },
  coverflowNote: { color: '#FFFFFFF2', fontSize: 14, lineHeight: 21, maxWidth: 510 },
  coverflowLink: { paddingTop: 12, marginTop: 5, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#FFFFFF88',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  coverflowLinkText: { color: '#FFFFFF', fontSize: 13, fontWeight: fontWeight.bold },
  coverflowArrow: { flexShrink: 0, width: 48, height: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center', backgroundColor: editorial.ivory, borderWidth: 1, borderColor: editorial.sage },
  coverflowArrowCompact: { width: 40, height: 40, borderRadius: 20 },
  coverflowArrowHover: { backgroundColor: colors.accent, transform: [{ scale: 1.06 }] },
  coverflowDots: { minHeight: 26, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  coverflowDot: { width: 9, height: 9, borderRadius: 8, backgroundColor: editorial.sage, borderWidth: 0 },
  coverflowDotActive: { width: 25, backgroundColor: editorial.forest },
  templateCoverflowActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm, paddingTop: space.xs },
  templateCoverflowAction: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: space.md, borderRadius: 30, borderWidth: 1, borderColor: editorial.sage, backgroundColor: editorial.ivory },
  templateCoverflowActionPrimary: { backgroundColor: editorial.forest, borderColor: editorial.forest },
  templateCoverflowActionText: { color: editorial.forest, fontWeight: fontWeight.bold, fontSize: 13 },
  templateCoverflowActionPrimaryText: { color: editorial.ivory },
  seasonDisclaimer: { color: editorial.ink, fontSize: 12, lineHeight: 18, marginTop: space.sm },
  seasonLayout: { gap: space.lg, alignItems: 'stretch' },
  seasonText: { flex: 1, gap: space.sm, justifyContent: 'center', minWidth: 0 },
  subTitle: { color: editorial.forest, fontWeight: fontWeight.heavy, fontSize: 33 },
  plannerOuter: { backgroundColor: '#EEF2F0', paddingVertical: space.xxl },
  plannerShell: { paddingVertical: space.md },
  planner: { padding: space.md, gap: space.md, borderRadius: 28, backgroundColor: '#E4ECE7', overflow: 'hidden' },
  plannerWide: { flexDirection: 'row', alignItems: 'stretch', padding: 18, gap: 24 },
  plannerCopy: { flex: 0.92, minWidth: 0, justifyContent: 'center', paddingHorizontal: space.lg, paddingVertical: space.xl, gap: space.md },
  plannerEyebrow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  plannerEyebrowText: { color: editorial.green, fontSize: 11, letterSpacing: 1.4, fontWeight: fontWeight.bold },
  plannerLead: { color: editorial.ink, fontSize: 15, lineHeight: 24, maxWidth: 590 },
  plannerFeatures: { gap: 12, paddingVertical: 4 },
  plannerFeature: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  plannerFeatureIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFFB8' },
  plannerFeatureCopy: { flex: 1, minWidth: 0, gap: 2 },
  plannerFeatureTitle: { color: editorial.forest, fontSize: 13, fontWeight: fontWeight.bold },
  plannerFeatureDetail: { color: editorial.ink, fontSize: 12 },
  plannerTitle: { color: editorial.forest, fontSize: 39, lineHeight: 46, letterSpacing: -1.1, fontWeight: fontWeight.heavy, maxWidth: 570 },
  plannerPhoto: { flex: 1.08, minWidth: 0, minHeight: 500, position: 'relative', justifyContent: 'space-between', overflow: 'hidden', borderRadius: 22, backgroundColor: editorial.green },
  plannerPhotoCompact: { minHeight: 375 },
  plannerPhotoLabel: { alignSelf: 'flex-start', margin: space.md, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 30, backgroundColor: '#102B35B8' },
  plannerPhotoLabelText: { color: '#FFFFFF', fontSize: 10, fontWeight: fontWeight.bold, letterSpacing: 1.2 },
  plannerFloatingCard: { margin: space.md, padding: space.md, borderRadius: 18, backgroundColor: '#FFFFFFEB', gap: 10,
    shadowColor: '#102B35', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.16, shadowRadius: 20, elevation: 6 },
  plannerFloatingHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  plannerFloatingKicker: { color: editorial.green, fontSize: 10, fontWeight: fontWeight.bold, letterSpacing: 1.1 },
  plannerFloatingTitle: { color: editorial.forest, fontSize: 18, lineHeight: 24, fontWeight: fontWeight.bold },
  plannerFloatingTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  plannerFloatingTag: { color: editorial.forest, fontSize: 11, fontWeight: fontWeight.semibold, paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 20, borderWidth: 1, borderColor: editorial.sage },
  utilities: { gap: space.md },
  utility: { flex: 1, minWidth: 0, minHeight: 250, padding: space.lg, borderRadius: 20, borderWidth: 1, borderColor: '#E4E8E3',
    backgroundColor: '#FFFFFF', gap: space.sm, shadowColor: '#102B35', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 18, elevation: 3 },
  utilityIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8F0EB' },
  utilityTitle: { color: editorial.forest, fontSize: 18, lineHeight: 24, fontWeight: fontWeight.bold },
  utilityDetail: { color: editorial.ink, fontSize: 13, lineHeight: 20, flex: 1 },
})
