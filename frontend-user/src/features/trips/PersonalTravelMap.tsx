import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { tripService } from '../../services/trips'
import { useScreenRefresh } from '../../hooks/useScreenRefresh'
import { AppCard, AppText, AuthLayout, TextLink } from '../auth/ui'
import { CatalogMessage } from '../catalog/EditorialUI'
import { GeoapifyAttribution } from '../catalog/PlaceDetails'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { MapCanvas } from '../maps/MapCanvas'
import type { Marker } from '../maps/mapStyle'
import { Chip, dateLabel, ui } from './TripControls'

export function PersonalTravelMap() {
  const [page, setPage] = useState(0)
  const [showMap, setShowMap] = useState(false)
  const [selected, setSelected] = useState<string>()
  const load = useCallback((signal: AbortSignal) => tripService.travelMap(page, signal), [page])
  const resource = useCatalogResource(load)
  useScreenRefresh(resource.retry, false)
  const data = resource.status === 'ready' ? resource.data : null
  const points: Marker[] = data?.places.items.flatMap((place, index) => place.latitude != null && place.longitude != null
    ? [{ id: place.id, title: place.name, position: [place.longitude, place.latitude], label: String(index + 1), kind: 'stop' }]
    : []) ?? []
  const chosen = data?.places.items.find(place => place.id === selected)

  function changePage(next: number) {
    setPage(next)
    setSelected(undefined)
  }

  return <AuthLayout account title="Bản đồ du lịch của tôi">
    <TextLink href="/profile">Về hồ sơ</TextLink>
    {resource.status === 'loading' && <CatalogMessage message="Đang tải các địa điểm đã ghé…" loading />}
    {resource.status === 'error' && <CatalogMessage message={resource.message} retry={resource.retry} />}
    {data && <View style={ui.stack}>
        <AppCard>
          <AppText kind="label">{data.places.totalElements} địa điểm đã ghé</AppText>
          {data.countries.length > 0 && <AppText>Quốc gia đã ghi nhận · {data.countries.join(', ')}</AppText>}
          {data.cities.length > 0 && <AppText>Thành phố đã ghi nhận · {data.cities.join(', ')}</AppText>}
          <AppText>Các điểm trên bản đồ lấy từ hoạt động bạn đã đánh dấu đã đi.</AppText>
          {points.length > 0 && <Chip label={showMap ? 'Ẩn bản đồ' : 'Hiện bản đồ trang này'} press={() => setShowMap(value => !value)} />}
        </AppCard>
        {showMap && points.length > 0 && <>
          <MapCanvas points={points} scope={`personal-map-${page}`} selected={selected} select={setSelected} height={320} />
          {chosen && <AppText>{chosen.name}</AppText>}
        </>}
        {data.places.totalElements === 0 && <CatalogMessage message="Hãy đánh dấu đã đi tại một địa điểm trong chuyến đi của bạn." />}
        {data.places.items.map(place => <AppCard key={place.id}>
          <AppText kind="label">{place.name}</AppText>
          {place.address && <AppText>{place.address}</AppText>}
          {(place.latitude == null || place.longitude == null) && <AppText>Chưa có tọa độ bản đồ.</AppText>}
          {place.trips.map(trip => <TextLink key={trip.id} href={`/trips/${trip.id}`}>
            {trip.title} · {dateLabel(trip.date)}
          </TextLink>)}
          {place.id.startsWith('geoapify:') && <GeoapifyAttribution />}
        </AppCard>)}
        {data.places.totalPages > 1 && <View style={ui.row}>
          {page > 0 && <Chip label="Trang trước" press={() => changePage(page - 1)} />}
          <AppText>Trang {page + 1} / {data.places.totalPages}</AppText>
          {page + 1 < data.places.totalPages && <Chip label="Trang sau" press={() => changePage(page + 1)} />}
        </View>}
    </View>}
  </AuthLayout>
}
