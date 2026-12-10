import axios from 'axios'
import { useRouter } from 'expo-router'
import { ArrowLeft, ArrowRight, Bike, CarFront, Check, Footprints, MapPin, Scooter, Sparkles } from 'lucide-react-native'
import { useRef, useState, type ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from 'react-native'
import { ActionLink, AppIcon, Control, ResponsiveContainer } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import { loginLink } from '../../navigation/routes'
import { destinationService, recommendationService } from '../../services/catalog'
import type { RouteMode } from '../../services/maps'
import { plannerService, type PlannerBatch, type PlannerCandidate, type PlannerProposal } from '../../services/planner'
import { tripError, type TravelStyle } from '../../services/trips'
import { colors, fontWeight, radius, space } from '../../theme'
import { useSession } from '../auth/useSession'
import { CatalogMessage, EditorialHeading } from '../catalog/EditorialUI'
import { GeoapifyAttribution } from '../catalog/PlaceDetails'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { Chip, DateField, Field, Message, dateLabel, moneyLabel, paces, today, transports, tripDays, validDate } from '../trips/TripControls'

const stages = ['Chuyến đi', 'Sở thích', 'Điểm ghé', 'Xem trước']
const modes = { CAR: CarFront, MOTORBIKE: Scooter, WALK: Footprints, BIKE: Bike } as const
const transportModes = Object.keys(modes) as RouteMode[]
const travelStyles = Object.keys(paces) as TravelStyle[]
const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
type Draft = { regionId?: number; title: string; start: string; end: string; party: string
  pace: TravelStyle; mode: RouteMode; interests: number[]; budget: string }
type Errors = { region?: string; start?: string; end?: string; party?: string; budget?: string; points?: string }

export function PlannerPage() {
  const session = useSession()
  return <ResponsiveContainer style={styles.page}>
    <View style={styles.intro}>
      <View style={styles.introIcon}><AppIcon icon={Sparkles} size={24} /></View>
      <EditorialHeading title="Lập lịch trình AI" />
      <Text style={styles.copy}>Chọn nơi bạn muốn đi và những điểm bạn muốn ghé. Xem trước lịch trình rồi lưu vào chuyến đi của mình.</Text>
    </View>
    {session.status === 'loading' ? <CatalogMessage loading message="Đang kiểm tra phiên đăng nhập…" />
      : session.status === 'authenticated' ? <Wizard key={session.profile?.id} />
      : <View style={styles.panel}>
        <Text style={styles.sectionTitle}>Đăng nhập để lập lịch trình</Text>
        <Text style={styles.copy}>Dùng tài khoản TripMind để xem và lưu đề xuất của bạn.</Text>
        <ActionLink href={loginLink('/ai-planner')} label="Đăng nhập" />
      </View>}
  </ResponsiveContainer>
}

function Wizard() {
  const router = useRouter()
  const { width } = useWindowDimensions()
  const wide = width >= 960
  const [draft, setDraft] = useState<Draft>(() => {
    const initial = today()
    return { title: '', start: initial, end: initial, party: '1', pace: 'BALANCED', mode: 'CAR', interests: [], budget: '' }
  })
  const [step, setStep] = useState(0)
  const [regionSearch, setRegionSearch] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState('')
  const [batch, setBatch] = useState<PlannerBatch>()
  const [selected, setSelected] = useState<number[]>([])
  const [proposal, setProposal] = useState<PlannerProposal>()
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const filters = useCatalogResource(destinationService.filters)
  const interests = useCatalogResource(recommendationService.interests)
  const regions = filters.status === 'ready' ? filters.data.regions : []
  const picked = regions.find(item => item.id === draft.regionId)
  const days = tripDays(draft.start, draft.end)

  function edit<K extends keyof Draft>(name: K, value: Draft[K]) {
    setDraft(previous => ({ ...previous, [name]: value }))
    setBatch(undefined)
    setSelected([])
    setProposal(undefined)
    setFailure('')
  }

  function validateTrip(): boolean {
    const next: Errors = {
      region: picked ? undefined : 'Chọn khu vực bạn muốn khám phá.',
      start: validDate(draft.start) ? undefined : 'Chọn ngày bắt đầu hợp lệ.',
      end: days < 1 || days > 5 ? 'Chọn khoảng từ 1 đến 5 ngày.' : undefined,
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
    if (!picked || !validateTrip()) { setStep(0); return }
    const budget = draft.budget.trim()
    if (budget && !/^\d{1,15}$/.test(budget)) {
      setErrors({ budget: 'Nhập ngân sách VND bằng số nguyên, tối đa 15 chữ số.' })
      return
    }
    if (!force && batch && Date.parse(batch.expiresAt) > Date.now()) { setStep(2); return }
    await run(async () => {
      const result = await plannerService.candidates({
        title: draft.title.trim() || 'Chuyến đi ' + picked.name,
        regionId: picked.id, startDate: draft.start, endDate: draft.end, partySize: Number(draft.party),
        travelStyle: draft.pace, transportMode: draft.mode, interestIds: draft.interests, budgetAmount: budget || null,
      })
      setBatch(result)
      setSelected(result.candidates.slice(0, Math.min(8, Math.max(days, days * 2))).map(place => place.id))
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
    setSelected(current => current.includes(place.id) ? current.filter(id => id !== place.id) : [...current, place.id])
    setErrors({})
    setFailure('')
    setProposal(undefined)
  }

  const query = regionSearch.trim().toLocaleLowerCase('vi')
  const displayedRegions = regions.filter(region => region.name.toLocaleLowerCase('vi').includes(query))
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
          <Field label="Tìm khu vực" value={regionSearch} onChangeText={setRegionSearch} maxLength={100} error={errors.region} />
          {filters.status !== 'ready' ? <CatalogMessage loading={filters.status === 'loading'}
            message={filters.status === 'loading' ? 'Đang tải khu vực…' : filters.message} retry={filters.status === 'error' ? filters.retry : undefined} />
            : <View style={styles.wrap}>{displayedRegions.map(region => <Chip key={region.id} label={region.name}
              active={region.id === draft.regionId} disabled={busy} press={() => { edit('regionId', region.id); setErrors({}) }} />)}</View>}
          {filters.status === 'ready' && !displayedRegions.length && <Message>Chưa tìm thấy khu vực phù hợp.</Message>}
          <Field label="Tên chuyến đi (không bắt buộc)" value={draft.title} maxLength={180} onChangeText={value => edit('title', value)} />
          <View style={[styles.fields, width >= 600 && styles.fieldsWide]}>
            <View style={styles.field}><DateField label="Ngày bắt đầu" value={draft.start} change={value => edit('start', value)} error={errors.start} /></View>
            <View style={styles.field}><DateField label="Ngày kết thúc" value={draft.end} change={value => edit('end', value)} error={errors.end} /></View>
          </View>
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
          <Text style={styles.label}>Sở thích (tối đa 12)</Text>
          {interests.status === 'ready' ? <View style={styles.wrap}>{interests.data.map(interest => {
            const id = Number(interest.id)
            const active = draft.interests.includes(id)
            return <Chip key={id} label={interest.name} active={active} disabled={busy || (!active && draft.interests.length >= 12)}
              press={() => edit('interests', active ? draft.interests.filter(item => item !== id) : [...draft.interests, id])} />
          })}</View> : <CatalogMessage loading={interests.status === 'loading'}
            message={interests.status === 'loading' ? 'Đang tải sở thích…' : interests.message} retry={interests.status === 'error' ? interests.retry : undefined} />}
          <Field label="Ngân sách cả nhóm (VND, không bắt buộc)" value={draft.budget} keyboardType="number-pad" maxLength={15}
            editable={!busy} onChangeText={value => edit('budget', value)} error={errors.budget} />
        </>}
        {step === 2 && batch && <>
          <Heading>Chọn điểm ghé</Heading>
          <Text accessibilityLiveRegion="polite" style={styles.copy}>Đã chọn {selected.length}/{batch.candidates.length} điểm. Nhấn để chọn hoặc bỏ chọn.</Text>
          {batch.notices.map(notice => <Message key={notice}>{notice}</Message>)}
          {!batch.candidates.length && <Message>Chưa có điểm ghé đủ dữ liệu. Bạn có thể tìm lại hoặc chọn khu vực khác.</Message>}
          {batch.candidates.map(place => <Control key={place.id} accessibilityRole="button" accessibilityLabel={place.name}
            accessibilityState={{ selected: selected.includes(place.id), disabled: busy }} disabled={busy}
            onPress={() => toggle(place)} style={[styles.stop, selected.includes(place.id) && styles.chosen]}
            hoveredStyle={selected.includes(place.id) ? styles.chosen : styles.hover}>
            <AppIcon icon={MapPin} size={21} />
            <View style={styles.stopText}>
              <Text style={styles.label}>{place.name}</Text>
              <Text style={styles.small}>{place.category} · {place.source === 'geoapify' ? 'Geoapify' : 'TripMind'}</Text>
              {!!place.address && <Text style={styles.small}>{place.address}</Text>}
            </View>
            {selected.includes(place.id) && <AppIcon icon={Check} size={20} />}
          </Control>)}
          {batch.candidates.some(place => place.source === 'geoapify') && <GeoapifyAttribution />}
          {errors.points && <Message error>{errors.points}</Message>}
          <Control accessibilityRole="button" disabled={busy} onPress={() => { void collect(true) }} style={styles.refresh}>
            <Text style={styles.label}>Tìm lại điểm ghé</Text>
          </Control>
        </>}
        {step === 3 && proposal && <Preview proposal={proposal} />}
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
                const result = await plannerService.save(proposal.id)
                router.replace({ pathname: '/trips/[id]', params: { id: result.trip.id, notice: 'created' } })
              })
            }} />
        </View>
      </View>
      {wide && <View style={[styles.panel, styles.summary]}>
        <Text style={styles.sectionTitle}>Tóm tắt chuyến đi</Text>
        <SummaryLine label="Điểm đến">{picked?.name ?? 'Chưa chọn'}</SummaryLine>
        <SummaryLine label="Thời gian">{days > 0 ? days + ' ngày · ' + dateLabel(draft.start) : 'Chưa chọn'}</SummaryLine>
        <SummaryLine label="Nhịp độ và phương tiện">{paces[draft.pace]} · {transports[draft.mode]}</SummaryLine>
        <SummaryLine label="Ngân sách mục tiêu">{moneyLabel(draft.budget || null, 'VND')}</SummaryLine>
      </View>}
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

