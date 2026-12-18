import { useLocalSearchParams, useRouter } from 'expo-router'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { CalendarDays, Plus, Route, Users } from 'lucide-react-native'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import { ActionLink, AppIcon, EmptyState, ResponsiveContainer } from '../../components/TripUI'
import { Text, brandFont, useBrandFonts } from '../../components/Typography'
import { CatalogMessage } from '../catalog/EditorialUI'
import { DestinationImage, type DestinationRef } from '../catalog/DestinationImage'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { tripService, type Summary } from '../../services/trips'
import { colors, space } from '../../theme'
import { Chip, dateLabel, Field, moneyLabel, statuses, tripDays, ui } from './TripControls'
import { VisitProgress } from './VisitProgress'
import { useScreenRefresh } from '../../hooks/useScreenRefresh'

const filters = [
  ['ALL','Tất cả'],['PLANNING','Đang lên kế hoạch'],['UPCOMING','Sắp tới'],['IN_PROGRESS','Đang diễn ra'],
  ['COMPLETED','Đã hoàn thành'],['ARCHIVED','Lưu trữ'],
]
const tripsHeroImage = require('../../assets/trips-hero-generated.jpg')
function tripDestination(trip: Summary): DestinationRef {
  const route = (trip.destinations ?? '').split(/\s*(?:→|;|\|)\s*/)[0]
  const parts = route.split(',').map(part => part.trim()).filter(Boolean)
  return { name: parts[0] ?? trip.destinations ?? trip.title, region: route || null, country: trip.countries?.split(',')[0] }
}
const tripSections: [Summary['displayStatus'], string][] = [
  ['IN_PROGRESS', 'Đang diễn ra'], ['UPCOMING', 'Sắp khởi hành'], ['DRAFT', 'Đang lên kế hoạch'],
  ['PLANNED', 'Chờ xác nhận'], ['COMPLETED', 'Đã hoàn thành'], ['CANCELLED', 'Đã hủy'], ['ARCHIVED', 'Đã lưu trữ'],
]
export function TripsPage() {
  const {filter:routeFilter}=useLocalSearchParams<{filter?:string}>()
  const [draft,setDraft]=useState('')
  const [q,setQ]=useState('')
  const [filter,setFilter]=useState(routeFilter==='COMPLETED'?'COMPLETED':'ALL')
  const [sort,setSort]=useState('updated')
  const [page,setPage]=useState(0)
  const [focus,setFocus]=useState(0)
  const {width}=useWindowDimensions()
  const compact=width<640
  const cols=width>=1680?5:width>=1280?4:width>=960?3:width>=640?2:1
  const pageSize=cols*3
  useScreenRefresh(useCallback(()=>{setFocus(v=>v+1)},[]),false)
  const load=useCallback((signal: AbortSignal)=>tripService.list({q,filter,sort,page,size:pageSize},signal),[q,filter,sort,page,pageSize,focus])
  const result=useCatalogResource(load)
  const statistics=useCatalogResource(useCallback((signal:AbortSignal)=>tripService.statistics(signal),[focus]))
  useEffect(()=>{if(routeFilter==='COMPLETED'){setFilter('COMPLETED');setPage(0)}},[routeFilter])
  useEffect(()=>{setPage(0)},[pageSize])
  const fontsReady=useBrandFonts()
  function find() {setQ(draft.trim());setPage(0)}
  return <View style={styles.root}>
    <View style={[styles.hero,compact&&styles.heroCompact]}>
      <Image source={tripsHeroImage} contentFit="cover" accessible={false} style={StyleSheet.absoluteFill} />
      <LinearGradient pointerEvents="none" colors={['#102B3548','#102B3520','#102B35B0']} locations={[0,0.48,1]}
        start={{x:0.3,y:0}} end={{x:0.7,y:1}} style={StyleSheet.absoluteFill} />
      <ResponsiveContainer style={[styles.heroInner,compact&&styles.heroInnerCompact]}>
        <View style={styles.heroCopy}>
          <View style={styles.heroEyebrow}><Route size={17} color={colors.accent} /><Text style={styles.eyebrow}>HÀNH TRÌNH CỦA BẠN</Text></View>
          <Text accessibilityRole="header" style={[styles.heroTitle,fontsReady&&{fontFamily:brandFont.display}]}>Chuyến đi của tôi</Text>
          <Text style={styles.heroDescription}>Mọi kế hoạch, điểm dừng và kỷ niệm du lịch của bạn ở cùng một nơi.</Text>
          {statistics.status==='ready'&&<Text style={styles.heroCount}>{statistics.data.trips} chuyến đi trong tài khoản</Text>}
          <Text style={styles.heroImageCaption}>Ảnh minh họa AI</Text>
        </View>
        <ActionLink href="/trips/create" label="Tạo chuyến đi" icon={Plus} />
      </ResponsiveContainer>
    </View>
    <ResponsiveContainer style={ui.page}>
    {statistics.status==='ready'&&<View style={[ui.panel,styles.stats]}>
      {([
        ['Chuyến đi',statistics.data.trips],['Đã hoàn thành',statistics.data.completed],
        ['Quốc gia đã ghé',statistics.data.countries],['Địa điểm đã ghé',statistics.data.visitedPlaces],
        ['Yêu thích',statistics.data.favorites],
      ] as const).map(([label,value])=><View key={label} style={styles.stat}>
        <Text style={ui.title}>{value ?? '—'}</Text><Text style={ui.small}>{label}</Text>
      </View>)}
    </View>}
    {statistics.status==='loading'&&<CatalogMessage loading message="Đang tải thống kê du lịch…" />}
    {statistics.status==='error'&&<CatalogMessage message={statistics.message} retry={statistics.retry} />}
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
      {tripSections.map(([status,title])=>{
        const items=result.data.items.filter(trip=>trip.displayStatus===status)
        if(!items.length)return null
        return <View key={status} style={styles.tripGroup}>
          <View style={styles.groupHeading}><Text accessibilityRole="header" style={styles.groupTitle}>{title}</Text><Text style={ui.small}>{items.length}</Text></View>
          <View style={styles.grid}>{items.map(trip=><View key={trip.id}
            style={{width:(100/cols)+'%' as `${number}%`,padding:space.xs}}><TripCard trip={trip} /></View>)}</View>
        </View>
      })}
      {result.data.totalPages>1&&<View style={ui.row}>
        <Chip label="Trang trước" disabled={page<1} press={()=>setPage(page-1)} />
        <Text style={ui.small}>Trang {page+1}/{result.data.totalPages}</Text>
        <Chip label="Trang sau" disabled={page+1>=result.data.totalPages} press={()=>setPage(page+1)} />
      </View>}
    </> : <EmptyState icon={CalendarDays} title={filter==='ALL'&&!q?'Bắt đầu chuyến đi đầu tiên':'Chưa có chuyến đi phù hợp'}
      detail={filter==='ALL'&&!q?'Chọn nơi muốn đến và lưu lại hành trình của riêng bạn.':'Thử chọn trạng thái khác hoặc đổi từ khóa.'}
      href={filter==='ALL'&&!q?'/trips/create':undefined} action="Tạo chuyến đi đầu tiên" tonal />)}
    </ResponsiveContainer>
  </View>
}

