import axios from 'axios'
import { Bike, CarFront, Footprints, MapPin, Route, Scooter } from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from 'react-native'
import { AppIcon, Control } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import { coordinate, mapService, type DayRoute, type Gap, type MapStop, type RouteMode, type TripMapData } from '../../services/maps'
import { tripError, type TripDetail } from '../../services/trips'
import { colors, fontWeight, space } from '../../theme'
import { CatalogMessage } from '../catalog/EditorialUI'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { Chip, dateLabel, Message, transports, ui } from '../trips/TripControls'
import { DirectionsLink } from './DirectionsLink'
import { MapCanvas } from './MapCanvas'
import type { Marker } from './mapStyle'

const modes = { CAR: CarFront, MOTORBIKE: Scooter, WALK: Footprints, BIKE: Bike } as const
const modeIds = Object.keys(modes) as RouteMode[]
const all = 'all'
const gapLabels: Record<Gap['reason'], string> = {
  MISSING_COORDINATES: 'Thiếu tọa độ',
  NO_ROUTE: 'Không có tuyến đường phù hợp',
  PROVIDER_UNAVAILABLE: 'Dịch vụ định tuyến chưa trả kết quả',
}
const formatNumber = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

function distance(meters: number) {
  return meters < 1000 ? formatNumber.format(Math.round(meters)) + ' m' : formatNumber.format(meters / 1000) + ' km'
}

function duration(seconds: number) {
  if (seconds > 0 && seconds < 60) return 'Dưới 1 phút'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return minutes + ' phút'
  const remainder = minutes % 60
  return Math.floor(minutes / 60) + ' giờ' + (remainder ? ' ' + remainder + ' phút' : '')
}

export function TripMap({ trip }: { trip: TripDetail }) {
  const id = trip.trip.id
  const version = trip.trip.version
  const load = useCallback((signal: AbortSignal) => mapService.trip(id, signal), [id])
  const map = useCatalogResource(load)
  if (map.status !== 'ready') return <CatalogMessage loading={map.status === 'loading'}
    message={map.status === 'loading' ? 'Đang tải dữ liệu bản đồ…' : map.message}
    retry={map.status === 'error' && !map.missing ? map.retry : undefined} />
  const preferred = trip.transportMode
  const mode = preferred && preferred in modes ? preferred as RouteMode : 'CAR'
  return <TripMapContents key={id + ':' + version + ':' + map.data.version} data={map.data} trip={trip}
    preferredMode={mode} reload={map.retry} />
}

