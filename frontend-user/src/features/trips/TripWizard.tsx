import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, MapPin } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import { ActionLink, AppIcon, ResponsiveContainer } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import { CatalogMessage, EditorialHeading, EditorialPhoto } from '../catalog/EditorialUI'
import { GeoapifyAttribution } from '../catalog/PlaceDetails'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { destinationService, externalPlaceService, recommendationService, tripTemplateService, type TemplateDetail } from '../../services/catalog'
import { tripError, tripService, type PartyType, type PlaceRef, type Transport, type TravelStyle, type TripDetail, type TripInput } from '../../services/trips'
import { colors, space } from '../../theme'
import { addDays, Chip, DateField, dateLabel, Field, Message, moneyLabel, moneyPattern, paces, parties, today, transports, tripDays, ui, validDate } from './TripControls'

type Picked = { ref: PlaceRef; name: string; region: string | null; imageUrl: string | null }
type Draft = { title: string; start: string; end: string; size: string; party?: PartyType; names: string[];
  regions: number[]; interests: number[]; pace?: TravelStyle; transport?: Transport; budget: string; notes: string; places: Picked[] }
const steps = ['Điểm đến', 'Thời gian', 'Thành viên', 'Ngân sách và sở thích', 'Xác nhận']
const empty = (date: string): Draft => ({ title:'',start:date,end:date,size:'1',party:'SOLO',names:[],regions:[],interests:[],budget:'',notes:'',places:[] })
const refKey = (ref: PlaceRef) => ref.placeId ?? ref.externalId
const asKeys = <T extends string>(value: Record<T,string>) => Object.keys(value) as T[]

function requestId() {
  const bytes = new Uint8Array(16)
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes)
  else for (let i=0; i<bytes.length; i++) bytes[i] = Math.floor(Math.random()*256)
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, value => value.toString(16).padStart(2,'0')).join('')
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-')
}

export function CreateTripPage() {
  const { template, place, external } = useLocalSearchParams<{ template?: string; place?: string; external?: string }>()
  return <TripEditor key={[template,place,external].join('/')} templateKey={template} placeKey={place} externalKey={external} />
}

export function EditTripPage() {
  const { id } = useLocalSearchParams<{ id:string }>()
  const trip = useCatalogResource(useCallback((signal: AbortSignal) => tripService.detail(id,signal),[id]))
  if (trip.status !== 'ready') return <ResponsiveContainer style={ui.page}>
    <EditorialHeading title="Chỉnh sửa chuyến đi" />
    <CatalogMessage loading={trip.status==='loading'} message={trip.status==='loading' ? 'Đang tải chuyến đi…' : trip.message}
      retry={trip.status==='error' && !trip.missing ? trip.retry : undefined} />
    <ActionLink href="/trips" label="Về chuyến đi của tôi" icon={ArrowLeft} variant="quiet" />
  </ResponsiveContainer>
  return <TripEditor key={id} current={trip.data} />
}

