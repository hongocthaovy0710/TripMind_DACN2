import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, MapPin } from 'lucide-react-native'
import { useCallback, useRef, useState } from 'react'
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { ActionLink, AppIcon, ResponsiveContainer } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import { CatalogMessage, EditorialHeading, EditorialPhoto } from '../catalog/EditorialUI'
import { GeoapifyAttribution } from '../catalog/PlaceDetails'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { TripMap } from '../maps/TripMap'
import { tripError, tripService, type Activity, type ActivityInput, type Day, type SavedPlace, type TripDetail, type TripStatus } from '../../services/trips'
import { colors, editorial, space } from '../../theme'
import { Chip, dateLabel, Dialog, Field, Message, moneyLabel, moneyPattern, paces, parties, statuses, transports, tripDays, ui } from './TripControls'

type Tab = 'Tổng quan' | 'Lịch trình' | 'Bản đồ' | 'Địa điểm' | 'Thành viên'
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
  const [confirm,setConfirm]=useState<Confirmation>()
  const [name,setName]=useState('')
  const router=useRouter()
  const {width}=useWindowDimensions()
  const t=data.trip
  const id=t.id
  const duration=tripDays(t.startDate,t.endDate)

  const mutate:Mutation=async(request,message='Đã lưu thay đổi.')=>{
    if (pending.current) return false
    pending.current=true;setBusy(true);setError('');setNotice('')
    try {setData(await request());setNotice(message);return true}
    catch (failure) {setError(tripError(failure));return false}
    finally {pending.current=false;setBusy(false)}
  }
  async function remove() {
    if (pending.current) return
    pending.current=true;setBusy(true);setError('')
    try {await tripService.remove(id);router.replace('/trips')}
    catch(failure) {setError(tripError(failure))}
    finally {pending.current=false;setBusy(false);setConfirm(undefined)}
  }

  return <ResponsiveContainer style={ui.page}>
    <ActionLink href="/trips" label="Về chuyến đi của tôi" icon={ArrowLeft} variant="quiet" />
    <View style={styles.header}>
      {t.coverUrl&&<EditorialPhoto url={t.coverUrl} height={width>=1000?290:190} featured />}
      <View style={styles.hero}>
        <Text style={ui.small}>{statuses[t.displayStatus]}</Text>
        <EditorialHeading title={t.title} />
        <Text style={styles.region}>{t.destinations}</Text>
        <Text style={ui.copy}>{dateLabel(t.startDate)} – {dateLabel(t.endDate)} · {duration} ngày {duration-1} đêm · {t.partySize} người</Text>
        <ActionLink href={{pathname:'/trips/[id]/edit',params:{id}}} label="Chỉnh sửa chuyến đi" />
      </View>
    </View>
    <View style={ui.row}>{(['Tổng quan','Lịch trình','Bản đồ','Địa điểm','Thành viên'] as const).map(item=>
      <Chip key={item} label={item} active={tab===item} press={()=>setTab(item)} />)}</View>
    {!!noticeText&&<Message>{noticeText}</Message>}
    {!!error&&<Message error>{error}</Message>}
    {tab==='Tổng quan'&&<View style={[ui.stack,width>=950&&styles.columns]}>
      <View style={[ui.stack,styles.column]}>
        <Text accessibilityRole="header" style={ui.title}>Kế hoạch chuyến đi</Text>
        <View style={ui.panel}>
          <Text style={ui.label}>Ngân sách dự kiến</Text><Text style={ui.copy}>{moneyLabel(t.budgetAmount,t.currencyCode)}</Text>
          {!!data.partyType&&<Text style={ui.copy}>Nhóm · {parties[data.partyType]}</Text>}
          {!!data.travelStyle&&<Text style={ui.copy}>Nhịp độ · {paces[data.travelStyle]}</Text>}
          {!!data.transportMode&&<Text style={ui.copy}>Phương tiện · {transports[data.transportMode]}</Text>}
          {!!data.interests.length&&<Text style={ui.copy}>Sở thích · {data.interests.map(i=>i.name).join(', ')}</Text>}
        </View>
        {!!data.notes&&<View style={ui.stack}><Text style={ui.label}>Ghi chú</Text><Text style={ui.copy}>{data.notes}</Text></View>}
      </View>
      <View style={[ui.stack,styles.column]}>
        <Text accessibilityRole="header" style={ui.title}>Trạng thái</Text>
        <View style={ui.row}>{(['DRAFT','PLANNED','IN_PROGRESS','COMPLETED','CANCELLED'] as TripStatus[]).map(value=>
          <Chip key={value} label={statuses[value]} active={t.status===value} disabled={busy}
            press={()=>{if(t.status!==value)void mutate(()=>tripService.status(id,value),'Đã cập nhật trạng thái.')}} />)}</View>
        <View style={[ui.row,ui.divider]}>
          <Chip label={t.archived?'Khôi phục khỏi lưu trữ':'Lưu trữ chuyến đi'} disabled={busy}
            press={()=>{void mutate(()=>tripService.archive(id,!t.archived),t.archived?'Đã khôi phục chuyến đi.':'Đã lưu trữ chuyến đi.')}} />
          <Chip danger label="Xóa chuyến đi" disabled={busy}
            press={()=>setConfirm({title:'Xóa chuyến đi?',copy:'Chuyến đi cùng lịch trình, địa điểm và người đồng hành sẽ bị ẩn khỏi tài khoản.',label:'Xóa chuyến đi',action:remove})} />
        </View>
      </View>
    </View>}
    {tab==='Lịch trình'&&<Itinerary data={data} mutate={mutate} busy={busy} confirm={setConfirm} />}
    {tab==='Bản đồ'&&<TripMap trip={data} />}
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
        <Chip label={'Bỏ lưu ' + place.name} disabled={busy} press={()=>{void mutate(()=>tripService.removePlace(id,place.id),'Đã bỏ lưu địa điểm.')}} />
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
  </ResponsiveContainer>
}