function TripMapContents({ data, trip, preferredMode, reload }: { data: TripMapData; trip: TripDetail; preferredMode: RouteMode; reload: () => void }) {
  const { width } = useWindowDimensions()
  const split = width >= 1024
  const [dayId, setDayId] = useState(all)
  const [mode, setMode] = useState(preferredMode)
  const [selected, setSelected] = useState<string>()
  const [expanded, setExpanded] = useState(false)
  const [showSaved, setShowSaved] = useState(false)
  const [state, setState] = useState<{ busy?: boolean; error?: string; stale?: boolean }>({})
  const [routes, setRoutes] = useState<Record<string, DayRoute>>({})
  const request = useRef<AbortController>(undefined)
  const day = data.days.find(item => item.id === dayId)
  const routeKey = dayId + ':' + mode
  const route = routes[routeKey]
  const points = useMemo<Marker[]>(() => {
    const visible = day ? [day] : data.days
    const stops = visible.flatMap(item => item.stops.flatMap((stop, i) => {
      const position = coordinate(stop.latitude, stop.longitude)
      const label = String(i + 1)
      return position ? [{ id: stop.id, label, title: 'Điểm ' + label + ': ' + stop.title, position,
        kind: stop.status === 'SKIPPED' ? 'skipped' as const : 'stop' as const }] : []
    }))
    const occupied = new Set(stops.map(stop => stop.position.join(',')))
    const saved = !day || showSaved ? data.savedPlaces.flatMap(point => {
      const position = coordinate(point.latitude, point.longitude)
      return position && !occupied.has(position.join(',')) ? [{
        id: 'saved:' + point.id, label: '◆', title: point.name, position, kind: 'saved' as const,
      }] : []
    }) : []
    return [...stops, ...saved]
  }, [data, day, showSaved])
  const selectedPoint = points.find(point => point.id === selected)
  const selectedStop = data.days.flatMap(item => item.stops).find(stop => stop.id === selected)
  const selectedSaved = data.savedPlaces.find(point => 'saved:' + point.id === selected)
  const regionNames = data.destinations.map(region => region.name).join(' · ')
  const fallbackStop = data.days.flatMap(item => item.stops).find(stop => coordinate(stop.latitude, stop.longitude))
  const routeParts = (trip.trip.destinations ?? regionNames).split(',').map(part => part.trim()).filter(Boolean)
  const fallbackPosition = fallbackStop ? coordinate(fallbackStop.latitude, fallbackStop.longitude) ?? undefined : undefined
  const mapFallback = {
    destination: {
      id: data.destinations[0]?.id,
      name: fallbackStop?.placeName || data.destinations[0]?.name || routeParts[0] || regionNames,
      region: regionNames || null,
      country: routeParts.length > 1 ? routeParts[routeParts.length - 1] : null,
      latitude: fallbackStop?.latitude,
      longitude: fallbackStop?.longitude,
    },
    preferredUrl: trip.trip.coverUrl ?? trip.days.flatMap(item => item.activities).find(activity => activity.imageUrl)?.imageUrl
      ?? trip.savedPlaces.find(point => point.imageUrl)?.imageUrl,
    position: fallbackPosition,
  }
  const stops = day?.stops.filter(stop => stop.status !== 'SKIPPED') ?? []
  const routable = stops.some((stop, i) => i > 0 && coordinate(stops[i - 1].latitude, stops[i - 1].longitude)
    && coordinate(stop.latitude, stop.longitude))

  useEffect(() => () => request.current?.abort(), [])

  function cancel() {
    request.current?.abort()
    request.current = undefined
    setState({})
  }

  async function calculate() {
    if (!day || request.current) return
    const controller = new AbortController()
    request.current = controller
    setState({ busy: true })
    setRoutes(current => {
      const next = { ...current }
      delete next[routeKey]
      return next
    })
    try {
      const result = await mapService.route(data.tripId, day.id, data.version, mode, controller.signal)
      if (controller.signal.aborted) return
      if (result.version !== data.version || result.dayId !== day.id || result.mode !== mode) {
        setState({ error: 'Lịch trình đã thay đổi. Hãy tải lại dữ liệu bản đồ.', stale: true })
        return
      }
      setRoutes(current => ({ ...current, [routeKey]: result }))
      setState({})
    } catch (error) {
      if (!controller.signal.aborted) {
        const stale = axios.isAxiosError(error) && error.response?.status === 409
        setState({ error: stale ? 'Lịch trình đã thay đổi. Hãy tải lại dữ liệu bản đồ.' : tripError(error), stale })
      }
    } finally {
      if (request.current === controller) request.current = undefined
    }
  }

  return <View style={styles.stack}>
    <View style={styles.stack}>
      <Text accessibilityRole="header" style={ui.title}>Bản đồ chuyến đi</Text>
      {!!regionNames && <Text style={styles.copy}>{regionNames}</Text>}
      <View style={styles.row}>
        <Chip label="Tất cả" active={dayId === all} press={() => { cancel(); setSelected(undefined); setDayId(all) }} />
        {data.days.map((item, index) => <Chip key={item.id} label={'Ngày ' + (index + 1)}
          accessibleName={'Ngày ' + (index + 1) + ', ' + dateLabel(item.date)} active={dayId === item.id}
          press={() => { if (dayId !== item.id) { cancel(); setSelected(undefined); setDayId(item.id) } }} />)}
      </View>
    </View>
    <View style={[styles.layout, split && !expanded && styles.split]}>
      <View style={[styles.stack, styles.mapColumn]}>
        <MapCanvas points={points} line={route?.geometry} selected={selected} select={setSelected}
          scope={data.version + ':' + dayId + ':' + showSaved} height={expanded ? 610 : split ? 545 : 355} fallback={mapFallback} />
        <View style={[styles.row, styles.legend]}>
          <Text style={styles.caption}>● Hoạt động</Text><Text style={styles.caption}>◆ Địa điểm đã lưu</Text>
          {day && <Chip active={showSaved} label={showSaved ? 'Ẩn điểm đã lưu' : 'Hiện điểm đã lưu'} press={() => {
            setShowSaved(value => !value)
            if (selected?.startsWith('saved:')) setSelected(undefined)
          }} />}
          {!!points.length && <Chip label={expanded ? 'Thu gọn bản đồ' : 'Mở rộng bản đồ'} active={expanded} press={() => setExpanded(value => !value)} />}
        </View>
        {(selectedStop || selectedSaved) && <View style={styles.selection} accessibilityLiveRegion="polite">
          <View style={styles.nameBlock}>
            <Text style={styles.name}>{selectedStop?.title ?? selectedSaved?.name}</Text>
            {!!(selectedStop?.placeName || selectedSaved?.address) && <Text style={styles.caption}>{selectedStop?.placeName ?? selectedSaved?.address}</Text>}
          </View>
          {selectedPoint && <DirectionsLink position={selectedPoint.position} />}
        </View>}
      </View>
      <View style={[styles.stack, styles.sidebar]}>
        {day ? <>
          <Text accessibilityRole="header" style={styles.name}>{day.title || 'Di chuyển trong ngày'} · {dateLabel(day.date)}</Text>
          <View style={styles.row}>{modeIds.map(id => <Control key={id} onPress={() => {
            if (mode !== id) { cancel(); setMode(id) }
          }} accessibilityRole="button" accessibilityState={{ selected: mode === id }}
          style={[styles.mode, mode === id && styles.activeMode]} hoveredStyle={mode === id ? styles.activeMode : styles.hover}>
            <AppIcon icon={modes[id]} size={17} color={mode === id ? colors.paper : colors.primary} />
            <Text style={[styles.caption, mode === id && styles.activeText]}>{transports[id]}</Text>
          </Control>)}</View>
          {routable
            ? <Control accessibilityRole="button" accessibilityState={{ busy: state.busy, disabled: state.busy || state.stale }}
              disabled={state.busy || state.stale} onPress={() => { void calculate() }} style={[styles.calculate, state.busy && styles.disabled]}>
              {state.busy ? <ActivityIndicator size="small" color={colors.paper} /> : <AppIcon icon={Route} size={17} color={colors.paper} />}
              <Text style={styles.activeText}>{state.busy ? 'Đang tính tuyến đường…' : state.error ? 'Thử tính lại' : route ? 'Tính lại tuyến đường' : 'Tính tuyến đường'}</Text>
            </Control>
            : <Message>Cần hai hoạt động liên tiếp có tọa độ để tính một chặng.</Message>}
          {state.error && <Message error>{state.error}</Message>}
          {state.stale && <Chip label="Tải lại dữ liệu bản đồ" press={reload} />}
          {route?.distanceMeters != null && route.durationSeconds != null && <View style={styles.result} accessibilityLiveRegion="polite">
            <Text style={styles.caption}>{route.status === 'PARTIAL' ? 'Tổng các chặng tính được' : 'Tổng di chuyển trong ngày'}</Text>
            <Text style={styles.total}>{distance(route.distanceMeters)} · {duration(route.durationSeconds)}</Text>
            <Text style={styles.caption}>Ước tính di chuyển · {route.attribution}</Text>
          </View>}
          {!!route?.gaps.length && <Message>Một số chặng chưa tính được. Xem trạng thái trong lịch trình bên dưới.</Message>}
        </> : <Message>Chọn một ngày để tính tuyến đường và xem thời gian di chuyển giữa các hoạt động.</Message>}
        {(day ? [day] : data.days).map((item, index) => <View key={item.id} style={styles.timeline}>
          {!day && <Text style={styles.name}>{'Ngày ' + (index + 1) + ' · ' + dateLabel(item.date)}</Text>}
          {!item.stops.length && <Message>Chưa có hoạt động trong ngày này.</Message>}
          {item.stops.map((stop, order) => {
            const incoming = route?.legs.find(leg => leg.toId === stop.id)
            const gap = route?.gaps.find(part => part.toId === stop.id)
            return <View key={stop.id} style={styles.timeline}>
              {incoming && <Text style={styles.leg}>{transports[mode]} · {distance(incoming.distanceMeters)} · {duration(incoming.durationSeconds)}</Text>}
              {gap && <Text style={styles.leg}>{gapLabels[gap.reason]}</Text>}
              <StopRow stop={stop} order={order + 1} active={selected === stop.id} press={() => setSelected(stop.id)} />
            </View>
          })}
        </View>)}
      </View>
    </View>
  </View>
}

