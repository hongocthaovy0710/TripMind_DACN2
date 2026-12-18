import axios from 'axios'
import { useRouter } from 'expo-router'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { ArrowLeft, ArrowRight, Bike, CarFront, Check, ChevronDown, Circle, Footprints, MapPin, Search, Scooter, Sparkles, X } from 'lucide-react-native'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { ActionLink, AppIcon, Control, ResponsiveContainer } from '../../components/TripUI'
import { Text, TextInput, brandFont, useBrandFonts } from '../../components/Typography'
import { loginLink } from '../../navigation/routes'
import { recommendationService } from '../../services/catalog'
import { mapService, type PlaceSuggestion, type RouteMode } from '../../services/maps'
import { coordinate } from '../../services/maps'
import { plannerService, type PlannerBatch, type PlannerCandidate, type PlannerProposal } from '../../services/planner'
import { tripError, type TravelStyle } from '../../services/trips'
import { colors, fontWeight, radius, space } from '../../theme'
import { useSession } from '../auth/useSession'
import { CatalogMessage } from '../catalog/EditorialUI'
import { DestinationImage } from '../catalog/DestinationImage'
import { GeoapifyAttribution } from '../catalog/PlaceDetails'
import { TravelSuggestions } from '../catalog/TravelSuggestions'
import { FavoriteButton } from '../catalog/Favorites'
import { VisitProgress } from '../trips/VisitProgress'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { MapCanvas } from '../maps/MapCanvas'
import { Chip, DateField, Field, Message, dateLabel, moneyLabel, paces, today, transports, tripDays, validDate } from '../trips/TripControls'

const stages = ['Chuyến đi', 'Sở thích', 'Điểm ghé', 'Xem trước']
const modes = { CAR: CarFront, MOTORBIKE: Scooter, WALK: Footprints, BIKE: Bike } as const
const transportModes = Object.keys(modes) as RouteMode[]
const travelStyles = Object.keys(paces) as TravelStyle[]
const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
const dailySelectionLimit: Record<TravelStyle, number> = { RELAXED: 3, BALANCED: 5, PACKED: 7 }
const dailyDefaultSelection: Record<TravelStyle, number> = { RELAXED: 2, BALANCED: 3, PACKED: 5 }
type Draft = { regionId?: number; title: string; start: string; end: string; party: string
  pace: TravelStyle; mode: RouteMode; interests: number[]; budgetAmount: string }
type Errors = { region?: string; start?: string; end?: string; party?: string; budget?: string; points?: string }
const plannerHero = require('../../assets/ha-giang-editorial.jpg')

function formatBudgetAmount(value: string) {
  return value ? new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(value)) : ''
}

export function PlannerPage() {
  const session = useSession()
  const fontsReady = useBrandFonts()
  return <View style={styles.pageRoot}>
    <View style={styles.intro}>
      <Image source={plannerHero} contentFit="cover" accessible={false} style={StyleSheet.absoluteFill} />
      <LinearGradient pointerEvents="none" colors={['#102B3560','#102B3533','#102B35E8']} locations={[0,0.4,1]}
        start={{x:0.2,y:0}} end={{x:0.8,y:1}} style={StyleSheet.absoluteFill} />
      <ResponsiveContainer style={styles.introInner}>
        <View style={styles.introIcon}><AppIcon icon={Sparkles} size={24} /></View>
        <Text style={styles.introEyebrow}>TRIPMIND · AI TRIP PLANNER</Text>
        <Text accessibilityRole="header" style={[styles.introTitle, fontsReady && { fontFamily: brandFont.display }]}>Một hành trình{ '\n' }được tạo riêng cho bạn.</Text>
        <Text style={styles.introCopy}>Chọn điểm đến, thời gian và sở thích. Xem lại gợi ý trước khi lưu lịch trình vào chuyến đi.</Text>
        <Text style={styles.introImageCaption}>Ảnh minh họa AI</Text>
      </ResponsiveContainer>
    </View>
    <ResponsiveContainer style={styles.content}>
    {session.status === 'loading' ? <CatalogMessage loading message="Đang kiểm tra phiên đăng nhập…" />
      : session.status === 'authenticated' ? <Wizard key={session.profile?.id} profileInterests={session.profile?.interestIds ?? []} />
      : <View style={styles.panel}>
        <Text style={styles.sectionTitle}>Đăng nhập để lập lịch trình</Text>
        <Text style={styles.copy}>Dùng tài khoản TripMind để xem và lưu đề xuất của bạn.</Text>
        <ActionLink href={loginLink('/ai-planner')} label="Đăng nhập" />
      </View>}
    </ResponsiveContainer>
  </View>
}