function TripEditor({ current, templateKey, placeKey, externalKey }: { current?: TripDetail; templateKey?: string; placeKey?: string; externalKey?: string }) {
  const [date] = useState(today)
  const router = useRouter()
  const { width } = useWindowDimensions()
  const loadTemplate = useCallback((signal: AbortSignal) => tripTemplateService.detail(templateKey!,signal),[templateKey])
  const template = useCatalogResource(templateKey ? loadTemplate : null)
  const internalLoader = useCallback((signal: AbortSignal) => destinationService.guide(placeKey!,signal),[placeKey])
  const externalLoader = useCallback((signal: AbortSignal) => externalPlaceService.details('geoapify',externalKey!,signal),[externalKey])
  const initialPlace = useCatalogResource(placeKey ? internalLoader : null)
  const initialExternal = useCatalogResource(externalKey ? externalLoader : null)
  const [draft,setDraft] = useState<Draft>(() => current ? {
    title:current.trip.title, start:current.trip.startDate, end:current.trip.endDate, size:String(current.trip.partySize),
    party:current.partyType??undefined, names:current.companions.map(x=>x.name), regions:current.destinations.map(x=>x.id),
    interests:current.interests.map(x=>x.id), pace:current.travelStyle??undefined, transport:current.transportMode??undefined,
    budget:current.trip.budgetAmount??'',notes:current.notes??'',places:[],
  } : empty(date))
  const [step,setStep] = useState(0)
  const [attempted,setAttempted] = useState(false)
  const [failure,setFailure] = useState('')
  const [busy,setBusy] = useState(false)
  const submitting = useRef(false)
  const once = useRef(false)
  const key = useRef<{ input: string; id: string } | null>(null)
  const [query,setQuery] = useState('')
  const [search,setSearch] = useState('')
  const [page,setPage] = useState(0)
  const [geoQuery,setGeoQuery] = useState('')
  const update = <K extends keyof Draft>(field: K, value: Draft[K]) => setDraft(prev=>({...prev,[field]:value}))
  const loadPlaces = useCallback((signal: AbortSignal) => destinationService.search({q:search,page,size:6,sort:'relevance'},signal),[search,page])
  const places = useCatalogResource(step===0 && !templateKey ? loadPlaces : null)
  const geoLoader = useCallback((signal: AbortSignal) => externalPlaceService.search({q:geoQuery},signal),[geoQuery])
  const geo = useCatalogResource(step===0 && geoQuery ? geoLoader : null)
  const filters = useCatalogResource(destinationService.filters)
  const interests = useCatalogResource(recommendationService.interests)
  const copied = templateKey && template.status==='ready' ? template.data : null
  const end = copied && copied.days.length && validDate(draft.start) ? addDays(draft.start,copied.days.length-1) : draft.end
  const duration = tripDays(draft.start,end)
  const regionNames = new Map<number,string>(current?.destinations.map(x=>[x.id,x.name]) ?? [])
  if (filters.status==='ready') filters.data.regions.forEach(r=>regionNames.set(r.id,r.name))

  useEffect(() => {
    if (once.current) return
    if (templateKey && template.status==='ready') {
      once.current=true
      setDraft(prev=>({...prev,title:template.data.template.title,regions:[template.data.template.primaryRegionId]}))
    } else if (placeKey && initialPlace.status==='ready') {
      once.current=true
      const p=initialPlace.data.place
      setDraft(prev=>({...prev,regions:[p.regionId],places:[{ref:{placeId:p.id},name:p.name,region:p.region,imageUrl:p.imageUrl}]}))
    } else if (externalKey && initialExternal.status==='ready') {
      once.current=true
      const p=initialExternal.data
      setDraft(prev=>({...prev,places:[{ref:{externalId:externalKey},name:p.name,region:p.region,imageUrl:null}]}))
    }
  },[templateKey,template.status,placeKey,initialPlace.status,externalKey,initialExternal.status])

  function togglePlace(item: Picked, regionId?: number) {
    setDraft(prev=>{
      const exists=prev.places.some(p=>refKey(p.ref)===refKey(item.ref))
      if (exists) return {...prev,places:prev.places.filter(p=>refKey(p.ref)!==refKey(item.ref))}
      if (prev.places.length>=24) return prev
      return {...prev,places:[...prev.places,item],regions:regionId && !prev.regions.includes(regionId)?[...prev.regions,regionId]:prev.regions}
    })
  }

  const titleError=!draft.title.trim() ? 'Nhập tên chuyến đi.' : ''
  const regionError=!draft.regions.length && !copied ? 'Chọn ít nhất một khu vực cho lịch trình.' : ''
  const dateError=duration < 1 || duration >90 ? 'Chọn khoảng thời gian từ 1 đến 90 ngày. Ngày về phải từ ngày đi trở đi.' : ''
  const size=Number(draft.size)
  const sizeError=!/^\d+$/.test(draft.size) || size<1 || size>100 || (draft.party==='SOLO' && size!==1) || (draft.party==='COUPLE' && size!==2)
    ? 'Nhập số người từ 1 đến 100 và phù hợp với kiểu nhóm.' : draft.names.filter(x=>x.trim()).length >= size
    ? 'Tên người đồng hành phải ít hơn tổng số người.' : ''
  const budgetError=draft.budget && !moneyPattern.test(draft.budget.trim()) ? 'Nhập số tiền không âm, tối đa 15 chữ số phần nguyên.' : ''
  const errors=[regionError,dateError,sizeError,budgetError,titleError]

  function go(next: number) { setAttempted(false);setFailure('');setStep(next) }
  function advance() {
    setAttempted(true)
    if (!errors[step]) go(step+1)
  }
  async function submit() {
    if (submitting.current) return
    const invalid=errors.findIndex(Boolean)
    if (invalid>=0) { setStep(invalid);setAttempted(true);return }
    const input: TripInput = {
      title:draft.title.trim(),startDate:draft.start,endDate:end,partySize:size,partyType:draft.party,
      companions:draft.names.map(x=>x.trim()).filter(Boolean),regionIds:draft.regions,interestIds:draft.interests,
      travelStyle:draft.pace,transportMode:draft.transport,budgetAmount:draft.budget.trim().replace(',','.')||null,
      currencyCode:current?.trip.currencyCode??'VND',notes:draft.notes.trim()||null,
      sourceTemplateId:copied?.template.id,version:current?.trip.version,places:current?undefined:draft.places.map(p=>p.ref),
    }
    const fingerprint=JSON.stringify(input)
    if (!key.current || key.current.input!==fingerprint) key.current={input:fingerprint,id:requestId()}
    submitting.current=true;setBusy(true);setFailure('')
    try {
      const result=current ? await tripService.update(current.trip.id,input) : await tripService.create({...input,clientRequestId:key.current.id})
      router.replace({pathname:'/trips/[id]',params:{id:result.trip.id,notice:current?'updated':'created'}})
    } catch(error) { setFailure(tripError(error)) }
    finally { submitting.current=false;setBusy(false) }
  }

  if (templateKey && template.status!=='ready') return <ResponsiveContainer style={ui.page}>
    <EditorialHeading title="Dùng lịch trình mẫu" />
    <CatalogMessage loading={template.status==='loading'} message={template.status==='loading'?'Đang tải lịch trình mẫu…':template.message}
      retry={template.status==='error'&&!template.missing?template.retry:undefined} />
    <ActionLink href="/itinerary-templates" label="Xem lịch trình mẫu" variant="quiet" />
  </ResponsiveContainer>

  const selectedRegions = copied ? copied.template.region : draft.regions.map(id=>regionNames.get(id)).filter(Boolean).join(' · ')
  return <ResponsiveContainer style={ui.page}>
    <ActionLink href={current ? {pathname:'/trips/[id]',params:{id:current.trip.id}} : '/trips'} label={current?'Về chi tiết chuyến đi':'Chuyến đi của tôi'} icon={ArrowLeft} variant="quiet" />
    <EditorialHeading title={current?'Chỉnh sửa chuyến đi':copied?'Dùng lịch trình mẫu':'Tạo chuyến đi'} />
    <View style={styles.progress}>
      <Text style={ui.label} accessibilityLiveRegion="polite">Bước {step+1}/5 · {steps[step]}</Text>
      <View style={styles.progressBars} accessibilityRole="progressbar" accessibilityValue={{min:0,max:5,now:step+1}}>
        {steps.map((name,i)=><View key={name} style={[styles.progressBar,i<=step&&styles.progressActive]} />)}
      </View>
      {width>=800 && <View style={ui.row}>{steps.map((name,i)=><Chip key={name} label={name} active={i===step} disabled={i>step||busy} press={()=>go(i)} />)}</View>}
    </View>
    <View style={[styles.layout,width>=1030&&styles.layoutWide]}>
      <View style={styles.main}>
        {step===0 && (copied ? <TemplatePreview template={copied} /> : <>
          <Text accessibilityRole="header" style={ui.title}>Chọn điểm đến</Text>
          {(initialPlace.status==='error'||initialExternal.status==='error') && <Message error>Chưa tải được địa điểm đã chọn. Em có thể tìm lại bên dưới.</Message>}
          {!current && <>
            <Field label="Tìm điểm đến" value={query} onChangeText={value=>{setQuery(value);setGeoQuery('')}} maxLength={120}
              onSubmitEditing={()=>{setPage(0);setSearch(query.trim())}} placeholder="Ví dụ Hội An, Ninh Bình" />
            <View style={ui.row}>
              <Chip label="Tìm trong TripMind" press={()=>{setPage(0);setSearch(query.trim());setGeoQuery('')}} />
              <Chip label="Tìm với Geoapify" disabled={query.trim().length<2} press={()=>setGeoQuery(query.trim())} />
            </View>
            {draft.places.length>0 && <View style={ui.panel}>
              <Text style={ui.label}>Địa điểm đã chọn · {draft.places.length}/24</Text>
              {draft.places.map((p,index)=><View key={refKey(p.ref)} style={ui.spread}>
                <Text style={ui.small}>{index+1}. {p.name}{p.ref.externalId?' · Geoapify':''}</Text>
                <Chip label={'Bỏ ' + p.name} press={()=>togglePlace(p)} />
              </View>)}
            </View>}
            {places.status==='loading'&&<CatalogMessage message="Đang tìm điểm đến…" loading />}
            {places.status==='error'&&<CatalogMessage message={places.message} retry={places.retry} />}
            {places.status==='ready'&&<>
              {places.data.items.length===0&&<Message>Chưa có kết quả nội bộ phù hợp.</Message>}
              <View style={styles.results}>{places.data.items.map(p=><PickerCard key={p.id}
                place={{ref:{placeId:p.id},name:p.name,region:p.region,imageUrl:p.imageUrl}} active={draft.places.some(x=>x.ref.placeId===p.id)}
                disabled={draft.places.length>=24&&!draft.places.some(x=>x.ref.placeId===p.id)} press={()=>togglePlace({ref:{placeId:p.id},name:p.name,region:p.region,imageUrl:p.imageUrl},p.regionId)} />)}</View>
              {places.data.totalPages>1&&<View style={ui.row}>
                <Chip label="Trang trước" disabled={page===0} press={()=>setPage(page-1)} />
                <Text style={ui.small}>Trang {page+1}/{places.data.totalPages}</Text>
                <Chip label="Trang sau" disabled={page+1>=places.data.totalPages} press={()=>setPage(page+1)} />
              </View>}
            </>}
            {!!geoQuery&&<View style={ui.panel}>
              <Text style={ui.label}>Kết quả Geoapify</Text>
              {geo.status==='loading'&&<CatalogMessage message="Đang tìm thêm…" loading />}
              {geo.status==='error'&&<CatalogMessage message={geo.message} retry={geo.retry} />}
              {geo.status==='ready'&&(!geo.data.length?<Message>Chưa có địa điểm phù hợp.</Message>:
                geo.data.map(p=>{
                  const selected=draft.places.some(x=>x.ref.externalId===p.externalId)
                  return <PickerCard key={p.externalId} active={selected} disabled={draft.places.length>=24&&!selected}
                    place={{ref:{externalId:p.externalId},name:p.name,region:p.region,imageUrl:null}}
                    press={()=>togglePlace({ref:{externalId:p.externalId},name:p.name,region:p.region,imageUrl:null},
                      filters.status==='ready'?filters.data.regions.find(r=>r.name===p.region)?.id:undefined)} />
                }))}
              <GeoapifyAttribution />
            </View>}
          </>}
          <Text style={ui.label}>Khu vực theo thứ tự hành trình</Text>
          <Text style={ui.small}>Ngày mới dùng khu vực đầu tiên. Em có thể chọn khu vực của từng ngày sau khi lưu.</Text>
          {filters.status==='error'&&<CatalogMessage message={filters.message} retry={filters.retry} />}
          <View style={ui.row}>{[...regionNames].map(([id,name])=>{
            const index=draft.regions.indexOf(id)
            return <Chip key={id} label={(index>=0?String(index+1)+'. ':'')+name} active={index>=0}
              press={()=>update('regions',index>=0?draft.regions.filter(value=>value!==id):[...draft.regions,id])} />
          })}</View>
          {attempted&&!!regionError&&<Message error>{regionError}</Message>}
        </>)}
        {step===1&&<>
          <Text accessibilityRole="header" style={ui.title}>Chọn ngày đi và ngày về</Text>
          <DateField label="Ngày bắt đầu" value={draft.start} change={value=>update('start',value)} />
          {copied ? <Text style={ui.copy}>Ngày kết thúc · {dateLabel(end)} theo {copied.days.length} ngày của mẫu</Text>
            : <DateField label="Ngày kết thúc" value={draft.end} change={value=>update('end',value)} error={attempted?dateError:undefined} />}
          {duration>0&&duration<=90&&<Message>{duration} ngày · {duration-1} đêm</Message>}
          {copied && attempted && !!dateError && <Message error>{dateError}</Message>}
          {current&&<Text style={ui.small}>Đổi ngày bắt đầu sẽ dời lịch theo thứ tự ngày. Ngày hoặc khu vực còn hoạt động cần được xử lý trước khi bỏ.</Text>}
        </>}
        {step===2&&<>
          <Text accessibilityRole="header" style={ui.title}>Ai sẽ đi cùng em?</Text>
          <View style={ui.row}>{asKeys(parties).map(item=><Chip key={item} label={parties[item]} active={draft.party===item}
            press={()=>setDraft(prev=>({...prev,party:item,size:item==='SOLO'?'1':item==='COUPLE'?'2':prev.size}))} />)}</View>
          <Field label="Tổng số người" value={draft.size} onChangeText={value=>update('size',value)} keyboardType="number-pad" maxLength={3}
            error={attempted?sizeError:undefined} />
          <Text style={ui.small}>Tên người đồng hành là tùy chọn. Họ vẫn không có quyền truy cập chuyến đi.</Text>
          {draft.names.map((name,i)=><View key={i} style={styles.nameRow}>
            <View style={styles.main}><Field label={'Người đồng hành ' + (i+1)} value={name} maxLength={100}
              onChangeText={value=>update('names',draft.names.map((existing,index)=>index===i?value:existing))} /></View>
            <Chip label={'Bỏ người ' + (i+1)} press={()=>update('names',draft.names.filter((_,index)=>i!==index))} />
          </View>)}
          <View style={ui.row}><Chip label="Thêm tên người đồng hành" disabled={draft.names.length>=Math.min(99,size-1)}
            press={()=>update('names',[...draft.names,''])} /></View>
        </>}
        {step===3&&<>
          <Text accessibilityRole="header" style={ui.title}>Ngân sách và sở thích</Text>
          <Field label={'Ngân sách dự kiến (' + (current?.trip.currencyCode??'VND') + ') · tùy chọn'} value={draft.budget}
            onChangeText={value=>update('budget',value)} keyboardType="decimal-pad" maxLength={20} error={attempted?budgetError:undefined} />
          <Text style={ui.label}>Sở thích</Text>
          {interests.status==='error'&&<CatalogMessage message={interests.message} retry={interests.retry} />}
          <View style={ui.row}>{interests.status==='ready'&&interests.data.map(i=><Chip key={i.id} label={i.name}
            active={draft.interests.includes(Number(i.id))} press={()=>update('interests',draft.interests.includes(Number(i.id))
              ?draft.interests.filter(value=>value!==Number(i.id)):[...draft.interests,Number(i.id)])} />)}</View>
          <Text style={ui.label}>Nhịp độ</Text>
          <View style={ui.row}>{asKeys(paces).map(item=><Chip key={item} label={paces[item]} active={draft.pace===item}
            press={()=>update('pace',draft.pace===item?undefined:item)} />)}</View>
          <Text style={ui.label}>Phương tiện dự kiến</Text>
          <View style={ui.row}>{asKeys(transports).map(item=><Chip key={item} label={transports[item]} active={draft.transport===item}
            press={()=>update('transport',draft.transport===item?undefined:item)} />)}</View>
        </>}
        {step===4&&<>
          <Text accessibilityRole="header" style={ui.title}>Xác nhận chuyến đi</Text>
          <Field label="Tên chuyến đi" value={draft.title} onChangeText={value=>update('title',value)} maxLength={180}
            error={attempted?titleError:undefined} />
          <Field label="Ghi chú · tùy chọn" value={draft.notes} onChangeText={value=>update('notes',value)} maxLength={4000} multiline />
          {!!draft.names.filter(x=>x.trim()).length&&<Text style={ui.copy}>Người đồng hành · {draft.names.filter(x=>x.trim()).join(', ')}</Text>}
          {interests.status==='ready'&&draft.interests.length>0&&<Text style={ui.copy}>
            Sở thích · {interests.data.filter(i=>draft.interests.includes(Number(i.id))).map(i=>i.name).join(', ')}
          </Text>}
          {draft.places.map(item=><Text key={refKey(item.ref)} style={ui.copy}>{item.name}{item.ref.externalId?' · Geoapify':''}</Text>)}
        </>}
        {!!failure&&<Message error>{failure}</Message>}
        <View style={ui.spread}>
          <Chip label="Bước trước" disabled={step===0||busy} press={()=>go(step-1)} />
          <Chip active label={step===4?(busy?'Đang lưu…':current?'Lưu thay đổi':'Tạo chuyến đi'): 'Tiếp tục'}
            disabled={busy || step===0 && (!!placeKey && initialPlace.status==='loading' || !!externalKey && initialExternal.status==='loading')}
            press={step===4?()=>{void submit()}:advance} />
        </View>
      </View>
      <View style={[styles.aside,width>=1030&&styles.asideWide]}>
        <Text style={ui.title}>{draft.title.trim()||'Tổng quan chuyến đi'}</Text>
        {!!selectedRegions&&<Text style={ui.copy}>{selectedRegions}</Text>}
        <Text style={ui.copy}>{dateLabel(draft.start)} – {dateLabel(end)}</Text>
        <Text style={ui.small}>{duration>0&&duration<=90?duration+' ngày · '+(duration-1)+' đêm · ':''}{draft.size||'1'} người</Text>
        <Text style={ui.small}>{moneyLabel(draft.budget.trim().replace(',','.')||null,current?.trip.currencyCode??'VND')}</Text>
        {copied&&<Text style={ui.small}>{copied.days.reduce((total,day)=>total+day.activities.length,0)} hoạt động từ mẫu</Text>}
      </View>
    </View>
  </ResponsiveContainer>
}