function StopRow({ stop, order, active, press }: { stop: MapStop; order: number; active: boolean; press: () => void }) {
  const missing = !coordinate(stop.latitude, stop.longitude)
  const details = [stop.startsAt?.slice(0, 5), stop.placeName !== stop.title ? stop.placeName : null,
    missing ? 'Thiếu tọa độ' : null, stop.status === 'SKIPPED' ? 'Đã bỏ qua' : null].filter(Boolean).join(' · ')
  return <Control accessibilityRole="button" accessibilityState={{ selected: active }}
    accessibilityLabel={'Hoạt động ' + order + ': ' + stop.title + (active ? ' · Đang chọn' : '')} onPress={press}
    style={[styles.stop, active && styles.activeStop]} hoveredStyle={active ? styles.activeStop : styles.hover}>
    <View style={[styles.number, active && styles.activeNumber]}><Text style={[styles.numberText, active && styles.activeNumberText]}>{order}</Text></View>
    <View style={styles.nameBlock}>
      <Text style={styles.name}>{stop.title}</Text>
      {!!details && <Text style={styles.caption}>{details}</Text>}
    </View>
    {!missing && <AppIcon icon={MapPin} size={17} color={colors.primary} />}
  </Control>
}

const styles = StyleSheet.create({
  stack: { gap: space.md, minWidth: 0 }, row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  copy: { color: colors.secondary, fontSize: 14, lineHeight: 22 }, caption: { color: colors.secondary, fontSize: 12, lineHeight: 19 },
  layout: { gap: space.lg }, split: { flexDirection: 'row-reverse', alignItems: 'flex-start' },
  sidebar: { flex: 2, minWidth: 0 }, mapColumn: { flex: 3, minWidth: 0 },
  legend: { columnGap: space.md }, selection: { flexDirection: 'row', alignItems: 'center', gap: space.sm,
    borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: space.sm, backgroundColor: colors.paper },
  mode: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44, borderRadius: 10,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, paddingHorizontal: space.sm },
  activeMode: { borderColor: colors.primary, backgroundColor: colors.primary },
  hover: { backgroundColor: colors.tint }, activeText: { color: colors.paper, fontWeight: fontWeight.bold, fontSize: 13 },
  calculate: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: space.sm, minHeight: 48,
    borderRadius: 12, backgroundColor: colors.dark, paddingHorizontal: space.md },
  disabled: { opacity: 0.7 }, result: { gap: 4, borderRadius: 12, padding: space.md, backgroundColor: colors.tint },
  total: { color: colors.dark, fontWeight: fontWeight.bold, fontSize: 18 },
  timeline: { gap: space.xs, minWidth: 0 }, leg: { color: colors.secondary, fontSize: 12, lineHeight: 18, marginLeft: space.xl },
  stop: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 62, borderRadius: 12,
    padding: space.sm, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  activeStop: { borderColor: colors.primary, backgroundColor: colors.warmTint }, nameBlock: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: 14, lineHeight: 21, fontWeight: fontWeight.bold },
  number: { width: 29, height: 29, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tint },
  activeNumber: { backgroundColor: colors.primary }, numberText: { color: colors.primary, fontWeight: fontWeight.bold, fontSize: 12 },
  activeNumberText: { color: colors.paper },
})
