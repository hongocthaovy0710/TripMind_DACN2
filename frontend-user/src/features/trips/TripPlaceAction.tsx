import { usePathname, useRouter } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { View } from 'react-native'
import { Text } from '../../components/Typography'
import { loginLink } from '../../navigation/routes'
import { tripError, tripService, type PlaceRef } from '../../services/trips'
import { useSession } from '../auth/useSession'
import { CatalogMessage } from '../catalog/EditorialUI'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { Chip, dateLabel, Dialog, Field, Message, ui } from './TripControls'

export function TripPlaceAction({place}: {place:PlaceRef}) {
  const {status}=useSession()
  const pathname=usePathname()
  const router=useRouter()
  const [show,setShow]=useState(false)
  const [selected,setSelected]=useState('')
  const [day,setDay]=useState<string>()
  const [page,setPage]=useState(0)
  const [query,setQuery]=useState('')
  const [q,setQ]=useState('')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const pending=useRef(false)
  const load=useCallback((signal:AbortSignal)=>tripService.list({filter:'ACTIVE',page,size:8,q},signal),[page,q])
  const trips=useCatalogResource(show?load:null)
  const loadTrip=useCallback((signal:AbortSignal)=>tripService.detail(selected,signal),[selected])
  const trip=useCatalogResource(show&&selected?loadTrip:null)
  function create() {
    setShow(false)
    router.push({pathname:'/trips/create', params:place.placeId?{place:place.placeId}:{external:place.externalId}})
  }
  async function save() {
    if (!selected || pending.current) return
    pending.current=true;setBusy(true);setError('')
    try {
      await tripService.savePlace(selected,place,day)
      setMessage(day?'Đã thêm địa điểm vào lịch trình.':'Đã lưu địa điểm vào chuyến đi.')
      setShow(false)
    } catch (failure) {setError(tripError(failure))}
    finally {pending.current=false;setBusy(false)}
  }
  return <View style={ui.stack}>
    <View style={ui.row}><Chip active label="Thêm vào chuyến đi" disabled={status==='loading'}
      press={()=>{if(status!=='authenticated')router.push(loginLink(pathname));else {setMessage('');setError('');setShow(true)}}} /></View>
    {!!message&&<Message>{message}</Message>}
    {show&&<Dialog title="Thêm vào chuyến đi" close={()=>{if(!busy)setShow(false)}}>
      <Field label="Tìm chuyến đi" value={query} onChangeText={setQuery} onSubmitEditing={()=>{setQ(query.trim());setPage(0)}} maxLength={120} />
      <View style={ui.row}><Chip label="Tìm" press={()=>{setQ(query.trim());setPage(0)}} /><Chip label="Tạo chuyến mới" press={create} /></View>
      {trips.status==='loading'&&<CatalogMessage message="Đang tải chuyến đi…" loading />}
      {trips.status==='error'&&<CatalogMessage message={trips.message} retry={trips.retry} />}
      {trips.status==='ready'&&<>
        {!trips.data.items.length&&<Message>Chưa có chuyến đi phù hợp. Em có thể tạo chuyến mới với địa điểm này.</Message>}
        <View style={ui.row}>{trips.data.items.map(t=><Chip key={t.id} label={t.title} active={selected===t.id} disabled={busy}
          press={()=>{setSelected(t.id);setDay(undefined);setError('')}} />)}</View>
        {trips.data.totalPages>1&&<View style={ui.row}>
          <Chip label="Trang trước" disabled={page===0} press={()=>setPage(page-1)} />
          <Chip label="Trang sau" disabled={page+1>=trips.data.totalPages} press={()=>setPage(page+1)} />
        </View>}
      </>}
      {!!selected&&<>
        <Text style={ui.label}>Vị trí trong chuyến đi</Text>
        <View style={ui.row}>
          <Chip label="Địa điểm dự kiến" active={!day} disabled={busy} press={()=>setDay(undefined)} />
          {trip.status==='ready'&&trip.data.days.map((item,i)=><Chip key={item.id}
            label={'Ngày '+(i+1)+' · '+dateLabel(item.travelDate)} active={day===item.id} disabled={busy} press={()=>setDay(item.id)} />)}
        </View>
        {trip.status==='error'&&<CatalogMessage message={trip.message} retry={trip.retry} />}
      </>}
      {!!error&&<Message error>{error}</Message>}
      <View style={ui.row}><Chip label="Đóng" disabled={busy} press={()=>setShow(false)} />
        <Chip active label={busy?'Đang lưu…':'Lưu địa điểm'} disabled={!selected||trip.status!=='ready'||busy} press={()=>{void save()}} /></View>
    </Dialog>}
  </View>
}