function TemplatePreview({template}: {template: TemplateDetail}) {
  return <View style={ui.stack}>
    <EditorialPhoto url={template.template.coverUrl} height={190} />
    <Text accessibilityRole="header" style={ui.title}>{template.template.title}</Text>
    <Text style={ui.copy}>{template.template.region} · {template.days.length} ngày</Text>
    {template.days.map(day=><Text key={day.id} style={ui.small}>Ngày {day.dayNumber} · {day.title||day.activities.length+' hoạt động'}</Text>)}
  </View>
}

function PickerCard({ place, active, disabled, press }: { place: Picked; active: boolean; disabled: boolean; press: () => void }) {
  return <View style={styles.picker}>
    {place.imageUrl ? <View style={styles.thumb}><EditorialPhoto url={place.imageUrl} height={66} /></View> : <View style={styles.pin}><AppIcon icon={MapPin} /></View>}
    <View style={styles.main}><Text style={ui.label}>{place.name}</Text><Text style={ui.small}>{[place.region,place.ref.externalId?'Geoapify':'TripMind'].filter(Boolean).join(' · ')}</Text></View>
    <Chip label={active?'Đã chọn':'Chọn'} accessibleName={(active?'Bỏ chọn ':'Chọn ') + place.name}
      active={active} disabled={disabled} press={press} />
  </View>
}

const styles=StyleSheet.create({
  progress:{gap:space.sm}, progressBars:{flexDirection:'row',gap:space.xs},
  progressBar:{flex:1,height:5,borderRadius:8,backgroundColor:colors.line},progressActive:{backgroundColor:colors.primary},
  layout:{gap:space.lg},layoutWide:{flexDirection:'row',alignItems:'flex-start',gap:space.xxl},
  main:{flex:1,minWidth:0,gap:space.md},aside:{padding:space.lg,gap:space.sm,backgroundColor:colors.tint,borderRadius:8},asideWide:{width:'30%'},
  results:{gap:space.sm},picker:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:space.sm,paddingVertical:space.xs,
    borderBottomWidth:StyleSheet.hairlineWidth,borderColor:colors.line},
  thumb:{width:68},pin:{width:46,height:46,borderRadius:8,backgroundColor:colors.tint,alignItems:'center',justifyContent:'center'},
  nameRow:{flexDirection:'row',alignItems:'flex-end',gap:space.sm},
})