function Preview({ proposal }: { proposal: PlannerProposal }) {
  const stops = proposal.days.flatMap(day => day.stops)
  const hasTravel = stops.some(stop => stop.travelMinutes != null)
  return <>
    <Heading>Xem trước lịch trình</Heading>
    <Text style={styles.copy}>Thời gian tham quan là ước tính.{hasTravel ? ' Thời gian và khoảng cách giữa các điểm lấy từ Geoapify.' : ''}</Text>
    {proposal.budgetAmount != null && <SummaryLine label="Ngân sách mục tiêu">{moneyLabel(String(proposal.budgetAmount), 'VND')}</SummaryLine>}
    {proposal.notices.map(notice => <Message key={notice}>{notice}</Message>)}
    {proposal.days.map((day, index) => <View style={styles.day} key={day.date}>
      <Text accessibilityRole="header" style={styles.dayTitle}>Ngày {index + 1} · {dateLabel(day.date)}</Text>
      {day.stops.map(stop => <View key={stop.place.id} style={styles.timeline}>
        {stop.travelMinutes != null && stop.distanceMeters != null && <Text style={styles.small}>
          Di chuyển {stop.travelMinutes} phút · {stop.distanceMeters < 1000 ? Math.round(stop.distanceMeters) + ' m' : numberFormat.format(stop.distanceMeters / 1000) + ' km'}
        </Text>}
        <View style={styles.previewStop}>
          <Text style={styles.small}>{stop.startsAt.slice(0, 5)}–{stop.endsAt.slice(0, 5)}</Text>
          <View style={styles.stopText}><Text style={styles.label}>{stop.place.name}</Text>
            {!!stop.place.address && <Text style={styles.small}>{stop.place.address}</Text>}</View>
        </View>
      </View>)}
    </View>)}
    {(hasTravel || stops.some(stop => stop.place.source === 'geoapify')) && <GeoapifyAttribution />}
  </>
}

