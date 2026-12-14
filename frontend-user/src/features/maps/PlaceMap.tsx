import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from '../../components/Typography'
import { coordinate } from '../../services/maps'
import { colors, space } from '../../theme'
import { Chip } from '../trips/TripControls'
import { DirectionsLink } from './DirectionsLink'
import { MapCanvas } from './MapCanvas'
import type { Marker } from './mapStyle'

export function PlaceMap({ name, address, latitude, longitude }: {
  name: string; address: string | null; latitude: number | null; longitude: number | null
}) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<string>()
  const points = useMemo<Marker[]>(() => {
    const position = coordinate(latitude, longitude)
    return position ? [{ id: name, position, title: name, label: '●', kind: 'stop' }] : []
  }, [latitude, longitude, name])
  const point = points[0]
  return <View style={styles.stack}>
    {!!address && <Text style={styles.copy}>{address}</Text>}
    {point ? <>
      <View style={styles.row}>
        <Chip label={open ? 'Ẩn bản đồ' : 'Xem trên bản đồ'} active={open} press={() => setOpen(value => !value)} />
        <DirectionsLink position={point.position} />
      </View>
      {open && <MapCanvas points={points} selected={selected} select={setSelected} scope={name} height={350}
        fallback={{ destination: { name, region: address, latitude, longitude }, position: point.position }} />}
      {open && selected === name && <Text accessibilityLiveRegion="polite" style={styles.copy}>{name}{address ? ' · ' + address : ''}</Text>}
    </> : <Text style={styles.copy}>Địa điểm này chưa có dữ liệu vị trí.</Text>}
  </View>
}

const styles = StyleSheet.create({
  stack: { gap: space.sm }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  copy: { color: colors.secondary, fontSize: 14, lineHeight: 22 },
})
