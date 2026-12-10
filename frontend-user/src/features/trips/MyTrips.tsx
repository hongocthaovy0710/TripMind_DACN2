import { useFocusEffect, useRouter } from 'expo-router'
import { CalendarDays, Plus } from 'lucide-react-native'
import { useCallback, useState } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import { ActionLink, EmptyState, ResponsiveContainer } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import { CatalogMessage, EditorialHeading, EditorialPhoto } from '../catalog/EditorialUI'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { tripService, type Summary } from '../../services/trips'
import { colors, space } from '../../theme'
import { Chip, dateLabel, Field, moneyLabel, statuses, tripDays, ui } from './TripControls'

const filters = [
  ['ALL','Tất cả'],['DRAFT','Đang lên kế hoạch'],['UPCOMING','Sắp khởi hành'],['IN_PROGRESS','Đang diễn ra'],
  ['COMPLETED','Đã hoàn thành'],['ARCHIVED','Đã lưu trữ'],
]
export function TripsPage() {
  const [draft,setDraft]=useState('')
  const [q,setQ]=useState('')
  const [filter,setFilter]=useState('ALL')
  const [sort,setSort]=useState('updated')
  const [page,setPage]=useState(0)
  const [focus,setFocus]=useState(0)
  useFocusEffect(useCallback(()=>{setFocus(v=>v+1)},[]))
  const load=useCallback((signal: AbortSignal)=>tripService.list({q,filter,sort,page,size:9},signal),[q,filter,sort,page,focus])
  const result=useCatalogResource(load)
  const {width}=useWindowDimensions()
  const cols=width>=1024?3:width>=640?2:1
  function find() {setQ(draft.trim());setPage(0)}
  return <ResponsiveContainer style={ui.page}>
    <EditorialHeading title="Chuyến đi của tôi"><ActionLink href="/trips/create" label="Tạo chuyến đi" icon={Plus} /></EditorialHeading>
    <Text style={ui.copy}>Lên lịch, lưu những nơi muốn ghé và chuẩn bị cho chuyến đi của bạn.</Text>
    <View style={ui.panel}>
      <View style={styles.search}>
        <View style={styles.searchField}><Field label="Tìm chuyến đi" value={draft} onChangeText={setDraft}
          onSubmitEditing={find} maxLength={120} placeholder="Tên hoặc khu vực" /></View>
        <Chip label="Tìm kiếm" active press={find} />
      </View>
      <View style={ui.row}>{filters.map(([id,name])=><Chip key={id} label={name} active={filter===id} press={()=>{setFilter(id);setPage(0)}} />)}</View>
    </View>
    <View style={ui.spread}>
      {result.status==='ready'&&<Text style={ui.small} accessibilityLiveRegion="polite">{result.data.totalElements} chuyến đi</Text>}
      <View style={ui.row}>{[['updated','Mới cập nhật'],['date','Ngày khởi hành'],['title','Tên A–Z']].map(([id,name])=>
        <Chip key={id} label={name} active={sort===id} press={()=>{setSort(id);setPage(0)}} />)}</View>
    </View>
    {result.status==='loading'&&<CatalogMessage message="Đang tải chuyến đi…" loading />}
    {result.status==='error'&&<CatalogMessage message={result.message} retry={result.retry} />}
    {result.status==='ready'&&(result.data.items.length ? <>
      <View style={styles.grid}>{result.data.items.map(trip=><View key={trip.id}
        style={{width:(100/cols)+'%' as `${number}%`,padding:space.xs}}><TripCard trip={trip} /></View>)}</View>
      {result.data.totalPages>1&&<View style={ui.row}>
        <Chip label="Trang trước" disabled={page<1} press={()=>setPage(page-1)} />
        <Text style={ui.small}>Trang {page+1}/{result.data.totalPages}</Text>
        <Chip label="Trang sau" disabled={page+1>=result.data.totalPages} press={()=>setPage(page+1)} />
      </View>}
    </> : <EmptyState icon={CalendarDays} title={filter==='ALL'&&!q?'Bắt đầu chuyến đi đầu tiên':'Chưa có chuyến đi phù hợp'}
      detail={filter==='ALL'&&!q?'Chọn nơi muốn đến và lưu lại hành trình của riêng bạn.':'Thử chọn trạng thái khác hoặc đổi từ khóa.'}
      href={filter==='ALL'&&!q?'/trips/create':undefined} action="Tạo chuyến đi đầu tiên" tonal />)}
  </ResponsiveContainer>
}

function TripCard({trip}: {trip: Summary}) {
  const router=useRouter()
  return <View style={styles.card}>
    {trip.coverUrl ? <EditorialPhoto url={trip.coverUrl} height={192} /> : <View style={styles.coverless}>
      <Text style={styles.route}>{trip.destinations||'Hành trình cá nhân'}</Text>
    </View>}
    <View style={styles.cardBody}>
      <Text style={ui.small}>{statuses[trip.displayStatus]}</Text>
      <Text accessibilityRole="header" style={ui.title}>{trip.title}</Text>
      {trip.coverUrl&&!!trip.destinations&&<Text style={ui.copy}>{trip.destinations}</Text>}
      <Text style={ui.small}>{dateLabel(trip.startDate)} – {dateLabel(trip.endDate)}</Text>
      <Text style={ui.small}>{tripDays(trip.startDate,trip.endDate)} ngày · {trip.partySize} người</Text>
      {trip.budgetAmount!=null&&<Text style={ui.small}>{moneyLabel(trip.budgetAmount,trip.currencyCode)}</Text>}
      <View style={ui.row}>
        <Chip active label="Xem chi tiết" press={()=>router.push({pathname:'/trips/[id]',params:{id:trip.id}})} />
        <Chip label="Chỉnh sửa" press={()=>router.push({pathname:'/trips/[id]/edit',params:{id:trip.id}})} />
      </View>
    </View>
  </View>
}
const styles=StyleSheet.create({
  grid:{flexDirection:'row',flexWrap:'wrap',marginHorizontal:-space.xs},
  search:{flexDirection:'row',alignItems:'flex-end',gap:space.sm,flexWrap:'wrap'},
  searchField:{flex:1,minWidth:190,maxWidth:640},
  card:{borderRadius:8,overflow:'hidden',backgroundColor:colors.paper,flex:1},
  cardBody:{padding:space.md,gap:space.xs},
  coverless:{height:144,backgroundColor:colors.tint,padding:space.md,justifyContent:'flex-end'},
  route:{fontStyle:'italic',fontSize:28,color:colors.dark},
})
