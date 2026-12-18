import { useLocalSearchParams, useRouter } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import { ArrowLeft, CheckCircle2, Circle, MapPin } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Linking, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { ActionLink, AppIcon, Control, ResponsiveContainer } from '../../components/TripUI'
import { Text, brandFont, useBrandFonts } from '../../components/Typography'
import { CatalogMessage, EditorialHeading } from '../catalog/EditorialUI'
import { DestinationImage, type DestinationRef } from '../catalog/DestinationImage'
import { GeoapifyAttribution } from '../catalog/PlaceDetails'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { TripMap } from '../maps/TripMap'
import { tripError, tripService, type Activity, type ActivityInput, type Day, type SavedPlace, type TripDetail, type TripStatus } from '../../services/trips'
import { colors, space } from '../../theme'
import { Chip, DateField, dateLabel, Dialog, Field, Message, moneyLabel, moneyPattern, paces, parties, statuses, today, transports, tripDays, ui, validDate } from './TripControls'
import { TravelSuggestions } from '../catalog/TravelSuggestions'
import { FavoriteButton } from '../catalog/Favorites'
import { VisitProgress } from './VisitProgress'
import { useScreenRefresh } from '../../hooks/useScreenRefresh'
import { requestId } from '../../utils/requestId'
import { TripPacking, TripSpending } from './TripTools'

type Tab = 'Tổng quan' | 'Lịch trình' | 'Bản đồ' | 'Địa điểm' | 'Thành viên' | 'Chi tiêu' | 'Hành lý'
type Confirmation = { title: string; copy: string; label: string; action: () => Promise<void> }
type Mutation = (request: () => Promise<TripDetail>, notice?: string) => Promise<boolean>

export function TripDetailPage() {
  const {id,notice}=useLocalSearchParams<{id:string;notice?:string}>()
  const trip=useCatalogResource(useCallback((signal: AbortSignal)=>tripService.detail(id,signal),[id]))
  if (trip.status!=='ready') return <ResponsiveContainer style={ui.page}>
    <ActionLink href="/trips" label="Về chuyến đi của tôi" icon={ArrowLeft} variant="quiet" />
    <EditorialHeading title="Chuyến đi" />
    <CatalogMessage loading={trip.status==='loading'} message={trip.status==='loading'?'Đang tải chuyến đi…':trip.message}
      retry={trip.status==='error'&&!trip.missing?trip.retry:undefined} />
  </ResponsiveContainer>
  return <TripWorkspace key={id} initial={trip.data} notice={notice} />
}