const styles = StyleSheet.create({
  page: { paddingVertical: space.xl, gap: space.lg },
  intro: { padding: space.lg, gap: space.sm, borderRadius: radius.card, backgroundColor: colors.tint },
  introIcon: { alignSelf: 'flex-start', backgroundColor: colors.paper, padding: space.sm, borderRadius: radius.control },
  copy: { color: colors.secondary, fontSize: 16, lineHeight: 24, maxWidth: 720 },
  progress: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  progressItem: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs,
    paddingHorizontal: space.sm, borderRadius: radius.control, backgroundColor: colors.paper },
  progressCurrent: { backgroundColor: colors.dark },
  progressText: { color: colors.dark, fontWeight: fontWeight.bold, fontSize: 13 },
  progressCurrentText: { color: colors.paper },
  layout: { gap: space.lg }, layoutWide: { flexDirection: 'row', alignItems: 'flex-start' },
  panel: { gap: space.md, padding: space.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, borderRadius: radius.card },
  main: { flex: 3, minWidth: 0 }, summary: { flex: 1, minWidth: 0, backgroundColor: colors.tint },
  sectionTitle: { color: colors.dark, fontSize: 23, lineHeight: 31, fontWeight: fontWeight.heavy },
  label: { color: colors.text, fontSize: 14, lineHeight: 21, fontWeight: fontWeight.bold },
  small: { color: colors.secondary, fontSize: 13, lineHeight: 19 },
  fields: { gap: space.sm }, fieldsWide: { flexDirection: 'row' }, field: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm, borderWidth: 1, borderColor: colors.line,
    borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  stop: { minHeight: 58, padding: space.sm, borderRadius: radius.control, borderWidth: 1, borderColor: colors.line,
    flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stopText: { flex: 1, minWidth: 0, gap: 2 }, chosen: { backgroundColor: colors.tint, borderColor: colors.primary },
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
  timeline: { gap: 3 }, previewStop: { flexDirection: 'row', gap: space.sm, padding: space.sm, borderRadius: radius.control,
    backgroundColor: colors.paper, alignItems: 'flex-start' },
})
