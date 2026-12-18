import { Activity, ActivitySquare, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Droplets, MapPin, Moon, Search, Sun, Sunrise, Sunset, Thermometer, Wind, RefreshCw, type LucideIcon } from 'lucide-react-native'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocalSearchParams } from 'expo-router'
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { AppIcon, Control, ResponsiveContainer } from '../../components/TripUI'
import { Text, TextInput, brandFont, useBrandFonts } from '../../components/Typography'
import { GeoapifyAttribution } from '../catalog/PlaceDetails'
import { mapService, type PlaceSuggestion } from '../../services/maps'
import { colors, fontWeight, space } from '../../theme'
import { DynamicWeatherBackground } from './DynamicWeatherBackground'
import { getWeatherCache, loadWeatherForecast, setWeatherCache, weatherLocationKey, type WeatherForecast, type WeatherLocation, type WeatherSnapshot } from './weatherApi'
import { buildTravelWeatherAdvice, resolveWeatherTheme, resolveWeatherVisualState, type WeatherVisualState } from './weatherVisual'

const home: WeatherLocation = { name: 'Hà Nội', region: 'Việt Nam', latitude: 21.0285, longitude: 105.8542 }
const weatherCodes: Record<number, { label: string; icon: LucideIcon }> = {
  0: { label: 'Trời quang', icon: Sun }, 1: { label: 'Ít mây', icon: CloudSun }, 2: { label: 'Có mây rải rác', icon: CloudSun }, 3: { label: 'Nhiều mây', icon: Cloud },
  45: { label: 'Sương mù', icon: CloudFog }, 48: { label: 'Sương mù đóng băng', icon: CloudFog }, 51: { label: 'Mưa phùn nhẹ', icon: CloudDrizzle }, 53: { label: 'Mưa phùn', icon: CloudDrizzle }, 55: { label: 'Mưa phùn dày', icon: CloudDrizzle },
  56: { label: 'Mưa phùn lạnh', icon: CloudSnow }, 57: { label: 'Mưa phùn lạnh dày', icon: CloudSnow }, 61: { label: 'Mưa nhẹ', icon: CloudRain }, 63: { label: 'Mưa vừa', icon: CloudRain }, 65: { label: 'Mưa lớn', icon: CloudRain },
  66: { label: 'Mưa lạnh', icon: CloudSnow }, 67: { label: 'Mưa lạnh lớn', icon: CloudSnow }, 71: { label: 'Tuyết nhẹ', icon: CloudSnow }, 73: { label: 'Tuyết vừa', icon: CloudSnow }, 75: { label: 'Tuyết lớn', icon: CloudSnow }, 77: { label: 'Mưa tuyết', icon: CloudSnow },
  80: { label: 'Mưa rào nhẹ', icon: CloudRain }, 81: { label: 'Mưa rào', icon: CloudRain }, 82: { label: 'Mưa rào lớn', icon: CloudRain }, 85: { label: 'Tuyết rào nhẹ', icon: CloudSnow }, 86: { label: 'Tuyết rào lớn', icon: CloudSnow },
  95: { label: 'Dông', icon: CloudLightning }, 96: { label: 'Dông, mưa đá nhẹ', icon: CloudLightning }, 99: { label: 'Dông, mưa đá', icon: CloudLightning },
}

function weatherCondition(code: number, isDay: boolean) {
  if (code === 0) return { label: 'Trời quang', icon: isDay ? Sun : Moon }
  if (code === 1 || code === 2) return { label: weatherCodes[code].label, icon: isDay ? CloudSun : CloudMoon }
  return weatherCodes[code] ?? { label: 'Chưa xác định', icon: Cloud }
}