function TripWorkspace({initial,notice}: {initial: TripDetail; notice?: string}) {
  const [data,setData]=useState(initial)
  const [tab,setTab]=useState<Tab>('Tổng quan')
  const [noticeText,setNotice]=useState(notice==='created'?'Đã tạo chuyến đi.':notice==='updated'?'Đã lưu thay đổi.':'')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const pending=useRef(false)
  const readRequest=useRef<AbortController | null>(null)
  const [confirm,setConfirm]=useState<Confirmation>()
  const [name,setName]=useState('')
  const [copyDate,setCopyDate]=useState<string>()
  const [copyError,setCopyError]=useState('')
  const copyRequest=useRef<{ date: string; id: string } | undefined>(undefined)
  const router=useRouter()
  const {width}=useWindowDimensions()
  const fontsReady=useBrandFonts()
  const t=data.trip
  const id=t.id
  const duration=tripDays(t.startDate,t.endDate)

  const refresh=useCallback(async()=>{
    if(pending.current)return
    readRequest.current?.abort()
    const controller=new AbortController()
    readRequest.current=controller
    try {
      const latest=await tripService.detail(id,controller.signal)
      if(!controller.signal.aborted)setData(latest)
    } catch(failure) {
      if(!controller.signal.aborted)setError(tripError(failure))
    }
  },[id])
  useScreenRefresh(refresh,false)
  useEffect(()=>()=>readRequest.current?.abort(),[])

  const mutate:Mutation=async(request,message='Đã lưu thay đổi.')=>{
    if (pending.current) return false
    readRequest.current?.abort()
    pending.current=true;setBusy(true);setError('');setNotice('')
    try {setData(await request());setNotice(message);return true}
    catch (failure) {setError(tripError(failure));return false}
    finally {pending.current=false;setBusy(false)}
  }
  async function remove() {
    if (pending.current) return
    readRequest.current?.abort()
    pending.current=true;setBusy(true);setError('')
    try {await tripService.remove(id);router.replace('/trips')}
    catch(failure) {setError(tripError(failure))}
    finally {pending.current=false;setBusy(false);setConfirm(undefined)}
  }

  async function sendEmailConfirmation() {
    if (pending.current) return
    pending.current=true;setBusy(true);setError('');setNotice('')
    try {
      await tripService.emailConfirmation(id)
      setNotice('Đã nhận yêu cầu gửi lịch trình tới email tài khoản của bạn.')
    } catch (failure) { setError(tripError(failure)) }
    finally { pending.current=false;setBusy(false) }
  }

  async function copyTrip() {
    if (!copyDate || !validDate(copyDate) || pending.current) return
    pending.current=true;setBusy(true);setCopyError('')
    try {
      if (copyRequest.current?.date!==copyDate) copyRequest.current={date:copyDate,id:requestId()}
      const copied=await tripService.copy(id,copyDate,copyRequest.current.id)
      setCopyDate(undefined)
      router.replace({pathname:'/trips/[id]',params:{id:copied.trip.id,notice:'created'}})
    } catch (failure) { setCopyError(tripError(failure)) }
    finally { pending.current=false;setBusy(false) }
  }

  async function setActivityVisited(dayId: string, activity: Activity, visited: boolean) {
    if (pending.current) return
    readRequest.current?.abort()
    const previous = data
    const status: ActivityInput['status'] = visited ? 'DONE' : 'PLANNED'
    const optimistic = { ...data, days: data.days.map(day => day.id !== dayId ? day : {
      ...day, activities: day.activities.map(item => item.id === activity.id ? { ...item, status } : item),
    }) }
    pending.current = true
    setBusy(true)
    setError('')
    setData(optimistic)
    try {
      setData(await tripService.visit(id, dayId, activity.id, visited))
    } catch (failure) {
      setData(previous)
      setError(tripError(failure))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  const places = data.days.flatMap(day => day.activities).filter(activity => activity.status !== 'SKIPPED'
    && (activity.placeId || activity.externalPlaceId))
  const visitedPlaces = places.filter(activity => activity.status === 'DONE')
  const tabs: Tab[]=['Tổng quan','Lịch trình','Bản đồ','Địa điểm','Thành viên']
  if(data.tripToolsAvailable)tabs.push('Chi tiêu','Hành lý')
  const todayPlan=data.days.find(day=>localTripClock(day.timeZone).date===day.travelDate)
  const pendingToday=todayPlan?.activities.filter(item=>item.status==='PLANNED') ?? []
  const timeNow=todayPlan ? localTripClock(todayPlan.timeZone).time : ''
  const nextActivity=pendingToday.filter(item=>item.startsAt && item.startsAt.slice(0,5)>=timeNow)
    .sort((left,right)=>(left.startsAt ?? '').localeCompare(right.startsAt ?? ''))[0]
    ?? pendingToday.find(item=>!item.startsAt)
  const nextDay=data.days.find(day=>day.travelDate>localTripClock(day.timeZone).date
    && day.activities.some(item=>item.status==='PLANNED'))
  const nextDayActivity=nextDay?.activities.find(item=>item.status==='PLANNED')
  const weatherPoint=(todayPlan?.activities ?? []).find(item=>item.latitude!=null && item.longitude!=null)
    ?? data.days.flatMap(day=>day.activities).find(item=>item.latitude!=null && item.longitude!=null)
  const destination=data.destinations[0]?.name || data.trip.destinations || ''
  const confirmCompletion = () => setConfirm({ title: 'Hoàn thành chuyến đi?',
    copy: 'Xác nhận chuyến đi đã hoàn thành để chuyển sang danh sách Đã hoàn thành.', label: 'Xác nhận hoàn thành',
    action: async () => {
      if (await mutate(() => tripService.status(id, 'COMPLETED'), 'Đã hoàn thành chuyến đi.')) setConfirm(undefined)
    },
  })

  return <View style={styles.page}>
    <View style={styles.header}>
      <DestinationImage destination={destinationRefFor(data)} preferredUrl={t.coverUrl} alt={`Phong cảnh ${t.destinations || 'chuyến đi'}`}
        style={StyleSheet.absoluteFill} priority />
      <LinearGradient pointerEvents="none" colors={['#102B3526','#102B3568','#102B35E8']}
        locations={[0,0.48,1]} start={{x:0.5,y:0}} end={{x:0.5,y:1}} style={StyleSheet.absoluteFill} />
      <ResponsiveContainer style={styles.hero}>
        <Control accessibilityRole="button" accessibilityLabel="Về chuyến đi của tôi" onPress={()=>router.push('/trips')} style={styles.heroBack}>
          <AppIcon icon={ArrowLeft} color="#FFFFFF" size={17} /><Text style={styles.heroBackText}>Chuyến đi của tôi</Text>
        </Control>
        <Text style={styles.eyebrowText}>{statuses[t.displayStatus].toLocaleUpperCase('vi-VN')}</Text>
        <Text accessibilityRole="header" style={[styles.headerTitle,fontsReady&&{fontFamily:brandFont.display}]}>{t.title}</Text>
        <Text style={styles.region}>{t.destinations}</Text>
        <Text style={styles.headerCopy}>{dateLabel(t.startDate)} – {dateLabel(t.endDate)} · {duration} ngày {duration-1} đêm · {t.partySize} người</Text>
        {t.daysUntilDeparture!=null&&<Text style={styles.headerCopy}>Còn {t.daysUntilDeparture} ngày đến lúc khởi hành</Text>}
        <View style={styles.heroActions}>
          {!t.archived && t.status !== 'CANCELLED' && t.status !== 'COMPLETED' &&
            <ActionLink href={{pathname:'/trips/[id]/edit',params:{id}}} label="Chỉnh sửa chuyến đi" />}
        </View>
      </ResponsiveContainer>
    </View>
    <ResponsiveContainer style={[ui.page,styles.content]}>
    <View style={ui.row}>{tabs.map(item=>
      <Chip key={item} label={item} active={tab===item} press={()=>setTab(item)} />)}</View>
    {!!noticeText&&<Message>{noticeText}</Message>}
    {!!error&&<Message error>{error}</Message>}
    {(tab==='Tổng quan'||tab==='Lịch trình')&&<View style={styles.sectionCard}>
      <Text style={styles.cardTitle}>Tiến độ chuyến đi</Text>
      <VisitProgress visited={visitedPlaces.length} total={places.length}>
        <Text style={ui.copy}>Chúc mừng, bạn đã ghé thăm tất cả các điểm trong lịch trình.</Text>
        {!t.archived && t.status!=='COMPLETED' && t.status!=='CANCELLED' &&
          <Chip label="Xác nhận hoàn thành" active disabled={busy} press={confirmCompletion} />}
      </VisitProgress>
    </View>}
    {tab==='Tổng quan'&&<View style={[ui.stack,width>=950&&styles.dashboardColumns]}>
      <View style={[ui.stack,styles.dashboardMain]}>
        {(todayPlan || nextDayActivity) && <View style={[styles.sectionCard,ui.stack]}>
          <Text accessibilityRole="header" style={styles.cardTitle}>{todayPlan?'Lịch trình hôm nay':'Hoạt động tiếp theo'}</Text>
          {nextActivity ? <Text style={ui.copy}>Tiếp theo · {nextActivity.startsAt?.slice(0,5) ?? 'Chưa đặt giờ'} · {nextActivity.title}</Text>
            : nextDay && nextDayActivity ? <Text style={ui.copy}>{dateLabel(nextDay.travelDate)} · {nextDayActivity.title}</Text>
            : <Text style={ui.copy}>Không còn hoạt động sắp tới.</Text>}
          {todayPlan?.activities.map(item=><Text key={item.id} style={ui.small}>{item.startsAt?.slice(0,5) ?? 'Chưa đặt giờ'} · {item.title}</Text>)}
          {todayPlan?.activities.length===0 && <Text style={ui.copy}>Chưa có hoạt động cho hôm nay.</Text>}
        </View>}
        <View style={styles.sectionCard}><Itinerary data={data} mutate={mutate} busy={busy} confirm={setConfirm} onVisited={setActivityVisited} /></View>
        <View style={styles.sectionCard}><TripMap trip={data} /></View>
      </View>
      <View style={[ui.stack,styles.dashboardAside]}>
        {t.status==='COMPLETED'&&<View style={styles.sectionCard}>
          <Text style={styles.cardTitle}>Xem lại chuyến đi</Text>
          {!!visitedPlaces.length&&<Text style={ui.copy}>{visitedPlaces.map(item=>item.placeName||item.title).join(' · ')}</Text>}
          <View style={ui.row}><Chip label="Xem lịch trình" press={()=>setTab('Lịch trình')} />
            <ActionLink href="/favorites" label="Địa điểm yêu thích" variant="quiet" />
            {data.sourceTemplateId && <ActionLink href={{pathname:'/trips/create',params:{template:data.sourceTemplateId}}}
              label="Tạo chuyến từ mẫu gốc" variant="quiet" />}</View>
        </View>}
        <View style={styles.sectionCard}>
          <Text style={styles.cardTitle}>Ngân sách mục tiêu</Text>
          <Text style={styles.budgetValue}>{moneyLabel(t.budgetAmount,t.currencyCode)}</Text>
          {data.tripToolsAvailable&&<Chip label="Xem chi tiêu thực tế" press={()=>setTab('Chi tiêu')} />}
          {!!data.partyType&&<SummaryRow label="Nhóm" value={parties[data.partyType]} />}
          {!!data.travelStyle&&<SummaryRow label="Phong cách" value={paces[data.travelStyle]} />}
          {!!data.transportMode&&<SummaryRow label="Di chuyển" value={transports[data.transportMode]} />}
          {!!data.interests.length&&<SummaryRow label="Sở thích" value={data.interests.map(i=>i.name).join(', ')} />}
        </View>
        {(weatherPoint||destination) && <ActionLink href={{ pathname:'/weather', params: weatherPoint ? { latitude:String(weatherPoint.latitude),
          longitude:String(weatherPoint.longitude), name:weatherPoint.placeName ?? weatherPoint.title } : {destination} }}
          label="Thời tiết tại điểm đến" variant="quiet" />}
        <TravelSuggestions area={destination} />
        {!!data.notes&&<View style={styles.sectionCard}><Text style={styles.cardTitle}>Ghi chú chuyến đi</Text><Text style={ui.copy}>{data.notes}</Text></View>}
        <View style={styles.sectionCard}>
          <Text style={styles.cardTitle}>Quản lý chuyến đi</Text>
          <View style={ui.row}><Chip label="Gửi lịch trình tới email" disabled={busy} press={()=>{void sendEmailConfirmation()}} />
            <Chip label="Sao chép lịch trình" disabled={busy} press={()=>{setCopyError('');setCopyDate(today())}} /></View>
        <View style={ui.row}>{(['DRAFT','PLANNED','IN_PROGRESS','COMPLETED','CANCELLED'] as TripStatus[]).map(value=>
          <Chip key={value} label={statuses[value]} active={t.status===value} disabled={busy}
            press={()=>{if(t.status!==value) {
              if(value==='COMPLETED')confirmCompletion()
              else void mutate(()=>tripService.status(id,value),'Đã cập nhật trạng thái.')
            }}} />)}</View>
        <View style={[ui.row,ui.divider]}>
          <Chip label={t.archived?'Khôi phục khỏi lưu trữ':'Lưu trữ chuyến đi'} disabled={busy}
            press={()=>{void mutate(()=>tripService.archive(id,!t.archived),t.archived?'Đã khôi phục chuyến đi.':'Đã lưu trữ chuyến đi.')}} />
          <Chip danger label="Xóa chuyến đi" disabled={busy}
            press={()=>setConfirm({title:'Xóa chuyến đi?',copy:'Chuyến đi cùng lịch trình, địa điểm và người đồng hành sẽ bị ẩn khỏi tài khoản.',label:'Xóa chuyến đi',action:remove})} />
        </View>
        </View>
        <View style={styles.sectionCard}>
          <Text style={styles.cardTitle}>Các mục khác</Text>
          {(['Địa điểm','Thành viên'] as const).map(item=><Chip key={item} label={item} press={()=>setTab(item)} />)}
        </View>
      </View>
    </View>}
    {tab==='Lịch trình'&&<Itinerary data={data} mutate={mutate} busy={busy} confirm={setConfirm} onVisited={setActivityVisited} />}
    {tab==='Bản đồ'&&<TripMap trip={data} />}
    {tab==='Chi tiêu'&&data.tripToolsAvailable&&<TripSpending trip={id} />}
    {tab==='Hành lý'&&data.tripToolsAvailable&&<TripPacking trip={id} />}
    {tab==='Địa điểm'&&<View style={ui.stack}>
      <View style={ui.spread}><Text accessibilityRole="header" style={ui.title}>Địa điểm dự kiến</Text>
        <ActionLink href="/explore" label="Tìm địa điểm" variant="quiet" /></View>
      {!data.savedPlaces.length&&<Message>Mở một địa điểm trong Khám phá và lưu vào chuyến đi này.</Message>}
      {data.savedPlaces.map(place=><View key={place.id} style={[ui.divider,ui.spread]}>
        <View style={styles.placeCopy}>
          <Text style={ui.label}>{place.name}</Text>
          {!!(place.address||place.region)&&<Text style={ui.copy}>{place.address||place.region}</Text>}
          {place.provider==='geoapify'&&<GeoapifyAttribution place={{attribution:place.attribution,attributionUrl:place.attributionUrl}} />}
        </View>
        <View style={ui.row}>
          {place.provider==='tripmind' ? <FavoriteButton place={{placeId:place.id}} name={place.name} star />
            : place.externalId && <FavoriteButton place={{externalId:place.externalId}} name={place.name} star />}
          <Chip label={'Bỏ lưu ' + place.name} disabled={busy} press={()=>{void mutate(()=>tripService.removePlace(id,place.id),'Đã bỏ lưu địa điểm.')}} />
        </View>
      </View>)}
    </View>}
    {tab==='Thành viên'&&<View style={ui.stack}>
      <Text accessibilityRole="header" style={ui.title}>{t.partySize} người trong chuyến đi</Text>
      <Text style={ui.copy}>Em là chủ chuyến đi. Tên người đồng hành được lưu để tiện lên kế hoạch.</Text>
      {data.companions.map(person=><View key={person.position} style={[ui.divider,ui.spread]}>
        <Text style={ui.label}>{person.name}</Text>
        <Chip label={'Bỏ ' + person.name} disabled={busy} press={()=>{void mutate(()=>tripService.removeCompanion(id,person.position),'Đã bỏ tên người đồng hành.')}} />
      </View>)}
      {data.companions.length<t.partySize-1&&<View style={ui.panel}>
        <Field label="Tên người đồng hành" value={name} onChangeText={setName} maxLength={100} />
        <View style={ui.row}><Chip label="Thêm người đồng hành" active disabled={!name.trim()||busy} press={()=>{void (async()=>{
          if(await mutate(()=>tripService.addCompanion(id,name.trim()),'Đã thêm người đồng hành.'))setName('')
        })()}} /></View>
      </View>}
    </View>}
    {confirm&&<Dialog title={confirm.title} close={()=>{if(!busy)setConfirm(undefined)}}>
      <Text style={ui.copy}>{confirm.copy}</Text>
      <View style={ui.row}><Chip label="Quay lại" press={()=>setConfirm(undefined)} disabled={busy} />
        <Chip danger label={busy?'Đang lưu…':confirm.label} disabled={busy} press={()=>{void confirm.action()}} /></View>
    </Dialog>}
    {copyDate!==undefined&&<Dialog title="Sao chép lịch trình" close={()=>{if(!busy)setCopyDate(undefined)}}>
      <DateField label="Ngày bắt đầu chuyến mới" value={copyDate} change={setCopyDate} />
      {!!copyError&&<Message error>{copyError}</Message>}
      <View style={ui.row}><Chip label="Hủy" disabled={busy} press={()=>setCopyDate(undefined)} />
        <Chip label="Tạo bản sao" active disabled={busy||!validDate(copyDate)} press={()=>{void copyTrip()}} /></View>
    </Dialog>}
    </ResponsiveContainer>
  </View>
}

function localTripClock(timeZone: string) {
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date())
  const get=(name: Intl.DateTimeFormatPartTypes)=>parts.find(part=>part.type===name)?.value ?? ''
  return {date:[get('year'),get('month'),get('day')].join('-'),time:[get('hour'),get('minute')].join(':')}
}

function Itinerary({data,mutate,busy,confirm,onVisited}: {
  data:TripDetail;mutate:Mutation;busy:boolean;confirm:(c?:Confirmation)=>void
  onVisited:(dayId:string,activity:Activity,visited:boolean)=>Promise<void>
}) {
  const {width}=useWindowDimensions()
  const [selected,setSelected]=useState(data.days[0]?.id)
  const [editing,setEditing]=useState<Activity | 'new'>()
  const [dayEditor,setDayEditor]=useState(false)
  const [moving,setMoving]=useState<Activity>()
  const day=data.days.find(d=>d.id===selected)??data.days[0]
  if(!day)return <Message>Chuyến đi chưa có ngày.</Message>
  const id=data.trip.id
  const index=data.days.findIndex(d=>d.id===day.id)
  const region=data.destinations.find(r=>r.id===day.regionId)
  function selectDay(dayId: string) {
    setSelected(dayId)
    setEditing(undefined)
    setDayEditor(false)
  }
  function order(position:number,delta:number) {
    const ids=day.activities.map(item=>item.id)
    const neighbour=position+delta
    if(neighbour<0||neighbour>=ids.length)return
    ;[ids[position],ids[neighbour]]=[ids[neighbour],ids[position]]
    void mutate(()=>tripService.order(id,day.id,ids),'Đã đổi thứ tự hoạt động.')
  }
  return <View style={ui.stack}>
    <View style={ui.spread}><Text accessibilityRole="header" style={ui.title}>Lịch trình từng ngày</Text>
      <View style={ui.row}>
        <Chip label="Ngày trước" disabled={index<=0} press={()=>selectDay(data.days[index-1].id)} />
        <Chip label="Ngày sau" disabled={index>=data.days.length-1} press={()=>selectDay(data.days[index+1].id)} />
      </View>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.days} keyboardShouldPersistTaps="handled">
      {data.days.map((item,n)=><Chip key={item.id} label={'Ngày ' + (n+1) + ' · ' + dateLabel(item.travelDate).slice(0,5)}
        active={item.id===day.id} press={()=>selectDay(item.id)} />)}
    </ScrollView>
    <View style={ui.panel}>
      <Text style={ui.label}>{day.title||'Ngày '+(index+1)} · {dateLabel(day.travelDate)}</Text>
      <Text style={ui.copy}>{region?.name} · {day.activities.length} hoạt động</Text>
      <View style={ui.row}>
        <Chip active label="Thêm hoạt động" disabled={busy} press={()=>setEditing('new')} />
        <Chip label="Chỉnh thông tin ngày" disabled={busy} press={()=>setDayEditor(!dayEditor)} />
      </View>
    </View>
    {dayEditor&&<DayEditor key={day.id} day={day} regions={data.destinations} busy={busy} cancel={()=>setDayEditor(false)}
      save={async(regionId,title)=>{if(await mutate(()=>tripService.setDay(id,day.id,regionId,title)))setDayEditor(false)}} />}
    {editing&&<ActivityEditor key={editing==='new'?day.id:editing.id} activity={editing==='new'?undefined:editing}
      places={data.savedPlaces} currency={data.trip.currencyCode} busy={busy} cancel={()=>setEditing(undefined)}
      save={async(input)=>{if(await mutate(()=>tripService.activity(id,day.id,input,editing==='new'?undefined:editing.id),'Đã lưu hoạt động.'))setEditing(undefined)}} />}
    {!day.activities.length&&<Message>Ngày này còn trống. Em có thể nhập hoạt động hoặc thêm địa điểm từ Khám phá.</Message>}
    {day.activities.map((activity,n)=>{
      const trackable=Boolean(activity.placeId||activity.externalPlaceId) && activity.status!=='SKIPPED'
      const visited=trackable && activity.status==='DONE'
      const place=activity.placeId ? {placeId:activity.placeId} : activity.externalId ? {externalId:activity.externalId} : null
      const photoDestination=destinationRefFor(data,activity.placeName||activity.title)
      return <View key={activity.id} style={styles.timeline}>
      <Text style={ui.small}>{activity.startsAt&&activity.endsAt?activity.startsAt.slice(0,5)+' – '+activity.endsAt.slice(0,5):'Chưa đặt giờ'}</Text>
      <View style={[styles.activityCard,width>=720&&styles.activityCardWide]}>
        <DestinationImage destination={photoDestination} preferredUrl={activity.imageUrl} alt={activity.imageAlt||activity.placeName||activity.title}
          style={[styles.activityImage,width>=720?styles.activityImageWide:styles.activityImageCompact]} priority={n===0} />
        <View style={styles.activityBody}>
          <View style={ui.spread}><Text accessibilityRole="header" style={styles.activityTitle}>{activity.title}</Text>
            {visited&&<Text style={styles.visitedBadge}>Đã ghé thăm</Text>}</View>
          {visited&&activity.visitedAt&&<Text style={ui.small}>{new Date(activity.visitedAt).toLocaleString('vi-VN')}</Text>}
          {!!activity.placeName&&<View style={ui.row}><AppIcon icon={MapPin} size={15} />
            <Text style={ui.copy}>{activity.placeName}</Text>{!!activity.externalPlaceId&&<GeoapifyAttribution />}</View>}
          {!!activity.address&&<Text style={ui.small}>{activity.address}</Text>}
          {!!activity.notes&&<Text numberOfLines={2} style={ui.copy}>{activity.notes}</Text>}
          <View style={ui.row}>
            {!!activity.durationMinutes&&<Text style={ui.small}>{activity.durationMinutes} phút</Text>}
            {!!activity.estimatedCost&&<Text style={ui.small}>Dự kiến · {moneyLabel(activity.estimatedCost,activity.currencyCode??data.trip.currencyCode)}</Text>}
            {activity.status==='SKIPPED'&&<Text style={ui.small}>Đã bỏ qua</Text>}
          </View>
          {activity.overlaps&&<Message error>Có hoạt động trùng giờ trong ngày này.</Message>}
          <View style={ui.row}>
            {place&&<FavoriteButton place={place} name={activity.placeName||activity.title} star labeled />}
            {trackable&&<Control accessibilityRole="button" accessibilityState={{ selected: visited }}
              disabled={busy||data.trip.status==='CANCELLED'} accessibilityLabel={visited?'Bỏ đánh dấu đã ghé thăm':'Đánh dấu đã ghé thăm'}
              onPress={()=>{void onVisited(day.id,activity,!visited)}} style={[styles.activityIconAction,visited&&styles.activityVisited]}>
              <AppIcon icon={visited?CheckCircle2:Circle} color={visited?'#23734C':colors.mid} size={19} />
              <Text style={ui.small}>{visited?'Đã ghé thăm':'Đánh dấu đã đi'}</Text>
            </Control>}
            {activity.placeName&&<Control accessibilityRole="link" accessibilityLabel="Mở địa điểm trên bản đồ" style={styles.activityIconAction}
              onPress={()=>{const query=activity.latitude!=null&&activity.longitude!=null
                ? `${activity.latitude},${activity.longitude}` : activity.address||activity.placeName||''
                void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`)}}>
              <AppIcon icon={MapPin} color={colors.primary} size={18} /><Text style={ui.small}>Bản đồ</Text>
            </Control>}
          </View>
        </View>
      </View>
      <View style={ui.row}>
        <Chip label="Sửa hoạt động" disabled={busy} press={()=>setEditing(activity)} />
        <Chip label="Lên trước" disabled={busy||n===0} press={()=>order(n,-1)} />
        <Chip label="Xuống sau" disabled={busy||n===day.activities.length-1} press={()=>order(n,1)} />
        {data.days.length>1&&<Chip label="Chuyển ngày" disabled={busy} press={()=>setMoving(activity)} />}
        <Chip danger label="Xóa hoạt động" disabled={busy} press={()=>confirm({
          title:'Xóa hoạt động?',copy:'Mục này sẽ bị xóa khỏi lịch trình ngày đã chọn.',label:'Xóa hoạt động',
          action:async()=>{await mutate(()=>tripService.removeActivity(id,day.id,activity.id),'Đã xóa hoạt động.');confirm(undefined)},
        })} />
      </View>
    </View>})}
    {moving&&<Dialog title={moving.title} close={()=>{if(!busy)setMoving(undefined)}}>
      <Text style={ui.copy}>Chọn ngày nhận hoạt động.</Text>
      <View style={ui.row}>{data.days.map((target,n)=>target.id===day.id?null:
        <Chip key={target.id} label={'Ngày '+(n+1)+' · '+dateLabel(target.travelDate)} disabled={busy}
          press={()=>{void (async()=>{
            if(await mutate(()=>tripService.moveActivity(id,day.id,moving.id,target.id),'Đã chuyển hoạt động.'))setSelected(target.id)
            setMoving(undefined)
          })()}} />)}</View>
      <Chip label="Hủy" disabled={busy} press={()=>setMoving(undefined)} />
    </Dialog>}
  </View>
}

function destinationRefFor(data: TripDetail, name?: string | null): DestinationRef {
  const label = data.trip.destinations ?? data.destinations[0]?.name ?? ''
  const route = label.split(/\s*(?:→|;|\|)\s*/)[0]
  const parts = route.split(',').map(part => part.trim()).filter(Boolean)
  return { id: data.destinations[0]?.id, name: name || parts[0] || label,
    region: data.destinations[0]?.name || route || null, country: parts.length > 1 ? parts[parts.length - 1] : null }
}

function DayEditor({day,regions,busy,cancel,save}: {day:Day;regions:TripDetail['destinations'];busy:boolean;cancel:()=>void;save:(id:number,title:string|null)=>Promise<void>}) {
  const [region,setRegion]=useState(day.regionId)
  const [title,setTitle]=useState(day.title??'')
  return <View style={ui.panel}>
    <Field label="Tên ngày · tùy chọn" value={title} onChangeText={setTitle} maxLength={180} />
    <View style={ui.row}>{regions.map(r=><Chip key={r.id} label={r.name} active={r.id===region} press={()=>setRegion(r.id)} />)}</View>
    <View style={ui.row}><Chip label="Hủy" press={cancel} disabled={busy}/><Chip active label="Lưu ngày" disabled={busy} press={()=>{void save(region,title.trim()||null)}} /></View>
  </View>
}

function ActivityEditor({activity,places,currency,busy,cancel,save}: {
  activity?:Activity;places:SavedPlace[];currency:string;busy:boolean;cancel:()=>void;save:(input:ActivityInput)=>Promise<void>
}) {
  const [title,setTitle]=useState(activity?.title??'')
  const [start,setStart]=useState(activity?.startsAt?.slice(0,5)??'')
  const [end,setEnd]=useState(activity?.endsAt?.slice(0,5)??'')
  const [duration,setDuration]=useState(String(activity?.durationMinutes??''))
  const [notes,setNotes]=useState(activity?.notes??'')
  const [cost,setCost]=useState(activity?.estimatedCost??'')
  const [ref,setRef]=useState({placeId:activity?.placeId??null,externalPlaceId:activity?.externalPlaceId??null})
  const [status,setStatus]=useState(activity?.status??'PLANNED')
  const [attempt,setAttempt]=useState(false)
  const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/
  const timeError=(start||end)&&(!time.test(start)||!time.test(end)||start>=end)
  const durationError=!!duration&&(!/^\d+$/.test(duration)||Number(duration)<1||Number(duration)>1440)
  const costError=!!cost&&!moneyPattern.test(cost)
  function submit() {
    setAttempt(true)
    if(!title.trim()||timeError||durationError||costError)return
    void save({title:title.trim(),...ref,startsAt:start||null,endsAt:end||null,durationMinutes:duration?Number(duration):null,
      travelMinutes:activity?.travelMinutes,transportMode:activity?.transportMode,notes:notes.trim()||null,
      estimatedCost:cost.replace(',','.')||null,currencyCode:activity?.currencyCode??currency,status})
  }
  return <View style={ui.panel}>
    <Text accessibilityRole="header" style={ui.title}>{activity?'Sửa hoạt động':'Hoạt động mới'}</Text>
    <Field label="Tên hoạt động" value={title} onChangeText={setTitle} maxLength={180} error={attempt&&!title.trim()?'Nhập tên hoạt động.':undefined} />
    {!!places.length&&<View style={ui.row}>{places.map(place=><Chip key={place.id} label={place.name}
      active={ref.placeId===place.id||ref.externalPlaceId===place.id}
      press={()=>setRef(ref.placeId===place.id||ref.externalPlaceId===place.id?{placeId:null,externalPlaceId:null}:
        {placeId:place.provider==='tripmind'?place.id:null,externalPlaceId:place.provider==='geoapify'?place.id:null})} />)}</View>}
    <View style={styles.columns}>
      <View style={styles.column}><Field label="Bắt đầu (HH:mm)" value={start} onChangeText={setStart} maxLength={5} placeholder="08:30" /></View>
      <View style={styles.column}><Field label="Kết thúc (HH:mm)" value={end} onChangeText={setEnd} maxLength={5} placeholder="10:00"
        error={attempt&&timeError?'Nhập đủ hai giờ. Giờ kết thúc phải sau giờ bắt đầu.':undefined} /></View>
    </View>
    <Field label="Thời lượng dự kiến (phút)" value={duration} onChangeText={setDuration} maxLength={4} keyboardType="number-pad"
      error={attempt&&durationError?'Nhập thời lượng từ 1 đến 1440 phút.':undefined} />
    <Field label={'Chi phí dự kiến ('+(activity?.currencyCode??currency)+')'} value={cost} onChangeText={setCost}
      maxLength={20} keyboardType="decimal-pad" error={attempt&&costError?'Nhập số tiền không âm.':undefined} />
    <Field label="Ghi chú hoạt động" value={notes} onChangeText={setNotes} maxLength={4000} multiline />
    <View style={ui.row}>{(['PLANNED','DONE','SKIPPED'] as const).map(value=><Chip key={value}
      label={{PLANNED:'Dự kiến',DONE:'Đã xong',SKIPPED:'Bỏ qua'}[value]} active={status===value} press={()=>setStatus(value)} />)}</View>
    <View style={ui.row}>
      <Chip label="Hủy" disabled={busy} press={cancel} /><Chip active label={busy?'Đang lưu…':'Lưu hoạt động'} disabled={busy} press={submit} />
    </View>
  </View>
}

function SummaryRow({label,value}:{label:string;value:string}) {
  return <View style={styles.summaryRow}><Text style={styles.summaryLabel}>{label}</Text><Text style={styles.summaryValue}>{value}</Text></View>
}

const styles=StyleSheet.create({
  page:{flex:1,backgroundColor:colors.background},
  header:{minHeight:380,backgroundColor:colors.dark,overflow:'hidden',justifyContent:'flex-end'},
  hero:{flex:1,minHeight:380,justifyContent:'flex-end',paddingTop:78,paddingBottom:space.xxl,gap:space.sm},
  heroBack:{position:'absolute',left:18,top:16,zIndex:2,minHeight:42,flexDirection:'row',alignItems:'center',gap:7,
    borderRadius:30,borderWidth:1,borderColor:'#FFFFFF66',backgroundColor:'#102B3569',paddingHorizontal:13},
  heroBackText:{color:'#FFFFFF',fontSize:12,fontWeight:'700'},
  heroActions:{flexDirection:'row',gap:space.sm,paddingTop:space.xs},
  content:{gap:space.lg},
  headerTitle:{fontSize:32,lineHeight:40,fontWeight:'800',color:'#FFFFFF',letterSpacing:-0.6},
  region:{fontSize:18,fontWeight:'600',color:'#D4E5E9'},
  headerCopy:{fontSize:14,lineHeight:21,color:'#D4E5E9'},
  columns:{flexDirection:'row',flexWrap:'wrap',gap:space.lg},
  column:{flex:1,minWidth:132},
  dashboardColumns:{flexDirection:'row',alignItems:'flex-start',gap:space.md},
  dashboardMain:{flex:1.9,minWidth:0},
  dashboardAside:{flex:1,minWidth:280},
  placeCopy:{flex:1,minWidth:165},
  days:{gap:space.sm,paddingVertical:space.xs},
  timeline:{borderStartColor:colors.accent,borderStartWidth:2,paddingStart:space.md,paddingVertical:space.sm,gap:space.xs},
  overviewCard:{backgroundColor:colors.dark,borderRadius:22,padding:space.xl,gap:space.sm},
  sectionEyebrow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:space.sm},
  eyebrowText:{color:'#BBD9E2',fontSize:11,fontWeight:'700',letterSpacing:1.2},
  statusPill:{overflow:'hidden',borderRadius:30,paddingHorizontal:12,paddingVertical:6,backgroundColor:'#FFFFFF1A',color:'#FFF',fontSize:12,fontWeight:'600'},
  overviewTitle:{color:'#FFF',fontSize:32,lineHeight:40,fontWeight:'800',letterSpacing:-0.8},
  overviewRegion:{color:'#D4E5E9',fontSize:18,fontWeight:'600'},
  overviewMeta:{color:'#D5DED8',fontSize:14,lineHeight:21},
  metricRow:{flexDirection:'row',flexWrap:'wrap',gap:space.sm,marginTop:space.md},
  metric:{flexGrow:1,minWidth:110,padding:space.md,borderRadius:14,backgroundColor:'#FFFFFF12',gap:5},
  metricLabel:{color:'#BBD9E2',fontSize:10,fontWeight:'700',letterSpacing:0.8},
  metricValue:{color:'#FFF',fontSize:15,fontWeight:'700'},
  sectionCard:{backgroundColor:colors.paper,borderWidth:1,borderColor:'#E6EAE7',borderRadius:18,padding:space.lg,gap:space.md},
  cardTitle:{color:'#18352A',fontSize:19,lineHeight:26,fontWeight:'700'},
  dayPreview:{flexDirection:'row',alignItems:'center',gap:space.md,paddingTop:space.md,borderTopWidth:1,borderTopColor:'#EEF0EE'},
  dayNumber:{height:42,width:42,borderRadius:14,backgroundColor:colors.tint,alignItems:'center',justifyContent:'center'},
  dayNumberText:{color:colors.primary,fontSize:13,fontWeight:'800'},
  dayCopy:{flex:1,minWidth:0,gap:2},dayTitle:{color:'#1C3028',fontSize:15,fontWeight:'700'},
  activityCard:{gap:space.md,padding:space.md,borderWidth:1,borderColor:'#E6EAE7',borderRadius:16,backgroundColor:colors.paper},
  activityCardWide:{flexDirection:'row',alignItems:'stretch'},
  activityImage:{overflow:'hidden',borderRadius:13,backgroundColor:colors.tint},
  activityImageWide:{width:'33%',height:206,flexShrink:0},
  activityImageCompact:{width:'100%',height:185},
  activityBody:{flex:1,minWidth:0,gap:space.sm},
  activityTitle:{flex:1,minWidth:0,color:colors.dark,fontSize:18,lineHeight:25,fontWeight:'800'},
  visitedBadge:{color:'#176A45',fontSize:11,fontWeight:'700',paddingHorizontal:9,paddingVertical:5,borderRadius:15,backgroundColor:'#E2F2E9'},
  activityIconAction:{minHeight:40,flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:9,borderRadius:10,borderWidth:1,borderColor:colors.line},
  activityVisited:{backgroundColor:'#E2F2E9',borderColor:'#A5D2B6'},
  imageCredits:{flexDirection:'row',flexWrap:'wrap',gap:space.md,paddingHorizontal:space.sm,paddingBottom:space.sm},
  creditLink:{minHeight:30,justifyContent:'center'},creditText:{color:colors.mid,fontSize:11,fontWeight:'600',textDecorationLine:'underline'},
  activityPreview:{color:'#66756C',fontSize:12,lineHeight:18},
  summaryRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'flex-start',gap:space.md,paddingVertical:space.sm,borderBottomWidth:1,borderBottomColor:'#EEF0EE'},
  summaryLabel:{color:'#79847D',fontSize:13},summaryValue:{flex:1,color:'#23372D',fontSize:13,fontWeight:'600',textAlign:'right'},
  suggestionGroup:{gap:space.sm,paddingTop:space.md,borderTopWidth:1,borderTopColor:'#EEF0EE'},
  suggestionTitle:{color:'#30483A',fontSize:14,fontWeight:'700'},
  suggestion:{flexDirection:'row',alignItems:'center',gap:space.sm,paddingVertical:space.sm,borderTopWidth:1,borderTopColor:'#F0F2F0'},
  suggestionImage:{width:112,height:92,flexShrink:0,borderRadius:12,overflow:'hidden'},
  suggestionName:{color:'#25382D',fontSize:14,fontWeight:'700'},
  budgetValue:{fontSize:24,lineHeight:32,color:colors.dark,fontWeight:'800'},
})