function Wizard({ profileInterests }: { profileInterests: string[] }) {
  const router = useRouter()
  const { width } = useWindowDimensions()
  const wide = width >= 960
  const [draft, setDraft] = useState<Draft>(() => {
    const initial = today()
    return { title: '', start: initial, end: initial, party: '1', pace: 'BALANCED', mode: 'CAR', interests: [],
      budgetAmount: '' }
  })
  const [step, setStep] = useState(0)
  const [regionSearch, setRegionSearch] = useState('')
  const [destination, setDestination] = useState<PlaceSuggestion>()
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([])
  const [searchBusy, setSearchBusy] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [activeSuggestion, setActiveSuggestion] = useState(0)
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState('')
  const [batch, setBatch] = useState<PlannerBatch>()
  const [selected, setSelected] = useState<number[]>([])
  const [candidateSearch, setCandidateSearch] = useState('')
  const [candidateCategory, setCandidateCategory] = useState('Tất cả')
  const [proposal, setProposal] = useState<PlannerProposal>()
  const [previewVisits, setPreviewVisits] = useState<{ proposalId: string; ids: number[] }>()
  const visitedIds = previewVisits && previewVisits.proposalId === proposal?.id ? previewVisits.ids : []
  function togglePreviewVisit(candidateId: number) {
    if (!proposal) return
    setPreviewVisits(current => {
      const ids = current?.proposalId === proposal.id ? current.ids : []
      return { proposalId: proposal.id, ids: ids.includes(candidateId) ? ids.filter(id => id !== candidateId) : [...ids, candidateId] }
    })
  }
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const interests = useCatalogResource(recommendationService.interests)
  const days = tripDays(draft.start, draft.end)
  const maximumSelected = Math.max(1, days) * dailySelectionLimit[draft.pace]
  const candidateCategories = ['Tất cả', ...Array.from(new Set((batch?.candidates ?? []).map(place => place.category).filter(Boolean))).sort()]
  const visibleCandidates = (batch?.candidates ?? []).filter(place =>
    (candidateCategory === 'Tất cả' || place.category === candidateCategory)
    && [place.name, place.category, place.address].filter(Boolean).join(' ').toLocaleLowerCase('vi').includes(candidateSearch.trim().toLocaleLowerCase('vi')))
  const budgetTotal = /^\d{1,15}$/.test(draft.budgetAmount) ? Number(draft.budgetAmount) : 0

  useEffect(() => {
    const term = regionSearch.trim()
    if (term.length < 2 || (destination && term.startsWith(destination.name))) { setSuggestions([]); setSearchBusy(false); return }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setSearchBusy(true); setSearchError('')
      void mapService.autocomplete(term, controller.signal).then(items => {
        if (!controller.signal.aborted) { setSuggestions(items); setActiveSuggestion(0); setSearchOpen(true) }
      }).catch(() => {
        if (!controller.signal.aborted) { setSuggestions([]); setSearchError('Không tìm được địa điểm lúc này. Kiểm tra kết nối rồi thử lại.') }
      }).finally(() => { if (!controller.signal.aborted) setSearchBusy(false) })
    }, 400)
    return () => { clearTimeout(timer); controller.abort() }
  }, [regionSearch, destination])

  function edit<K extends keyof Draft>(name: K, value: Draft[K]) {
    setDraft(previous => ({ ...previous, [name]: value }))
    setBatch(undefined)
    setSelected([])
    setProposal(undefined)
    setFailure('')
  }

  function editBudgetAmount(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 15)
    setDraft(previous => ({ ...previous, budgetAmount: digits }))
    setBatch(undefined)
    setSelected([])
    setProposal(undefined)
    setFailure('')
    setErrors(previous => ({ ...previous, budget: undefined }))
  }

  function validateTrip(): boolean {
    const next: Errors = {
      region: destination ? undefined : 'Tìm và chọn một điểm đến từ danh sách gợi ý.',
      start: validDate(draft.start) ? undefined : 'Chọn ngày bắt đầu hợp lệ.',
      end: days < 1 || days > 7 ? 'Ngày kết thúc phải cách ngày bắt đầu từ 0 đến 6 ngày (tổng cộng 1–7 ngày, tính cả hai ngày).' : undefined,
      party: !/^\d{1,3}$/.test(draft.party) || Number(draft.party) < 1 || Number(draft.party) > 100
        ? 'Nhập từ 1 đến 100 người.' : undefined,
    }
    setErrors(next)
    return !Object.values(next).some(Boolean)
  }

  async function run(action: () => Promise<void>) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setFailure('')
    try {
      await action()
    } catch (error) {
      setFailure(tripError(error))
      if (axios.isAxiosError<{ code?: string }>(error) && error.response?.data.code === 'AI_DRAFT_UNAVAILABLE') {
        setBatch(undefined)
        setProposal(undefined)
        setStep(1)
      }
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function goBack() {
    setFailure('')
    setErrors({})
    setStep(current => current - 1)
  }

  async function collect(force = false) {
    const valid = validateTrip()
    if (!destination || !valid) { setStep(0); return }
    const budgetAmount = draft.budgetAmount ? Number(draft.budgetAmount) : null
    if (draft.budgetAmount && (!/^\d{1,15}$/.test(draft.budgetAmount) || !Number.isSafeInteger(budgetAmount) || Number(budgetAmount) < 1)) {
      setErrors(previous => ({ ...previous, budget: 'Nhập ngân sách toàn chuyến từ 1 đến 999.999.999.999.999 VND, hoặc để trống.' }))
      setFailure('')
      return
    }
    setErrors(previous => ({ ...previous, budget: undefined }))
    if (!force && batch && Date.parse(batch.expiresAt) > Date.now()) { setStep(2); return }
    await run(async () => {
      const resolved = await mapService.resolveDestination(destination.externalId)
      setDraft(previous => ({ ...previous, regionId: resolved.regionId }))
      setDestination(resolved.place)
      const result = await plannerService.candidates({
        title: draft.title.trim() || 'Chuyến đi ' + destination.name,
        regionId: resolved.regionId, startDate: draft.start, endDate: draft.end, partySize: Number(draft.party),
        travelStyle: draft.pace, transportMode: draft.mode, interestIds: draft.interests,
        budgetAmount: budgetAmount == null ? null : String(budgetAmount),
      })
      setBatch(result)
      setSelected(result.candidates.slice(0, Math.min(result.candidates.length, days * dailyDefaultSelection[draft.pace]))
        .map(place => place.id))
      setCandidateSearch('')
      setCandidateCategory('Tất cả')
      setProposal(undefined)
      setStep(2)
    })
  }

  async function generate() {
    if (!batch) return
    if (selected.length < days) {
      setErrors({ points: 'Chọn ít nhất ' + days + ' điểm để mỗi ngày có một điểm ghé.' })
      return
    }
    if (proposal && Date.parse(proposal.expiresAt) > Date.now()) { setStep(3); return }
    await run(async () => {
      setProposal(await plannerService.generate(batch.id, selected))
      setStep(3)
    })
  }

  function toggle(place: PlannerCandidate) {
    if (selected.includes(place.id)) setSelected(selected.filter(id => id !== place.id))
    else if (selected.length >= maximumSelected) {
      setErrors(previous => ({ ...previous, points: `Tối đa ${maximumSelected} điểm cho ${days} ngày với nhịp độ đã chọn. Hãy bỏ bớt điểm hoặc đổi nhịp độ.` }))
      return
    } else setSelected([...selected, place.id])
    setErrors(previous => ({ ...previous, points: undefined }))
    setFailure('')
    setProposal(undefined)
  }

  function selectVisibleCandidates() {
    const visibleIds = visibleCandidates.map(place => place.id)
    const additions = visibleIds.filter(id => !selected.includes(id)).slice(0, Math.max(0, maximumSelected - selected.length))
    setSelected([...selected, ...additions])
    setErrors(previous => ({ ...previous, points: additions.length < visibleIds.filter(id => !selected.includes(id)).length
      ? `Đã chọn đến giới hạn ${maximumSelected} điểm phù hợp với nhịp độ.` : undefined }))
    setProposal(undefined)
  }

  async function chooseDestination(place: PlaceSuggestion) {
    setDestination(place)
    setRegionSearch([place.name, place.region, place.country].filter(Boolean).join(', '))
    edit('regionId', undefined); setErrors({}); setSearchOpen(false); setSuggestions([]); setSearchError('')
  }
  return <>
    <View accessibilityLabel={'Bước ' + (step + 1) + ' trên ' + stages.length + ', ' + stages[step]} style={styles.progress}>
      {stages.map((label, index) => <View style={[styles.progressItem, index === step && styles.progressCurrent]} key={label}>
        {index < step && <AppIcon icon={Check} size={14} />}
        <Text style={[styles.progressText, index === step && styles.progressCurrentText]}>{label}</Text>
      </View>)}
    </View>
    <View style={[styles.layout, wide && styles.layoutWide]}>
      <View style={[styles.panel, styles.main]}>
        {step === 0 && <>
          <Heading>Chuyến đi của bạn</Heading>
          <View style={styles.field}>
            <Text style={styles.label}>Tìm kiếm điểm đến</Text>
            <View style={styles.searchBox}>
              <AppIcon icon={Search} size={18} />
              <TextInput accessibilityLabel="Tìm kiếm điểm đến" placeholder="Nhập quốc gia, thành phố hoặc địa điểm bất kỳ..." maxLength={120}
                value={regionSearch} onFocus={() => setSearchOpen(true)} onKeyPress={event => {
                  if (event.nativeEvent.key === 'ArrowDown') { event.preventDefault?.(); setActiveSuggestion(index => Math.min(index + 1, suggestions.length - 1)); setSearchOpen(true) }
                  if (event.nativeEvent.key === 'ArrowUp') { event.preventDefault?.(); setActiveSuggestion(index => Math.max(0, index - 1)) }
                  if (event.nativeEvent.key === 'Enter' && searchOpen && suggestions[activeSuggestion]) void chooseDestination(suggestions[activeSuggestion])
                  if (event.nativeEvent.key === 'Escape') setSearchOpen(false)
                }} onChangeText={value => {
                  setRegionSearch(value); setDestination(undefined); edit('regionId', undefined); setSearchOpen(true)
                }} autoCorrect={false} style={styles.searchInput} />
              {searchBusy ? <ActivityIndicator size="small" /> : !!regionSearch && <Control accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm"
                onPress={() => { setRegionSearch(''); setDestination(undefined); edit('regionId', undefined); setSuggestions([]); setSearchError('') }}><AppIcon icon={X} size={18} /></Control>}
            </View>
            {!!errors.region && <Message error>{errors.region}</Message>}
            {searchOpen && regionSearch.trim().length >= 2 && <ScrollView keyboardShouldPersistTaps="handled" style={styles.suggestions}>
              {suggestions.map((place, index) => <Control key={place.externalId} accessibilityRole="button" accessibilityLabel={[place.name, place.region, place.country].filter(Boolean).join(', ')}
                accessibilityState={{ selected: index === activeSuggestion }} disabled={busy || searchBusy} onPress={() => void chooseDestination(place)}
                style={[styles.suggestion, index === activeSuggestion && styles.suggestionHover]} hoveredStyle={styles.suggestionHover}>
                <AppIcon icon={MapPin} size={17} /><View style={styles.stopText}><Text style={styles.label}>{place.name}</Text>
                  <Text style={styles.small}>{[place.region, place.country].filter(Boolean).join(', ') || place.address}</Text></View>
              </Control>)}
              {searchBusy && <Text style={styles.small}>Đang tìm địa điểm…</Text>}
              {!searchBusy && !suggestions.length && !searchError && <Text style={styles.small}>Không tìm thấy địa điểm phù hợp.</Text>}
              {!!searchError && <Message error>{searchError}</Message>}
            </ScrollView>}
            {destination && <Text style={styles.small}>Đã chọn: {[destination.name, destination.region, destination.country].filter(Boolean).join(', ')}</Text>}
          </View>
          <Field label="Tên chuyến đi (không bắt buộc)" value={draft.title} maxLength={180} onChangeText={value => edit('title', value)} />
          <View style={[styles.fields, width >= 600 && styles.fieldsWide]}>
            <View style={styles.field}><DateField label="Ngày bắt đầu" value={draft.start} change={value => edit('start', value)} error={errors.start} /></View>
            <View style={styles.field}><DateField label="Ngày kết thúc" value={draft.end} change={value => edit('end', value)} error={errors.end} /></View>
          </View>
          <Text style={styles.small}>Lịch trình AI hỗ trợ từ 1–7 ngày, tính cả ngày bắt đầu và ngày kết thúc.</Text>
          <Field label="Số người" value={draft.party} keyboardType="number-pad" maxLength={3}
            onChangeText={value => edit('party', value)} error={errors.party} />
        </>}
        {step === 1 && <>
          <Heading>Sở thích và cách di chuyển</Heading>
          <Text style={styles.label}>Nhịp độ du lịch</Text>
          <View style={styles.wrap}>{travelStyles.map(style => <Chip key={style} label={paces[style]} active={draft.pace === style}
            disabled={busy} press={() => edit('pace', style)} />)}</View>
          <Text style={styles.label}>Phương tiện</Text>
          <View style={styles.wrap}>{transportModes.map(mode => <Control key={mode} accessibilityRole="button"
            accessibilityState={{ selected: draft.mode === mode, disabled: busy }} disabled={busy} onPress={() => edit('mode', mode)}
            style={[styles.option, draft.mode === mode && styles.chosen]} hoveredStyle={draft.mode === mode ? styles.chosen : styles.hover}>
            <AppIcon icon={modes[mode]} size={17} /><Text style={styles.label}>{transports[mode]}</Text>
          </Control>)}</View>
          <Text style={styles.label}>Sở thích</Text>
          {!!profileInterests.length && interests.status === 'ready' && <View style={styles.wrap}>
            <Chip label="Dùng sở thích trong hồ sơ" disabled={busy} press={() => {
              const saved = new Set(profileInterests)
              edit('interests', interests.data.filter(item => saved.has(item.id)).slice(0,12).map(item => Number(item.id)))
            }} />
            {!!draft.interests.length && <Chip label="Xóa lựa chọn" disabled={busy} press={() => edit('interests', [])} />}
          </View>}
          {interests.status === 'ready' ? <View style={styles.wrap}>{interests.data.map(interest => {
            const id = Number(interest.id)
            const active = draft.interests.includes(id)
            return <Chip key={id} label={interest.name} active={active} disabled={busy}
              press={() => edit('interests', active ? draft.interests.filter(item => item !== id) : [...draft.interests, id])} />
          })}</View> : <CatalogMessage loading={interests.status === 'loading'}
            message={interests.status === 'loading' ? 'Đang tải sở thích…' : interests.message} retry={interests.status === 'error' ? interests.retry : undefined} />}
          <View style={styles.budgetSection}>
            <View style={styles.budgetInput}>
              <Text style={styles.label}>Ngân sách toàn chuyến (VND, không bắt buộc)</Text>
              <TextInput accessibilityLabel="Ngân sách toàn chuyến bằng đồng Việt Nam, không bắt buộc" value={formatBudgetAmount(draft.budgetAmount)}
                onChangeText={editBudgetAmount} keyboardType="number-pad" maxLength={20} editable={!busy}
                placeholder="Ví dụ: 20.000.000" style={styles.budgetTextInput} />
              {errors.budget && <Message error>{errors.budget}</Message>}
            </View>
            <Text style={styles.budgetTotal}>{budgetTotal > 0 ? 'Mục tiêu ngân sách toàn chuyến: ' + moneyLabel(String(budgetTotal), 'VND') : 'Bạn có thể để trống nếu chưa muốn đặt ngân sách.'}</Text>
            <Text style={styles.small}>Đây là mục tiêu bạn đặt cho cả chuyến đi, không phải báo giá. Chi phí thực tế thay đổi theo điểm đến.</Text>
          </View>
        </>}
        {step === 2 && batch && <>
          <Heading>Chọn điểm ghé</Heading>
          <Text accessibilityLiveRegion="polite" style={styles.copy}>
            Đã chọn {selected.length}/{maximumSelected} điểm phù hợp với {days} ngày. Có {batch.candidates.length} gợi ý trong khu vực; chọn vừa sức để lịch trình có thời gian di chuyển và nghỉ ngơi.
          </Text>
          {batch.notices.map(notice => <Message key={notice}>{notice}</Message>)}
          {!batch.candidates.length && <Message>Chưa có điểm ghé đủ dữ liệu. Bạn có thể tìm lại hoặc chọn khu vực khác.</Message>}
          <View style={styles.candidateSearchBox}>
            <AppIcon icon={Search} size={18} color={colors.secondary} />
            <TextInput accessibilityLabel="Tìm trong các điểm ghé" value={candidateSearch} onChangeText={setCandidateSearch}
              placeholder="Tìm tên địa điểm, danh mục…" style={styles.searchInput} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.candidateFilters}>
            {candidateCategories.map(category => <Chip key={category} label={category} active={candidateCategory === category}
              press={() => setCandidateCategory(category)} />)}
          </ScrollView>
          <View style={styles.candidateBulkActions}>
            <Text style={styles.small}>Đang hiển thị {visibleCandidates.length} / {batch.candidates.length}</Text>
            <Control accessibilityRole="button" disabled={busy || !visibleCandidates.length} onPress={selectVisibleCandidates} style={styles.bulkAction}>
              <Text style={styles.bulkActionText}>Chọn điểm đang lọc</Text>
            </Control>
            <Control accessibilityRole="button" disabled={busy} onPress={() => {
              const visibleIds = new Set(visibleCandidates.map(place => place.id))
              setSelected(selected.filter(id => !visibleIds.has(id)))
              setErrors(previous => ({ ...previous, points: undefined }))
            }} style={styles.bulkAction}>
              <Text style={styles.bulkActionText}>Bỏ chọn điểm đang lọc</Text>
            </Control>
          </View>
          {visibleCandidates.map(place => {
            const chosen = selected.includes(place.id)
            return <View key={place.id} style={[styles.candidateCard, chosen && styles.chosen]}>
              <Control accessibilityRole="button" accessibilityLabel={place.name}
                accessibilityState={{ selected: chosen, disabled: busy }} disabled={busy}
                onPress={() => toggle(place)} style={styles.candidateSelect} hoveredStyle={styles.hover}>
                <DestinationImage destination={{ name: place.name, region: destination?.name,
                  latitude: place.latitude, longitude: place.longitude }} alt={`Ảnh ${place.name}`}
                  style={styles.candidatePhoto} />
                <View style={styles.candidateCopy}>
                  <Text numberOfLines={2} style={styles.label}>{place.name}</Text>
                  <Text style={styles.small}>{place.category} · {place.source === 'geoapify' ? 'Geoapify' : 'TripMind'}</Text>
                  {!!place.address && <Text numberOfLines={2} style={styles.small}>{place.address}</Text>}
                </View>
                {chosen && <AppIcon icon={Check} size={20} color={colors.primary} />}
              </Control>
              <Control accessibilityRole="link" accessibilityLabel={`Xem ${place.name} trên bản đồ`}
                onPress={() => { void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${place.latitude},${place.longitude}`).catch(() => undefined) }}
                style={styles.candidateMapAction}>
                <AppIcon icon={MapPin} size={15} color={colors.primary} /><Text style={styles.candidateMapText}>Bản đồ</Text>
              </Control>
            </View>
          })}
          {batch.candidates.some(place => place.source === 'geoapify') && <GeoapifyAttribution />}
          {errors.points && <Message error>{errors.points}</Message>}
          <Control accessibilityRole="button" disabled={busy} onPress={() => { void collect(true) }} style={styles.refresh}>
            <Text style={styles.label}>Tìm lại điểm ghé</Text>
          </Control>
        </>}
        {step === 3 && proposal && <Preview key={proposal.id} proposal={proposal} visitedIds={visitedIds}
          toggleVisit={togglePreviewVisit} busy={busy} />}
        {!!failure && <View style={styles.error}><Message error>{failure}</Message>
          <Text style={styles.small}>Các thông tin bạn đã nhập vẫn được giữ.</Text></View>}
        <View style={styles.actions}>
          {step > 0 && <Control accessibilityRole="button" disabled={busy} onPress={goBack}
            style={styles.secondary} hoveredStyle={styles.hover}><AppIcon icon={ArrowLeft} size={17} /><Text style={styles.label}>Quay lại</Text></Control>}
          <Primary busy={busy} disabled={step === 2 && !batch?.candidates.length}
            label={['Tiếp tục', 'Tìm điểm ghé', 'Tạo lịch trình', 'Lưu chuyến đi'][step]}
            press={() => {
              if (step === 0 && validateTrip()) { setFailure(''); setStep(1) }
              if (step === 1) void collect()
              if (step === 2) void generate()
              if (step === 3 && proposal) void run(async () => {
                const result = await plannerService.save(proposal.id, visitedIds)
                router.replace({ pathname: '/trips/[id]', params: { id: result.trip.id, notice: 'created' } })
              })
            }} />
        </View>
      </View>
      <View style={[styles.panel, styles.summary]}>
        {step === 3 && proposal
          ? <PreviewSidebar proposal={proposal} draft={draft} destination={destination} />
          : <>
            <Text style={styles.sectionTitle}>Tóm tắt chuyến đi</Text>
            <SummaryLine label="Điểm đến">{destination ? [destination.name, destination.region, destination.country].filter(Boolean).join(', ') : 'Chưa chọn'}</SummaryLine>
            <SummaryLine label="Thời gian">{days > 0 ? days + ' ngày · ' + dateLabel(draft.start) : 'Chưa chọn'}</SummaryLine>
            <SummaryLine label="Nhịp độ và phương tiện">{paces[draft.pace]} · {transports[draft.mode]}</SummaryLine>
            <SummaryLine label="Ngân sách toàn chuyến">{budgetTotal > 0 ? moneyLabel(String(budgetTotal), 'VND') : 'Chưa đặt'}</SummaryLine>
          </>}
      </View>
    </View>
  </>
}

function Heading({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={styles.sectionTitle}>{children}</Text>
}

function Primary({ label, busy, disabled, press }: { label: string; busy: boolean; disabled?: boolean; press: () => void }) {
  return <Control accessibilityRole="button" accessibilityState={{ busy, disabled: busy || disabled }}
    disabled={busy || disabled} onPress={press} style={[styles.primary, (busy || disabled) && styles.disabled]} hoveredStyle={styles.primaryHover}>
    {busy && <ActivityIndicator size="small" color={colors.paper} />}
    <Text style={styles.primaryText}>{busy ? 'Đang xử lý…' : label}</Text>
    {!busy && <AppIcon icon={ArrowRight} size={18} color={colors.paper} />}
  </Control>
}

function SummaryLine({ label, children }: { label: string; children: ReactNode }) {
  return <View style={styles.summaryLine}><Text style={styles.small}>{label}</Text><Text style={styles.label}>{children}</Text></View>
}

function PreviewSidebar({ proposal, draft, destination }: { proposal: PlannerProposal; draft: Draft; destination?: PlaceSuggestion }) {
  const area = [destination?.name, destination?.region, destination?.country].filter(Boolean).join(', ')
  const stops = proposal.days.flatMap(day => day.stops)
  const timedLegs = stops.filter(stop => stop.travelMinutes != null)
  const travelMinutes = timedLegs.reduce((sum, stop) => sum + (stop.travelMinutes ?? 0), 0)
  const knownDistance = stops.reduce((sum, stop) => sum + (stop.distanceMeters ?? 0), 0)
  const hasDistance = stops.some(stop => stop.distanceMeters != null)
  return <>
    <Text accessibilityRole="header" style={styles.sectionTitle}>Tóm tắt chuyến đi</Text>
    <SummaryLine label="Điểm đến">{area || 'Chuyến đi của bạn'}</SummaryLine>
    <SummaryLine label="Thời gian và quy mô">{proposal.days.length} ngày · {draft.party} người · khởi hành {dateLabel(draft.start)}</SummaryLine>
    <SummaryLine label="Phong cách và di chuyển">{paces[draft.pace]} · {transports[draft.mode]}</SummaryLine>
    <View style={styles.previewBudget}>
      <Text style={styles.previewModuleTitle}>Ngân sách tham khảo</Text>
      <Text style={styles.previewBudgetTotal}>{proposal.budgetAmount != null
        ? moneyLabel(String(proposal.budgetAmount), 'VND') : 'Chưa đặt ngân sách'}</Text>
      <Text style={styles.small}>Đây là mục tiêu của bạn. Dịch vụ hiện chưa cung cấp báo giá thực cho các khoản dưới đây.</Text>
      {['Lưu trú', 'Ăn uống', 'Di chuyển', 'Vé tham quan', 'Dự phòng'].map(label =>
        <SummaryLine key={label} label={label}>Chưa có giá cập nhật</SummaryLine>)}
    </View>
    <View style={styles.previewBudget}>
      <Text style={styles.previewModuleTitle}>Di chuyển trong lịch trình</Text>
      <Text style={styles.label}>{timedLegs.length ? `${travelMinutes} phút tổng thời gian đã tính` : 'Chưa có tuyến đường được xác nhận'}</Text>
      <Text style={styles.small}>{hasDistance ? `${numberFormat.format(knownDistance / 1000)} km theo các chặng đã tính` : 'Khoảng cách chưa có dữ liệu.'}</Text>
      <Text style={styles.small}>Phương tiện: {transports[draft.mode]}. Đây là gợi ý, không phải dịch vụ đặt xe.</Text>
    </View>
    <TravelSuggestions area={area} />
  </>
}

function Preview({ proposal, visitedIds, toggleVisit, busy }: {
  proposal: PlannerProposal; visitedIds: number[]; toggleVisit: (id: number) => void; busy: boolean
}) {
  const stops = proposal.days.flatMap(day => day.stops)
  const hasTravel = stops.some(stop => stop.travelMinutes != null)
  const { width } = useWindowDimensions()
  const [openDays, setOpenDays] = useState<Set<number>>(() => new Set([0]))
  return <>
    <Heading>Xem trước lịch trình</Heading>
    <VisitProgress visited={visitedIds.length} total={stops.length}>
      <Text style={styles.small}>Bạn đã đánh dấu tất cả các điểm trong bản xem trước.</Text>
    </VisitProgress>
    <Text style={styles.small}>Dấu tích trong bản xem trước sẽ được đồng bộ khi bạn lưu chuyến đi.</Text>
    <Text style={styles.copy}>Thời gian tham quan là ước tính.{hasTravel ? ' Thời gian và khoảng cách giữa các điểm lấy từ Geoapify.' : ''}</Text>
    {proposal.budgetAmount != null && <SummaryLine label="Ngân sách mục tiêu">{moneyLabel(String(proposal.budgetAmount), 'VND')}</SummaryLine>}
    {proposal.notices.map(notice => <Message key={notice}>{notice}</Message>)}
    {proposal.days.map((day, index) => <View style={styles.day} key={day.date}>
      <Control accessibilityRole="button" accessibilityState={{ expanded: openDays.has(index) }}
        accessibilityLabel={`Ngày ${index + 1}, ${dateLabel(day.date)}, ${day.stops.length} địa điểm`}
        onPress={() => setOpenDays(current => { const next = new Set(current); next.has(index) ? next.delete(index) : next.add(index); return next })}
        style={styles.previewDayHeader}>
        <View><Text accessibilityRole="header" style={styles.dayTitle}>Ngày {index + 1} · {dateLabel(day.date)}</Text>
          <Text style={styles.small}>{day.stops.length} hoạt động</Text></View>
        <AppIcon icon={ChevronDown} size={19} />
      </Control>
      {openDays.has(index) && <View style={styles.timeline}>
        {[...day.stops].sort((a,b)=>a.startsAt.localeCompare(b.startsAt)).map(stop => <View key={stop.place.id} style={styles.previewStopBlock}>
          {stop.travelMinutes != null && stop.distanceMeters != null && <Text style={styles.small}>
            Di chuyển {stop.travelMinutes} phút · {stop.distanceMeters < 1000 ? Math.round(stop.distanceMeters) + ' m' : numberFormat.format(stop.distanceMeters / 1000) + ' km'}
          </Text>}
          <View style={[styles.previewStopCard,width>=720&&styles.previewStopCardWide]}>
            <DestinationImage destination={{ id: stop.place.id, name: stop.place.name, region: stop.place.address,
              country: stop.place.address?.split(',').map(part=>part.trim()).filter(Boolean).at(-1),
              latitude: stop.place.latitude, longitude: stop.place.longitude }}
              alt={`Ảnh ${stop.place.name}`} priority={index===0}
              style={[styles.previewStopPhoto,width>=720?styles.previewStopPhotoWide:styles.previewStopPhotoCompact]} />
            <View style={styles.previewStopContent}>
              <Text style={styles.previewTime}>{stop.startsAt.slice(0, 5)}–{stop.endsAt.slice(0, 5)}</Text>
              <Text style={styles.previewStopTitle}>{stop.place.name}</Text>
              {!!stop.place.address && <Text numberOfLines={2} style={styles.small}>{stop.place.address}</Text>}
              <View style={styles.previewActions}>
                <Control accessibilityRole="link" accessibilityLabel={`Mở ${stop.place.name} trên bản đồ`}
                  onPress={()=>{void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.place.address||stop.place.name)}`)}}
                  style={styles.previewAction}><AppIcon icon={MapPin} size={16}/><Text style={styles.small}>Bản đồ</Text></Control>
                {stop.place.placeId ? <FavoriteButton place={{placeId:stop.place.placeId}} name={stop.place.name} star labeled />
                  : stop.place.externalId && <FavoriteButton place={{externalId:stop.place.externalId}} name={stop.place.name} star labeled />}
                <Control accessibilityRole="button" accessibilityState={{selected:visitedIds.includes(stop.place.id)}}
                  accessibilityLabel={visitedIds.includes(stop.place.id)?'Bỏ đánh dấu đã ghé thăm':'Đánh dấu đã ghé thăm'}
                  disabled={busy} onPress={()=>toggleVisit(stop.place.id)}
                  style={[styles.previewAction,{minHeight:44}]}>
                  <AppIcon icon={visitedIds.includes(stop.place.id)?Check:Circle} size={18}
                    color={visitedIds.includes(stop.place.id)?'#23734C':colors.mid}/>
                  <Text style={styles.small}>{visitedIds.includes(stop.place.id)?'Đã ghé thăm':'Đánh dấu đã đi'}</Text>
                </Control>
              </View>
            </View>
          </View>
        </View>)}
      </View>}
    </View>)}
    <View style={styles.previewMapSection}>
      <Text style={styles.previewModuleTitle}>Bản đồ các điểm ghé</Text>
      <Text style={styles.small}>Marker được đánh số theo thứ tự gợi ý. Tuyến đường chỉ hiện khi dịch vụ bản đồ và dữ liệu lộ trình khả dụng.</Text>
      <PlannerPreviewMap proposal={proposal} />
    </View>
    {(hasTravel || stops.some(stop => stop.place.source === 'geoapify')) && <GeoapifyAttribution />}
  </>
}