function dayLabel(date: string) {
  return new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${date.slice(0, 10)}T12:00:00Z`))
}
function clockLabel(value: string) { return value.slice(11, 16) }
function fetchedTimeLabel(value: number, timezone: string) {
  try { return new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: timezone }).format(new Date(value)) }
  catch { return new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) }
}
function directionLabel(degrees?: number) {
  if (degrees == null || !Number.isFinite(degrees)) return undefined
  const points = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc']
  return points[Math.round(degrees / 45) % points.length]
}
function todayIndex(forecast: WeatherForecast) {
  const index = forecast.daily.time.indexOf(forecast.current.time.slice(0, 10))
  return index >= 0 ? index : 0
}
function nearestHourIndex(forecast: WeatherForecast) {
  const index = forecast.hourly.time.findIndex(time => time > forecast.current.time)
  return index < 0 ? Math.max(0, forecast.hourly.time.length - 1) : Math.max(0, index - 1)
}
function hourlyEntries(forecast: WeatherForecast) {
  const current = forecast.current
  const firstFuture = forecast.hourly.time.findIndex(time => time > current.time)
  const future = (firstFuture < 0 ? [] : forecast.hourly.time.slice(firstFuture, firstFuture + 11)).map((time, index) => {
    const i = firstFuture + index
    return { key: time, label: clockLabel(time), temperature: forecast.hourly.temperature_2m[i], code: forecast.hourly.weather_code[i],
      isDay: forecast.hourly.is_day?.[i] === 1, rain: forecast.hourly.precipitation_probability?.[i] }
  })
  return [{ key: `current-${current.time}`, label: 'Hiện tại', temperature: current.temperature_2m, code: current.weather_code,
    isDay: current.is_day === 1, rain: undefined as number | undefined }, ...future]
}

export function WeatherPage() {
  const { width } = useWindowDimensions()
  const compact = width < 900
  const narrow = width < 430
  const fontsReady = useBrandFonts()
  const params = useLocalSearchParams<{ latitude?: string; longitude?: string; name?: string; destination?: string }>()
  const destination = typeof params.destination === 'string' ? params.destination.trim().slice(0, 120) : ''
  const [location, setLocation] = useState<WeatherLocation | null>(() => {
    const name = typeof params.name === 'string' ? params.name.trim().slice(0, 180) : ''
    const latitude = typeof params.latitude === 'string' && params.latitude.trim() ? Number(params.latitude) : NaN
    const longitude = typeof params.longitude === 'string' && params.longitude.trim() ? Number(params.longitude) : NaN
    if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180)
      return destination ? null : home
    return { name, region: '', latitude, longitude }
  })
  const [draft, setDraft] = useState(destination)
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([])
  const [searchBusy, setSearchBusy] = useState(false)
  const [searchMessage, setSearchMessage] = useState('')
  const [snapshot, setSnapshot] = useState<WeatherSnapshot>()
  const [requestState, setRequestState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const query = draft.trim()
    if (query.length < 2) { setSuggestions([]); setSearchMessage(''); setSearchBusy(false); return }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setSearchBusy(true); setSearchMessage('')
      void mapService.autocomplete(query, controller.signal).then(items => {
        if (!controller.signal.aborted) setSuggestions(items.slice(0, 5))
      }).catch(() => {
        if (!controller.signal.aborted) { setSuggestions([]); setSearchMessage('Không tìm được địa điểm. Kiểm tra kết nối rồi thử lại.') }
      }).finally(() => { if (!controller.signal.aborted) setSearchBusy(false) })
    }, 350)
    return () => { clearTimeout(timer); controller.abort() }
  }, [draft])

  useEffect(() => {
    if (!location) return
    const controller = new AbortController()
    const cached = getWeatherCache(location)
    if (cached) setSnapshot({ location, forecast: cached.forecast, fetchedAt: cached.fetchedAt, stale: true })
    setRequestState('loading'); setError('')
    void loadWeatherForecast(location, controller.signal).then(forecast => {
      if (controller.signal.aborted) return
      const fetchedAt = Date.now()
      setWeatherCache(location, forecast, fetchedAt)
      setSnapshot({ location, forecast, fetchedAt, stale: false })
      setRequestState('ready')
    }).catch(failure => {
      if (controller.signal.aborted) return
      const fallback = getWeatherCache(location)
      if (fallback) setSnapshot({ location, forecast: fallback.forecast, fetchedAt: fallback.fetchedAt, stale: true })
      setError(failure instanceof Error ? failure.message : 'Không tải được dự báo thời tiết.')
      setRequestState('error')
    })
    return () => controller.abort()
  }, [location, retry])

  const selectedLocationKey = location ? weatherLocationKey(location) : ''
  const displayedLocationKey = snapshot ? weatherLocationKey(snapshot.location) : ''
  const updatingDifferentPlace = requestState === 'loading' && !!snapshot && displayedLocationKey !== selectedLocationKey
  const activeForecast = snapshot?.forecast
  const current = activeForecast?.current
  const isDay = current?.is_day === 1
  const visualState: WeatherVisualState = current
    ? resolveWeatherVisualState(current.weather_code, isDay, current.cloud_cover, current.precipitation)
    : 'unknown'
  const theme = resolveWeatherTheme(visualState, isDay)
  const condition = current ? weatherCondition(current.weather_code, isDay) : null
  const CurrentIcon = condition?.icon ?? Cloud
  const today = activeForecast ? todayIndex(activeForecast) : 0
  const currentHigh = activeForecast?.daily.temperature_2m_max[today]
  const currentLow = activeForecast?.daily.temperature_2m_min[today]
  const hours = useMemo(() => activeForecast ? hourlyEntries(activeForecast) : [], [activeForecast])

  function choosePlace(place: PlaceSuggestion) {
    if (place.latitude == null || place.longitude == null) { setSearchMessage('Địa điểm chưa có tọa độ để tra cứu thời tiết.'); return }
    setLocation({ name: place.name, region: place.country ?? place.region ?? '', latitude: place.latitude, longitude: place.longitude })
    setDraft(''); setSuggestions([]); setSearchMessage('')
  }
  function submitSearch() {
    const query = draft.trim()
    if (query.length < 2) { setSearchMessage('Nhập ít nhất 2 ký tự để tìm địa điểm.'); return }
    if (suggestions[0]) { choosePlace(suggestions[0]); return }
    if (searchBusy) { setSearchMessage('Đang tìm địa điểm. Hãy chọn kết quả khi danh sách hiện ra.'); return }
    setSearchMessage('Không có kết quả phù hợp. Hãy thử tên thành phố hoặc quốc gia khác.')
  }

  const details = current && activeForecast ? [
    { icon: Thermometer, label: 'Cảm giác', value: `${Math.round(current.apparent_temperature)}°C` },
    { icon: Droplets, label: 'Độ ẩm', value: finite(current.relative_humidity_2m, value => `${Math.round(value)}%`) },
    { icon: Wind, label: 'Tốc độ gió', value: finite(current.wind_speed_10m, value => `${Math.round(value)} km/h`) },
    { icon: Wind, label: 'Hướng gió', value: directionLabel(current.wind_direction_10m) },
    { icon: Wind, label: 'Gió giật', value: finite(current.wind_gusts_10m, value => `${Math.round(value)} km/h`) },
    { icon: CloudRain, label: 'Mưa hiện tại', value: finite(current.precipitation, value => `${value} mm`) },
    { icon: Cloud, label: 'Mây che phủ', value: finite(current.cloud_cover, value => `${Math.round(value)}%`) },
    { icon: ActivitySquare, label: 'Áp suất', value: finite(current.pressure_msl, value => `${Math.round(value)} hPa`) },
    { icon: Sun, label: 'UV tối đa hôm nay', value: finite(activeForecast.daily.uv_index_max?.[today], value => value.toFixed(1)) },
    { icon: Sunrise, label: 'Bình minh', value: activeForecast.daily.sunrise?.[today] ? clockLabel(activeForecast.daily.sunrise[today]) : undefined },
    { icon: Sunset, label: 'Hoàng hôn', value: activeForecast.daily.sunset?.[today] ? clockLabel(activeForecast.daily.sunset[today]) : undefined },
    { icon: Activity, label: 'Tầm nhìn', value: finite(activeForecast.hourly.visibility?.[nearestHourIndex(activeForecast)], value => `${(value / 1000).toFixed(1)} km`) },
  ].filter(item => item.value != null) : []

  const probability = hours.slice(1).map(item => item.rain).filter((value): value is number => value != null && Number.isFinite(value))
  const rainChance = probability?.length ? Math.max(...probability) : undefined
  const advice = current ? buildTravelWeatherAdvice(visualState, current.temperature_2m) : []
  if (rainChance != null && rainChance >= 50 && !['drizzle', 'rain', 'heavy-rain', 'thunderstorm', 'sleet'].includes(visualState)) {
    advice.unshift(`Khả năng mưa trong các giờ tới lên đến ${rainChance}%; cân nhắc mang ô.`)
  }

  return <View style={styles.root}>
    <DynamicWeatherBackground state={visualState} isDay={isDay} />
    <ResponsiveContainer style={styles.content}>
      <View style={[styles.topRow, compact && styles.topRowCompact]}>
        <View style={styles.headingBlock}>
          <Text style={[styles.kicker, { color: theme.accent }]}>TRIPMIND WEATHER</Text>
          <Text accessibilityRole="header" style={[styles.heading, { color: theme.ink }, fontsReady && { fontFamily: brandFont.display }]}>Thời tiết tại điểm đến</Text>
          <Text style={[styles.lead, { color: theme.muted }]}>Dự báo địa phương để chuẩn bị hành trình phù hợp.</Text>
        </View>
        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <AppIcon icon={Search} color={colors.mid} size={20} />
            <TextInput value={draft} onChangeText={setDraft} maxLength={120} placeholder="Tìm thành phố, quốc gia…" placeholderTextColor="#718395"
              accessibilityLabel="Tìm thời tiết theo thành phố hoặc quốc gia" returnKeyType="search" enterKeyHint="search" autoCorrect={false}
              onSubmitEditing={submitSearch} style={styles.searchInput} />
            {searchBusy && <ActivityIndicator color={colors.primary} />}
            <Control accessibilityRole="button" accessibilityLabel="Tìm địa điểm" onPress={submitSearch} style={styles.searchButton}>
              <AppIcon icon={Search} color="#FFFFFF" size={18} />
              {!narrow && <Text style={styles.searchButtonText}>Tìm</Text>}
            </Control>
          </View>
          {suggestions.length > 0 && <View style={styles.suggestionList}>
            {suggestions.map(place => <Control key={place.externalId} accessibilityRole="button"
              accessibilityLabel={`Xem thời tiết tại ${place.name}, ${place.country ?? place.region ?? place.address ?? ''}`}
              onPress={() => choosePlace(place)} style={styles.suggestion}>
              <AppIcon icon={MapPin} size={17} color={colors.primary} />
              <View style={styles.suggestionCopy}>
                <Text style={styles.suggestionName}>{place.name}</Text>
                <Text style={styles.suggestionAddress} numberOfLines={1}>{place.country ?? place.region ?? place.address ?? 'Địa điểm'}</Text>
              </View>
            </Control>)}
            <GeoapifyAttribution />
          </View>}
          {!!searchMessage && <Text accessibilityRole="alert" style={styles.searchMessage}>{searchMessage}</Text>}
        </View>
      </View>

      {!!snapshot && (updatingDifferentPlace || (requestState === 'loading' && snapshot.stale) || (requestState === 'error' && !!error)) &&
        <View accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
          <Text style={[styles.noticeText, { color: theme.ink }]}>
            {updatingDifferentPlace
              ? `Đang tải thời tiết cho ${location?.name}; bên dưới vẫn là dữ liệu của ${snapshot.location.name}.`
              : requestState === 'error'
                ? `${error} Đang giữ dữ liệu gần nhất của ${snapshot.location.name}.`
                : `Đang làm mới dữ liệu của ${snapshot.location.name}; thông tin hiện tại được tải lúc ${fetchedTimeLabel(snapshot.fetchedAt, snapshot.forecast.timezone)}.`}
          </Text>
        </View>}

      {current && activeForecast && snapshot ? <>
        <View style={[styles.currentCard, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
          <View style={[styles.currentTop, compact && styles.currentTopCompact]}>
            <View style={styles.placeBlock}>
              <View style={styles.placeLine}><AppIcon icon={MapPin} color={theme.accent} size={18} />
                <Text style={[styles.placeName, { color: theme.ink }]} numberOfLines={1}>{snapshot.location.name}</Text>
              </View>
              <Text style={[styles.placeRegion, { color: theme.muted }]} numberOfLines={1}>{snapshot.location.region || 'Điểm đến đã chọn'}</Text>
              <Text style={[styles.localTime, { color: theme.muted }]}>{dayLabel(current.time)} · Giờ địa phương {clockLabel(current.time)} · {activeForecast.timezone.replaceAll('_', ' ')}</Text>
            </View>
            <Control accessibilityRole="button" accessibilityLabel="Làm mới dự báo thời tiết" onPress={() => setRetry(value => value + 1)} style={styles.refreshButton}>
              <AppIcon icon={RefreshCw} size={16} color={theme.ink} /><Text style={[styles.refreshText, { color: theme.ink }]}>Làm mới</Text>
            </Control>
          </View>
          <View style={[styles.currentContent, compact && styles.currentContentCompact]}>
            <View style={styles.temperatureColumn}>
              <View style={styles.temperatureLine}>
                <Text accessibilityLabel={`${Math.round(current.temperature_2m)} độ C`} style={[styles.temperature, { color: theme.ink }, fontsReady && { fontFamily: brandFont.regular }]}>{Math.round(current.temperature_2m)}°</Text>
                <View style={styles.conditionBlock}>
                  <AppIcon icon={CurrentIcon} size={42} color={theme.accent} />
                  <Text style={[styles.condition, { color: theme.ink }]}>{condition?.label}</Text>
                </View>
              </View>
              <View style={styles.highLowRow}>
                <Text style={[styles.highLow, { color: theme.muted }]}>Cảm giác {Math.round(current.apparent_temperature)}°</Text>
                {currentHigh != null && <Text style={[styles.highLow, { color: theme.muted }]}>Cao nhất {Math.round(currentHigh)}°</Text>}
                {currentLow != null && <Text style={[styles.highLow, { color: theme.muted }]}>Thấp nhất {Math.round(currentLow)}°</Text>}
              </View>
              <Text style={[styles.updated, { color: theme.muted }]}>{snapshot.stale || requestState !== 'ready' ? 'Dữ liệu gần nhất' : 'Dữ liệu thời tiết'} · tải lúc {fetchedTimeLabel(snapshot.fetchedAt, activeForecast.timezone)}</Text>
            </View>
            <View style={[styles.currentSummary, compact && styles.currentSummaryCompact]}>
              <MiniStat icon={Droplets} label="Độ ẩm" value={`${Math.round(current.relative_humidity_2m)}%`} theme={theme} />
              <MiniStat icon={Wind} label="Gió" value={`${Math.round(current.wind_speed_10m)} km/h`} theme={theme} />
              <MiniStat icon={CloudRain} label="Mưa hiện tại" value={`${current.precipitation} mm`} theme={theme} />
            </View>
          </View>
        </View>

        <WeatherSection title="Dự báo theo giờ" hint={`${hours.length} mốc có dữ liệu · địa phương`} theme={theme}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hourlyRow}>
            {hours.map(item => {
              const meta = weatherCondition(item.code, item.isDay); const Icon = meta.icon
              return <View key={item.key} style={[styles.hourCard, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
                <Text style={[styles.hourTime, { color: theme.muted }]}>{item.label}</Text>
                <AppIcon icon={Icon} color={theme.accent} size={24} />
                <Text style={[styles.hourTemp, { color: theme.ink }]}>{Math.round(item.temperature)}°</Text>
                {item.rain != null && <Text style={[styles.hourRain, { color: theme.muted }]}>{Math.round(item.rain)}% mưa</Text>}
              </View>
            })}
          </ScrollView>
        </WeatherSection>

        <WeatherSection title="Dự báo nhiều ngày" hint={`${activeForecast.daily.time.length} ngày · Open‑Meteo`} theme={theme}>
          <View style={[styles.dailyList, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
            {activeForecast.daily.time.map((date, index) => {
              const item = weatherCondition(activeForecast.daily.weather_code[index], true); const Icon = item.icon
              const low = activeForecast.daily.temperature_2m_min[index]
              const high = activeForecast.daily.temperature_2m_max[index]
              const minAll = Math.min(...activeForecast.daily.temperature_2m_min)
              const maxAll = Math.max(...activeForecast.daily.temperature_2m_max)
              const span = Math.max(1, maxAll - minAll)
              const offset = Math.max(0, Math.min(100, ((low - minAll) / span) * 100))
              const range = Math.max(5, Math.min(100 - offset, ((high - low) / span) * 100))
              return <View key={date} style={[styles.dailyRow, narrow && styles.dailyRowNarrow, { borderBottomColor: theme.glassBorder }]}>
                <Text style={[styles.dailyDate, narrow && styles.dailyDateNarrow, { color: theme.ink }]}>{index === 0 ? 'Hôm nay' : dayLabel(date)}</Text>
                <View style={styles.dailyWeather}><AppIcon icon={Icon} color={theme.accent} size={20} /><Text style={[styles.dailyConditionText, { color: theme.muted }]} numberOfLines={1}>{item.label}</Text></View>
                {activeForecast.daily.precipitation_probability_max?.[index] != null &&
                  <Text style={[styles.dailyRain, narrow && styles.dailyRainNarrow, { color: theme.muted }]}>{Math.round(activeForecast.daily.precipitation_probability_max[index])}%</Text>}
                <Text style={[styles.dailyLow, narrow && styles.dailyTempNarrow, { color: theme.muted }]}>{Math.round(low)}°</Text>
                <View style={[styles.rangeTrack, narrow && styles.rangeTrackNarrow]}><View style={[styles.rangeFill, { left: `${offset}%`, width: `${range}%`, backgroundColor: theme.accent }]} /></View>
                <Text style={[styles.dailyHigh, narrow && styles.dailyTempNarrow, { color: theme.ink }]}>{Math.round(high)}°</Text>
              </View>
            })}
          </View>
        </WeatherSection>

        {!!details.length && <WeatherSection title="Chi tiết thời tiết" hint="Chỉ số do nguồn dự báo cung cấp" theme={theme}>
          <View style={styles.detailsGrid}>
            {details.map(item => <View key={item.label} style={[styles.detailCard, narrow && styles.detailCardNarrow,
              { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
              <AppIcon icon={item.icon} color={theme.accent} size={19} />
              <Text style={[styles.detailLabel, { color: theme.muted }]}>{item.label}</Text>
              <Text style={[styles.detailValue, { color: theme.ink }]}>{item.value}</Text>
            </View>)}
          </View>
        </WeatherSection>}

        {!!advice.length && <WeatherSection title="Chuẩn bị cho hành trình" hint="Gợi ý dựa trên dự báo hiện tại" theme={theme}>
          <View style={[styles.adviceCard, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
            {advice.map((tip, index) => <View key={`${index}-${tip}`} style={styles.adviceRow}>
              <View style={[styles.adviceDot, { backgroundColor: theme.accent }]} />
              <Text style={[styles.adviceText, { color: theme.ink }]}>{tip}</Text>
            </View>)}
          </View>
        </WeatherSection>}

        <Text style={[styles.attribution, { color: theme.muted }]}>Nguồn dữ liệu: <Text accessibilityRole="link" onPress={() => { void Linking.openURL('https://open-meteo.com/') }} style={[styles.attributionLink, { color: theme.ink }]}>Open‑Meteo</Text> · Tọa độ địa điểm từ Geoapify. Dự báo có thể thay đổi.</Text>
      </> : !location ? <View style={[styles.emptyWeather, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
        <MapPin size={34} color={theme.muted} />
        <Text style={[styles.emptyTitle, { color: theme.ink }]}>Chọn địa điểm để xem dự báo</Text>
        <Text style={[styles.emptyCopy, { color: theme.muted }]}>Lịch trình chưa lưu tọa độ. Chọn thành phố hoặc khu vực trong danh sách tìm kiếm.</Text>
      </View> : requestState === 'loading' ? <View style={[styles.emptyWeather, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
        <ActivityIndicator color={theme.ink} size="large" />
        <Text style={[styles.emptyTitle, { color: theme.ink }]}>Đang tải thời tiết tại {location.name}…</Text>
        <Text style={[styles.emptyCopy, { color: theme.muted }]}>Nguồn dữ liệu thời tiết đang được kiểm tra.</Text>
      </View> : <View accessibilityRole="alert" style={[styles.emptyWeather, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
        <Cloud size={38} color={theme.muted} strokeWidth={1.3} />
        <Text style={[styles.emptyTitle, { color: theme.ink }]}>Chưa có dữ liệu thời tiết</Text>
        <Text style={[styles.emptyCopy, { color: theme.muted }]}>{error || 'Nguồn dữ liệu chưa phản hồi.'}</Text>
        <Control accessibilityRole="button" onPress={() => setRetry(value => value + 1)} style={styles.retryButton}>
          <AppIcon icon={RefreshCw} color="#FFFFFF" size={16} /><Text style={styles.retryText}>Thử lại</Text>
        </Control>
      </View>}
    </ResponsiveContainer>
  </View>
}

function finite(value: number | undefined, format: (value: number) => string) {
  return value != null && Number.isFinite(value) ? format(value) : undefined
}

function MiniStat({ icon, label, value, theme }: { icon: LucideIcon; label: string; value: string; theme: ReturnType<typeof resolveWeatherTheme> }) {
  return <View style={[styles.miniStat, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
    <AppIcon icon={icon} color={theme.accent} size={17} /><Text style={[styles.miniLabel, { color: theme.muted }]}>{label}</Text>
    <Text style={[styles.miniValue, { color: theme.ink }]}>{value}</Text>
  </View>
}

function WeatherSection({ title, hint, theme, children }: { title: string; hint: string; theme: ReturnType<typeof resolveWeatherTheme>; children: ReactNode }) {
  return <View style={styles.section}>
    <View style={styles.sectionHeader}><Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.ink }]}>{title}</Text>
      <Text style={[styles.sectionHint, { color: theme.muted }]}>{hint}</Text></View>
    {children}
  </View>
}

const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', position: 'relative', overflow: 'hidden' },
  content: { paddingTop: space.xl, paddingBottom: space.xxl, gap: space.lg },
  topRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.xl, zIndex: 5 },
  topRowCompact: { flexDirection: 'column', alignItems: 'stretch', gap: space.md },
  headingBlock: { flex: 1, gap: 5 },
  kicker: { fontSize: 11, letterSpacing: 1.8, fontWeight: fontWeight.bold },
  heading: { fontSize: 32, lineHeight: 39, letterSpacing: -0.7, fontWeight: fontWeight.heavy },
  lead: { fontSize: 14, lineHeight: 22, maxWidth: 520 },
  searchWrap: { width: '100%', maxWidth: 460, position: 'relative', zIndex: 10 },
  searchBox: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md, paddingRight: 6,
    borderWidth: 1, borderColor: '#FFFFFFE6', borderRadius: 17, backgroundColor: '#FFFFFFF2', ...{ boxShadow: '0px 8px 28px rgba(16,43,53,0.13)' } },
  searchInput: { flex: 1, minWidth: 0, minHeight: 48, color: colors.dark, fontSize: 15 },
  searchButton: { minHeight: 44, minWidth: 48, paddingHorizontal: space.sm, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: colors.primary },
  searchButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: fontWeight.bold },
  suggestionList: { position: 'absolute', top: 64, left: 0, right: 0, padding: space.xs, backgroundColor: colors.paper,
    borderRadius: 16, borderWidth: 1, borderColor: colors.line, ...{ boxShadow: '0px 12px 32px rgba(16,45,58,0.18)' } },
  suggestion: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: 11, paddingHorizontal: space.sm },
  suggestionCopy: { flex: 1, minWidth: 0 }, suggestionName: { color: colors.dark, fontWeight: fontWeight.bold },
  suggestionAddress: { color: colors.secondary, fontSize: 12 }, searchMessage: { color: '#8E2A26', fontSize: 12, paddingTop: space.xs },
  notice: { borderWidth: 1, borderRadius: 14, padding: space.md }, noticeText: { fontSize: 13, lineHeight: 20 },
  currentCard: { borderWidth: 1, borderRadius: 24, padding: space.xl, gap: space.lg, ...{ boxShadow: '0px 16px 44px rgba(12,36,51,0.12)' } },
  currentTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.md },
  currentTopCompact: { alignItems: 'center' }, placeBlock: { flex: 1, minWidth: 0, gap: 3 },
  placeLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs }, placeName: { fontSize: 18, fontWeight: fontWeight.bold, flexShrink: 1 },
  placeRegion: { fontSize: 13, marginLeft: 24 }, localTime: { fontSize: 12, marginTop: 4 },
  refreshButton: { minHeight: 42, paddingHorizontal: space.md, flexDirection: 'row', gap: space.xs, alignItems: 'center', borderRadius: 24,
    backgroundColor: '#FFFFFF44', borderWidth: 1, borderColor: '#FFFFFF66' }, refreshText: { fontSize: 12, fontWeight: fontWeight.bold },
  currentContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.xl },
  currentContentCompact: { flexDirection: 'column', alignItems: 'stretch', gap: space.md }, temperatureColumn: { flex: 1, gap: space.xs, minWidth: 220 },
  temperatureLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.lg },
  temperature: { fontSize: 96, lineHeight: 110, fontWeight: '300', letterSpacing: -5 },
  conditionBlock: { alignItems: 'center', gap: 4 }, condition: { fontSize: 14, fontWeight: fontWeight.bold },
  highLowRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md }, highLow: { fontSize: 13, fontWeight: fontWeight.semibold },
  updated: { fontSize: 11, paddingTop: 5 }, currentSummary: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'flex-end', maxWidth: 460 },
  currentSummaryCompact: { justifyContent: 'flex-start', maxWidth: '100%' }, miniStat: { minWidth: 120, flexGrow: 1, borderRadius: 15, borderWidth: 1, padding: space.md, gap: 5 },
  miniLabel: { fontSize: 11 }, miniValue: { fontSize: 17, fontWeight: fontWeight.bold },
  section: { gap: space.sm }, sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: space.xs },
  sectionTitle: { fontSize: 21, fontWeight: fontWeight.heavy }, sectionHint: { fontSize: 11 }, hourlyRow: { gap: space.sm, paddingVertical: space.xs },
  hourCard: { width: 105, minHeight: 140, justifyContent: 'center', alignItems: 'center', gap: space.sm, borderWidth: 1, borderRadius: 17, padding: space.sm },
  hourTime: { fontSize: 11, fontWeight: fontWeight.semibold, textAlign: 'center' }, hourTemp: { fontSize: 20, fontWeight: fontWeight.bold }, hourRain: { fontSize: 10 },
  dailyList: { borderWidth: 1, borderRadius: 18, paddingHorizontal: space.md }, dailyRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  dailyRowNarrow: { minHeight: 58, gap: 5 },
  dailyDate: { width: 70, fontSize: 12, fontWeight: fontWeight.bold }, dailyWeather: { flex: 1, minWidth: 76, flexDirection: 'row', alignItems: 'center', gap: 5 },
  dailyDateNarrow: { width: 52, fontSize: 10 }, dailyConditionText: { fontSize: 11, flexShrink: 1 }, dailyRain: { width: 34, textAlign: 'right', fontSize: 11 },
  dailyRainNarrow: { width: 24, fontSize: 10 }, dailyLow: { width: 34, textAlign: 'right', fontSize: 13 }, dailyTempNarrow: { width: 25, fontSize: 11 },
  rangeTrack: { position: 'relative', width: 72, height: 5, borderRadius: 99, backgroundColor: '#FFFFFF88', overflow: 'hidden' },
  rangeTrackNarrow: { width: 40 },
  rangeFill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 99 }, dailyHigh: { width: 34, textAlign: 'right', fontSize: 13, fontWeight: fontWeight.bold },
  detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }, detailCard: { width: '31.7%', minWidth: 155, flexGrow: 1, borderWidth: 1, borderRadius: 16, padding: space.md, gap: 7 },
  detailCardNarrow: { width: '48%', minWidth: 140 }, detailLabel: { fontSize: 11 }, detailValue: { fontSize: 16, fontWeight: fontWeight.bold },
  adviceCard: { borderWidth: 1, borderRadius: 17, padding: space.md, gap: space.sm }, adviceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  adviceDot: { width: 7, height: 7, borderRadius: 9, marginTop: 7 }, adviceText: { flex: 1, fontSize: 13, lineHeight: 20 },
  attribution: { fontSize: 11, lineHeight: 18, paddingTop: space.xs }, attributionLink: { fontWeight: fontWeight.bold, textDecorationLine: 'underline' },
  emptyWeather: { minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xl, borderWidth: 1, borderRadius: 22 },
  emptyTitle: { fontSize: 19, fontWeight: fontWeight.bold, textAlign: 'center' }, emptyCopy: { fontSize: 13, textAlign: 'center', maxWidth: 560, lineHeight: 20 },
  retryButton: { minHeight: 44, paddingHorizontal: space.md, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: space.xs, backgroundColor: colors.primary },
  retryText: { color: '#FFFFFF', fontWeight: fontWeight.bold, fontSize: 13 },
})