function TripCard({trip}: {trip: Summary}) {
  const router=useRouter()
  return <View style={styles.card}>
    <View style={styles.cardCover}>
      <DestinationImage destination={tripDestination(trip)} preferredUrl={trip.coverUrl}
        alt={`Ảnh bìa chuyến đi ${trip.destinations || trip.title}`} style={StyleSheet.absoluteFill} priority />
      <LinearGradient pointerEvents="none" colors={['#102B354A', '#102B3510', '#102B35D8']}
        locations={[0, 0.42, 1]} start={{x:0.5,y:0}} end={{x:0.5,y:1}} style={StyleSheet.absoluteFill} />
      <View style={styles.coverTop}>
        <Text style={styles.coverStatus}>{statuses[trip.displayStatus]}</Text>
        <Text style={styles.coverDuration}>{tripDays(trip.startDate,trip.endDate)} NGÀY</Text>
      </View>
      <View style={styles.coverBottom}>
        <Text style={styles.coverEyebrow}>ĐIỂM ĐẾN</Text>
        <Text numberOfLines={2} style={styles.route}>{trip.destinations||'Hành trình cá nhân'}</Text>
        {!!trip.countries&&<Text style={styles.coverEyebrow}>{trip.countries}</Text>}
      </View>
    </View>
    <View style={styles.cardBody}>
      <Text accessibilityRole="header" style={ui.title}>{trip.title}</Text>
      <View style={styles.cardMeta}><AppIcon icon={CalendarDays} size={16} color={colors.mid} />
        <Text style={ui.small}>{dateLabel(trip.startDate)} – {dateLabel(trip.endDate)}</Text></View>
      <View style={styles.cardMeta}><AppIcon icon={Users} size={16} color={colors.mid} />
        <Text style={ui.small}>{trip.partySize} người · {tripDays(trip.startDate,trip.endDate)} ngày{trip.activities != null ? ` · ${trip.activities} hoạt động` : ''}</Text></View>
      {trip.daysUntilDeparture != null && <Text style={ui.small}>Còn {trip.daysUntilDeparture} ngày đến lúc khởi hành</Text>}
      {trip.budgetAmount!=null&&<Text style={styles.cardBudget}>{moneyLabel(trip.budgetAmount,trip.currencyCode)}</Text>}
      <VisitProgress visited={trip.visited ?? 0} total={trip.visitable ?? 0} />
      <View style={ui.row}>
        <Chip active label="Xem chi tiết" press={()=>router.push({pathname:'/trips/[id]',params:{id:trip.id}})} />
        {!trip.archived&&trip.status!=='COMPLETED'&&trip.status!=='CANCELLED'&&
          <Chip label="Chỉnh sửa" press={()=>router.push({pathname:'/trips/[id]/edit',params:{id:trip.id}})} />}
      </View>
    </View>
  </View>
}
const styles=StyleSheet.create({
  root:{flex:1,backgroundColor:colors.background},
  stats:{flexDirection:'row',flexWrap:'wrap'},
  stat:{flexGrow:1,minWidth:120,gap:space.xs},
  grid:{flexDirection:'row',flexWrap:'wrap',marginHorizontal:-space.xs},
  tripGroup:{gap:space.xs},
  groupHeading:{flexDirection:'row',alignItems:'center',gap:space.sm,paddingHorizontal:space.xs},
  groupTitle:{fontSize:22,color:colors.dark,fontWeight:'800'},
  search:{flexDirection:'row',alignItems:'flex-end',gap:space.sm,flexWrap:'wrap'},
  searchField:{flex:1,minWidth:190,maxWidth:640},
  hero:{minHeight:420,backgroundColor:colors.dark,overflow:'hidden',justifyContent:'center'},
  heroCompact:{minHeight:430},
  heroInner:{flex:1,flexDirection:'row',alignItems:'flex-end',justifyContent:'space-between',gap:space.lg,paddingVertical:space.xxl},
  heroInnerCompact:{flexDirection:'column',alignItems:'flex-start',justifyContent:'center',paddingVertical:space.xl},
  heroCopy:{maxWidth:700,gap:space.sm},
  heroEyebrow:{flexDirection:'row',alignItems:'center',gap:space.xs},
  eyebrow:{fontSize:12,letterSpacing:1.5,color:'#D0E4EA',fontWeight:'700'},
  heroTitle:{fontSize:54,lineHeight:62,letterSpacing:-1.2,color:colors.paper,fontWeight:'800'},
  heroDescription:{fontSize:16,lineHeight:24,color:'#D5E3E8',maxWidth:600},
  heroCount:{fontSize:13,color:colors.accent,fontWeight:'700',paddingTop:space.xs},
  heroImageCaption:{fontSize:11,color:'#FFFFFFD6',paddingTop:2},
  card:{borderRadius:20,overflow:'hidden',backgroundColor:colors.paper,flex:1,borderWidth:1,borderColor:colors.line,
    shadowColor:colors.dark,shadowOffset:{width:0,height:8},shadowOpacity:0.09,shadowRadius:18,elevation:3},
  cardCover:{height:222,position:'relative',justifyContent:'space-between',backgroundColor:colors.dark},
  coverTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',padding:space.md},
  coverStatus:{color:'#FFFFFF',fontSize:11,fontWeight:'800',paddingHorizontal:11,paddingVertical:7,borderRadius:20,backgroundColor:'#0E3449D9'},
  coverDuration:{color:'#FFFFFF',fontSize:10,fontWeight:'800',letterSpacing:1,paddingHorizontal:10,paddingVertical:7,borderRadius:20,backgroundColor:'#102B3580'},
  coverBottom:{padding:space.md,gap:4},
  coverEyebrow:{color:'#FFFFFFD9',fontSize:10,letterSpacing:1.4,fontWeight:'800'},
  route:{fontSize:29,lineHeight:34,color:'#FFFFFF',fontWeight:'800',textShadowColor:'#102B3580',textShadowOffset:{width:0,height:2},textShadowRadius:7},
  cardBody:{padding:space.md,gap:space.sm},
  cardMeta:{flexDirection:'row',alignItems:'center',gap:8},
  cardBudget:{color:colors.dark,fontSize:15,fontWeight:'800',paddingTop:2},
})