function PlannerPreviewMap({ proposal }: { proposal: PlannerProposal }) {
  const [selected, setSelected] = useState<string>()
  const stops = proposal.days.flatMap((day, dayIndex) => day.stops.map((stop, stopIndex) => ({ stop, dayIndex, stopIndex })))
  const points = stops.flatMap(({ stop, dayIndex, stopIndex }) => {
    const position = coordinate(stop.place.latitude, stop.place.longitude)
    return position ? [{ id: String(stop.place.id), title: `Ngày ${dayIndex + 1} · ${stop.place.name}`,
      label: String(stopIndex + 1), position, kind: 'stop' as const }] : []
  })
  const first = stops[0]?.stop.place
  const position = first ? coordinate(first.latitude, first.longitude) : null
  return <MapCanvas points={points} selected={selected} select={setSelected} scope={proposal.id} height={320}
    fallback={first ? { destination: { id: first.id, name: first.name, region: first.address,
      latitude: first.latitude, longitude: first.longitude }, position: position ?? undefined } : undefined} />
}

const styles = StyleSheet.create({
  pageRoot: { flex: 1, backgroundColor: colors.background },
  content: { paddingVertical: space.xl, gap: space.lg },
  intro: { position: 'relative', minHeight: 360, justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.dark },
  introInner: { flex: 1, justifyContent: 'center', paddingVertical: space.xxl, gap: space.sm },
  introIcon: { alignSelf: 'flex-start', backgroundColor: colors.accent, padding: space.sm, borderRadius: radius.control },
  introEyebrow: { color: '#BCD7E1', fontSize: 12, fontWeight: fontWeight.bold, letterSpacing: 1.7 },
  introTitle: { color: colors.paper, fontSize: 50, lineHeight: 58, fontWeight: fontWeight.heavy, letterSpacing: -1 },
  introCopy: { color: '#D4E3E9', fontSize: 16, lineHeight: 25, maxWidth: 700 },
  introImageCaption: { color: '#FFFFFFD8', fontSize: 11, marginTop: 2 },
  copy: { color: colors.secondary, fontSize: 16, lineHeight: 24, maxWidth: 720 },
  progress: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  progressItem: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs,
    paddingHorizontal: space.sm, borderRadius: radius.control, backgroundColor: colors.paper },
  progressCurrent: { backgroundColor: colors.dark },
  progressText: { color: colors.dark, fontWeight: fontWeight.bold, fontSize: 13 },
  progressCurrentText: { color: colors.paper },
  layout: { gap: space.lg }, layoutWide: { flexDirection: 'row', alignItems: 'flex-start' },
  panel: { gap: space.md, padding: space.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, borderRadius: radius.card },
  main: { flex: 7, minWidth: 0 }, summary: { flex: 3, minWidth: 0, backgroundColor: colors.tint },
  sectionTitle: { color: colors.dark, fontSize: 23, lineHeight: 31, fontWeight: fontWeight.heavy },
  label: { color: colors.text, fontSize: 14, lineHeight: 21, fontWeight: fontWeight.bold },
  small: { color: colors.secondary, fontSize: 13, lineHeight: 19 },
  fields: { gap: space.sm }, fieldsWide: { flexDirection: 'row' }, field: { flex: 1, minWidth: 0 },
  searchBox: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm,
    borderWidth: 1, borderColor: colors.line, borderRadius: radius.control, backgroundColor: colors.paper },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, color: colors.text, fontSize: 15 },
  suggestions: { maxHeight: 280, padding: space.xs, borderWidth: 1,
    borderColor: colors.line, borderRadius: radius.control, backgroundColor: colors.paper },
  suggestion: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.control },
  suggestionHover: { backgroundColor: colors.tint },
  budgetSection: { gap: space.sm },
  budgetInput: { gap: space.xs, marginTop: space.xs },
  budgetTextInput: { minHeight: 46, borderWidth: 1, borderColor: colors.line, borderRadius: radius.control,
    paddingHorizontal: space.sm, color: colors.text, backgroundColor: colors.paper, fontSize: 15 },
  budgetTotal: { color: colors.dark, fontSize: 15, fontWeight: fontWeight.bold, paddingTop: space.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm, borderWidth: 1, borderColor: colors.line,
    borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  stop: { minHeight: 58, padding: space.sm, borderRadius: radius.control, borderWidth: 1, borderColor: colors.line,
    flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stopText: { flex: 1, minWidth: 0, gap: 2 }, chosen: { backgroundColor: colors.tint, borderColor: colors.primary },
  candidateSearchBox: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm,
    borderWidth: 1, borderColor: colors.line, borderRadius: radius.control, backgroundColor: colors.paper },
  candidateFilters: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: 2 },
  candidateBulkActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  bulkAction: { minHeight: 38, justifyContent: 'center', paddingHorizontal: space.sm, borderRadius: 20, borderWidth: 1, borderColor: colors.line },
  bulkActionText: { color: colors.dark, fontSize: 12, fontWeight: fontWeight.bold },
  candidateCard: { padding: space.xs, gap: space.xs, borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  candidateSelect: { minHeight: 122, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.xs, borderRadius: radius.control },
  candidatePhoto: { width: 132, height: 110, flexShrink: 0, borderRadius: radius.control },
  candidateCopy: { flex: 1, minWidth: 0, gap: 3, paddingVertical: space.xs },
  candidateMapAction: { minHeight: 34, alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: space.xs },
  candidateMapText: { color: colors.primary, fontSize: 12, fontWeight: fontWeight.bold },
  hover: { backgroundColor: colors.tint }, refresh: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  error: { gap: space.xs, borderRadius: radius.control, backgroundColor: colors.dangerBg, padding: space.sm },
  actions: { gap: space.sm, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' },
  primary: { minHeight: 46, backgroundColor: colors.dark, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: space.md, gap: space.sm, borderRadius: radius.control },
  primaryHover: { backgroundColor: colors.primary }, disabled: { opacity: 0.55 },
  primaryText: { color: colors.paper, fontWeight: fontWeight.bold, fontSize: 14 },
  secondary: { minHeight: 46, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, gap: space.xs, borderRadius: radius.control },
  summaryLine: { borderTopWidth: 1, borderColor: colors.line, paddingTop: space.sm, gap: 3 },
  day: { padding: space.sm, borderRadius: radius.control, backgroundColor: colors.cream, gap: space.sm },
  dayTitle: { color: colors.dark, fontSize: 16, fontWeight: fontWeight.heavy },
  timeline: { gap: space.sm, paddingStart: 15, borderStartWidth: 2, borderStartColor: colors.accent },
  previewDayHeader: { minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space.sm,
    borderWidth: 1, borderColor: colors.line, borderRadius: radius.control, backgroundColor: colors.tint },
  previewStopBlock: { gap: space.xs },
  previewStopCard: { overflow: 'hidden', gap: space.sm, borderWidth: 1, borderColor: colors.line, borderRadius: radius.control, backgroundColor: colors.paper },
  previewStopCardWide: { flexDirection: 'row', alignItems: 'stretch' },
  previewStopPhoto: { overflow: 'hidden', backgroundColor: colors.tint },
  previewStopPhotoWide: { width: '32%', minHeight: 175 },
  previewStopPhotoCompact: { width: '100%', height: 168 },
  previewStopContent: { flex: 1, minWidth: 0, padding: space.sm, gap: space.xs },
  previewTime: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  previewStopTitle: { color: colors.dark, fontSize: 17, lineHeight: 23, fontWeight: '800' },
  previewActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs, paddingTop: space.xs },
  previewAction: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8,
    borderWidth: 1, borderColor: colors.line, borderRadius: 10 },
  previewBudget: { gap: space.xs, paddingTop: space.sm, borderTopWidth: 1, borderColor: colors.line },
  previewMapSection: { gap: space.xs, paddingTop: space.md },
  previewModuleTitle: { color: colors.dark, fontWeight: fontWeight.heavy, fontSize: 16 },
  previewBudgetTotal: { color: colors.primary, fontWeight: fontWeight.heavy, fontSize: 19 },
})
