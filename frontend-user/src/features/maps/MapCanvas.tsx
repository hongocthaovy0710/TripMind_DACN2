import { lazy, Suspense } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Text } from '../../components/Typography'
import { colors, space } from '../../theme'
import { mapKey, type MapSurfaceProps } from './mapStyle'

const MapSurface = lazy(() => import('./MapSurface'))

export function MapCanvas(props: Omit<MapSurfaceProps, 'mapKey'>) {
  if (!props.points.length)
    return <MapNotice height={props.height} message="Chưa có địa điểm có tọa độ để hiển thị." />
  if (!mapKey)
    return <MapNotice height={props.height} message="Bản đồ chưa được cấu hình. Bạn vẫn có thể xem lịch trình và mở chỉ đường." />
  return <Suspense fallback={<MapNotice height={props.height} message="Đang tải bản đồ…" loading />}>
    <MapSurface {...props} mapKey={mapKey} />
  </Suspense>
}

export function MapNotice({ height, message, loading }: { height: number; message: string; loading?: boolean }) {
  return <View accessibilityLiveRegion="polite" style={[styles.empty, { minHeight: height }]}>
    {loading && <ActivityIndicator color={colors.primary} />}
    <Text style={styles.copy}>{message}</Text>
  </View>
}

const styles = StyleSheet.create({
  empty: { justifyContent: 'center', alignItems: 'center', padding: space.lg, gap: space.sm,
    borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.tint },
  copy: { color: colors.secondary, textAlign: 'center', fontSize: 14 },
})