function Itinerary({data,mutate,busy,confirm}: {data:TripDetail;mutate:Mutation;busy:boolean;confirm:(c?:Confirmation)=>void}) {
  const [selected,setSelected]=useState(data.days[0]?.id)
  const [editing,setEditing]=useState<Activity | 'new'>()
  const [dayEditor,setDayEditor]=useState(false)
  const [moving,setMoving]=useState<Activity>()
  const day=data.days.find(d=>d.id===selected)??data.days[0]
  if(!day)return <Message>Chuyến đi chưa có ngày.</Message>
  const id=data.trip.id
  const index=data.days.findIndex(d=>d.id===day.id)
  const region=data.destinations.find(r=>r.id===day.regionId)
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
        <Chip label="Ngày trước" disabled={index<=0} press={()=>{setEditing(undefined);setSelected(data.days[index-1].id)}} />
        <Chip label="Ngày sau" disabled={index>=data.days.length-1} press={()=>{setEditing(undefined);setSelected(data.days[index+1].id)}} />
      </View>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.days} keyboardShouldPersistTaps="handled">
      {data.days.map((item,n)=><Chip key={item.id} label={'Ngày ' + (n+1) + ' · ' + dateLabel(item.travelDate).slice(0,5)}
        active={item.id===day.id} press={()=>{setSelected(item.id);setEditing(undefined);setDayEditor(false)}} />)}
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
    {day.activities.map((activity,n)=><View key={activity.id} style={styles.timeline}>
      <Text style={ui.small}>{activity.startsAt&&activity.endsAt?activity.startsAt.slice(0,5)+' – '+activity.endsAt.slice(0,5):'Chưa đặt giờ'}</Text>
      <Text style={ui.title}>{activity.title}</Text>
      {!!activity.placeName&&<View style={ui.row}><AppIcon icon={MapPin} size={16} />
        <Text style={ui.copy}>{activity.placeName}</Text>{!!activity.externalPlaceId&&<GeoapifyAttribution />}</View>}
      {!!activity.durationMinutes&&<Text style={ui.small}>{activity.durationMinutes} phút</Text>}
      {!!activity.estimatedCost&&<Text style={ui.small}>Chi phí dự kiến · {moneyLabel(activity.estimatedCost,activity.currencyCode??data.trip.currencyCode)}</Text>}
      {!!activity.notes&&<Text style={ui.copy}>{activity.notes}</Text>}
      {activity.overlaps&&<Message error>Có hoạt động trùng giờ trong ngày này.</Message>}
      {activity.status!=='PLANNED'&&<Text style={ui.small}>{activity.status==='DONE'?'Đã hoàn thành':'Đã bỏ qua'}</Text>}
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
    </View>)}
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

const styles=StyleSheet.create({
  header:{backgroundColor:colors.tint,borderRadius:8,overflow:'hidden'},
  hero:{padding:space.lg,gap:space.sm},
  region:{fontStyle:'italic',fontSize:26,color:editorial.forest},
  columns:{flexDirection:'row',flexWrap:'wrap',gap:space.lg},
  column:{flex:1,minWidth:132},
  placeCopy:{flex:1,minWidth:165},
  days:{gap:space.sm,paddingVertical:space.xs},
  timeline:{borderStartColor:colors.accent,borderStartWidth:2,paddingStart:space.md,paddingVertical:space.sm,gap:space.xs},
})
