import { lazy, Suspense, useEffect, useState } from 'react'
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native'
import { ArrowUpRight, RefreshCw } from 'lucide-react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { Text } from '../../components/Typography'
import { AppIcon, Control } from '../../components/TripUI'
import { DestinationImage, type DestinationRef } from '../catalog/DestinationImage'
import { colors, space } from '../../theme'
import { mapKey, type MapSurfaceProps } from './mapStyle'
import { DirectionsLink } from './DirectionsLink'
import type { Coordinate } from '../../services/maps'

const MapSurface = lazy(() => import('./MapSurface'))

type MapFallback = { destination: DestinationRef; preferredUrl?: string | null; position?: Coordinate }
type MapCanvasProps = Omit<MapSurfaceProps, 'mapKey' | 'onMapError'> & { fallback?: MapFallback }

export function MapCanvas(props: MapCanvasProps) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => { setFailed(false) }, [props.scope])
  const retry = () => { setFailed(false); setAttempt(value => value + 1) }
  if (!props.points.length)
    return props.fallback
      ? <ImageMapFallback {...props.fallback} height={props.height} message="Chưa có tọa độ đủ chính xác để hiển thị bản đồ." />
      : <MapNotice height={props.height} message="Chưa có địa điểm có tọa độ để hiển thị." />
  if (failed) return props.fallback
    ? <ImageMapFallback {...props.fallback} height={props.height} message="Bản đồ tạm thời không khả dụng." retry={retry} />
    : <MapNotice height={props.height} message="Bản đồ tạm thời không khả dụng." retry={retry} />
  if (!mapKey)
    return props.fallback
      ? <ImageMapFallback {...props.fallback} height={props.height} message="Bản đồ chưa được cấu hình. Ảnh điểm đến và chỉ đường vẫn khả dụng." />
      : <MapNotice height={props.height} message="Bản đồ chưa được cấu hình. Bạn vẫn có thể xem lịch trình và mở chỉ đường." />
  const { fallback: _fallback, ...surfaceProps } = props
  return <Suspense fallback={props.fallback
    ? <ImageMapFallback {...props.fallback} height={props.height} message="Đang tải bản đồ…" />
    : <MapNotice height={props.height} message="Đang tải bản đồ…" loading />}>
    <MapSurface key={attempt} {...surfaceProps} scope={props.scope + ':' + attempt} mapKey={mapKey} onMapError={() => setFailed(true)} />
  </Suspense>
}

function ImageMapFallback({ destination, preferredUrl, position, height, message, retry }: MapFallback & {
  height: number; message: string; retry?: () => void
}) {
  const location = [destination.name, destination.region].filter(Boolean).join(' · ')
  return <View style={[styles.fallback, { height }]}>
    <DestinationImage destination={destination} preferredUrl={preferredUrl} alt={`Ảnh điểm đến ${location}`} style={StyleSheet.absoluteFill} priority />
    <LinearGradient pointerEvents="none" colors={['#102B3510', '#102B3585', '#102B35D9']}
      locations={[0.25, 0.68, 1]} style={StyleSheet.absoluteFill} />
    <View pointerEvents="box-none" style={styles.fallbackContent}>
      <View style={styles.fallbackLabel}><Text style={styles.fallbackEyebrow}>ĐIỂM ĐẾN</Text>
        <Text style={styles.fallbackTitle} numberOfLines={2}>{destination.name || destination.region || 'Chuyến đi'}</Text></View>
      <View style={styles.fallbackBottom}>
        <Text accessibilityLiveRegion="polite" style={styles.fallbackNotice}>{message}</Text>
        <View style={styles.fallbackActions}>
          {position && <DirectionsLink position={position} />}
          {retry && <Control accessibilityRole="button" accessibilityLabel="Thử tải lại bản đồ" onPress={retry} style={styles.retryButton}>
            <AppIcon icon={RefreshCw} size={16} color="#173D30" /><Text style={styles.retryText}>Thử tải lại</Text>
          </Control>}
          {location && !position && <Control accessibilityRole="link" accessibilityLabel="Mở chỉ đường trên bản đồ" style={styles.retryButton}
            onPress={() => { void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`) }}>
            <AppIcon icon={ArrowUpRight} size={16} color="#173D30" /><Text style={styles.retryText}>Mở chỉ đường</Text>
          </Control>}
        </View>
      </View>
    </View>
  </View>
}

export function MapNotice({ height, message, loading, retry }: { height: number; message: string; loading?: boolean; retry?: () => void }) {
  return <View accessibilityLiveRegion="polite" style={[styles.empty, { minHeight: height }]}>
    {loading && <ActivityIndicator color={colors.primary} />}
    <Text style={styles.copy}>{message}</Text>
    {retry && <Control accessibilityRole="button" onPress={retry} style={styles.retryButton}>
      <AppIcon icon={RefreshCw} size={16} /><Text style={styles.retryText}>Thử tải lại bản đồ</Text>
    </Control>}
  </View>
}

const styles = StyleSheet.create({
  empty: { justifyContent: 'center', alignItems: 'center', padding: space.lg, gap: space.sm,
    borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.tint },
  copy: { color: colors.secondary, textAlign: 'center', fontSize: 14 },
  fallback: { position: 'relative', width: '100%', overflow: 'hidden', borderRadius: 16, backgroundColor: colors.tint },
  fallbackContent: { flex: 1, justifyContent: 'space-between', padding: space.lg },
  fallbackLabel: { alignSelf: 'flex-start', maxWidth: '88%', padding: space.md, borderRadius: 14, backgroundColor: '#102B3575' },
  fallbackEyebrow: { color: '#D5E9E8', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  fallbackTitle: { color: '#FFFFFF', fontSize: 22, lineHeight: 28, fontWeight: '800', marginTop: 4 },
  fallbackBottom: { gap: space.sm, alignItems: 'flex-start' },
  fallbackNotice: { color: '#FFFFFF', fontSize: 12, lineHeight: 18, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, backgroundColor: '#102B35A8' },
  fallbackActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  retryButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 22, backgroundColor: '#FFFFFFE8' },
  retryText: { color: '#173D30', fontSize: 12, fontWeight: '700' },
})
