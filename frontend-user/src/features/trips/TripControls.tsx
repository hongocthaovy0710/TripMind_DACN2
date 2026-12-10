import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { useEffect, useState, type ReactNode } from 'react'
import { Modal, ScrollView, StyleSheet, View, type TextInputProps } from 'react-native'
import { AppIcon, Control } from '../../components/TripUI'
import { Text, TextInput } from '../../components/Typography'
import { colors, editorial, fontWeight, space } from '../../theme'
import type { PartyType, TravelStyle, Transport, TripStatus } from '../../services/trips'

export const parties: Record<PartyType,string> = { SOLO: 'Một mình', COUPLE: 'Cặp đôi', FRIENDS: 'Bạn bè', FAMILY: 'Gia đình', OTHER: 'Nhóm khác' }
export const paces: Record<TravelStyle,string> = { RELAXED:'Thư thả', BALANCED:'Cân bằng', PACKED:'Nhiều hoạt động' }
export const transports: Record<Transport,string> = { WALK:'Đi bộ', BIKE:'Xe đạp', CAR:'Ô tô', MOTORBIKE:'Xe máy', PUBLIC_TRANSIT:'Phương tiện công cộng', OTHER:'Khác' }
export const statuses: Record<TripStatus | 'UPCOMING' | 'ARCHIVED',string> = {
  DRAFT:'Đang lên kế hoạch', PLANNED:'Đã lên kế hoạch', UPCOMING:'Sắp khởi hành', IN_PROGRESS:'Đang diễn ra',
  COMPLETED:'Đã hoàn thành', CANCELLED:'Đã hủy', ARCHIVED:'Đã lưu trữ',
}

export const validDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01') return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value
}
export const addDays = (value: string, amount: number) => new Date(Date.parse(value + 'T00:00:00Z') + amount * 86400000).toISOString().slice(0,10)
export const tripDays = (a: string, b: string) => validDate(a) && validDate(b) ? 1 + (Date.parse(b) - Date.parse(a))/86400000 : 0
export const dateLabel = (value: string) => validDate(value) ? value.split('-').reverse().join('/') : 'Chưa chọn'
export const today = () => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit' }).formatToParts(new Date())
  const field = (name: string) => parts.find(part => part.type===name)?.value ?? ''
  return [field('year'),field('month'),field('day')].join('-')
}
export const moneyLabel = (value: string | null | undefined, currency: string) => {
  if (value == null) return 'Chưa đặt ngân sách'
  const [whole,fraction] = value.split('.')
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g,'.') + (fraction ? ',' + fraction : '') + ' ' + currency
}
export const moneyPattern = /^\d{1,15}([.,]\d{1,4})?$/
export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return <View style={ui.field}>
    <Text style={ui.label}>{label}</Text>
    <TextInput {...props} accessibilityLabel={label} style={[ui.input, props.multiline && ui.multiline, error && ui.invalid]} placeholderTextColor={colors.secondary} />
    {!!error && <Message error>{error}</Message>}
  </View>
}

export function Chip({ label, accessibleName, active, press, disabled, danger }: {
  label: string; accessibleName?: string; active?: boolean; press: () => void; disabled?: boolean; danger?: boolean
}) {
  return <Control accessibilityRole="button" accessibilityLabel={accessibleName} accessibilityState={{ selected: active, disabled }} disabled={disabled} onPress={press}
    style={[ui.chip, active && ui.activeChip, disabled && ui.disabled]} hoveredStyle={active ? ui.activeHover : ui.chipHover}>
    <Text style={[ui.chipLabel, active && ui.activeLabel, danger && ui.danger]}>{label}</Text>
  </Control>
}

export function Message({ children, error }: { children: ReactNode; error?: boolean }) {
  return <Text accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion="polite" style={[ui.copy, error && ui.danger]}>{children}</Text>
}

export function Dialog({title,close,children}: {title:string;close:()=>void;children:ReactNode}) {
  return <Modal transparent visible onRequestClose={close}>
    <View style={ui.scrim}><View accessibilityViewIsModal style={ui.dialog}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.stack}>
        <Text accessibilityRole="header" style={ui.title}>{title}</Text>
        {children}
      </ScrollView>
    </View></View>
  </Modal>
}

export function DateField({ label, value, change, error }: { label: string; value: string; change: (v: string) => void; error?: string }) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState((validDate(value) ? value : today()).slice(0,7))
  const first = new Date(month + '-01T00:00:00Z')
  const dayCount = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth()+1, 0)).getUTCDate()
  const leading = (first.getUTCDay()+6)%7
  function shift(offset: number) {
    const next = new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+offset,1)).toISOString().slice(0,7)
    if (next >= '1900-01' && next <= '9999-12') setMonth(next)
  }
  useEffect(() => { if (validDate(value)) setMonth(value.slice(0,7)) }, [value])
  return <View style={ui.field}>
    <Text style={ui.label}>{label}</Text>
    <View style={ui.row}>
      <TextInput value={value} onChangeText={change} accessibilityLabel={label} maxLength={10} placeholder="YYYY-MM-DD"
        autoCorrect={false} style={[ui.input, ui.dateInput, error && ui.invalid]} />
      <Chip label={'Lịch ' + label.toLowerCase()} press={() => setOpen(true)} />
    </View>
    {!!error && <Message error>{error}</Message>}
    <Modal visible={open} transparent onRequestClose={() => setOpen(false)}>
      <View style={ui.scrim}>
        <View accessibilityViewIsModal style={ui.calendar}>
          <View style={ui.calendarHeader}>
            <Control accessibilityRole="button" accessibilityLabel="Tháng trước" style={ui.iconButton} onPress={() => shift(-1)}><AppIcon icon={ChevronLeft} /></Control>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={ui.label}>{month.slice(5)}/{month.slice(0,4)}</Text>
            <Control accessibilityRole="button" accessibilityLabel="Tháng sau" style={ui.iconButton} onPress={() => shift(1)}><AppIcon icon={ChevronRight} /></Control>
          </View>
          <View style={ui.calendarGrid}>
            {['T2','T3','T4','T5','T6','T7','CN'].map((name) => <View key={name} style={ui.calendarCell}><Text style={ui.small}>{name}</Text></View>)}
            {Array.from({ length: leading }, (_, i) => <View key={'gap'+i} style={ui.calendarCell} />)}
            {Array.from({length:dayCount},(_,i) => {
              const day = month + '-' + String(i+1).padStart(2,'0')
              return <View key={day} style={ui.calendarCell}>
                <Control accessibilityRole="button" accessibilityLabel={dateLabel(day)} accessibilityState={{ selected: day===value }}
                  onPress={() => { change(day); setOpen(false) }} style={[ui.calendarDay, day===value && ui.activeChip]}>
                  <Text style={[ui.small, day===value && ui.activeLabel]}>{i+1}</Text>
                </Control>
              </View>
            })}
          </View>
          <Chip label="Đóng lịch" press={() => setOpen(false)} />
        </View>
      </View>
    </Modal>
  </View>
}

export const ui = StyleSheet.create({
  page: { paddingVertical: space.xl, gap: space.lg },
  row: { flexDirection:'row', flexWrap:'wrap', alignItems:'center', gap:space.sm },
  spread: { flexDirection:'row', flexWrap:'wrap', justifyContent:'space-between', alignItems:'center', gap:space.sm },
  stack: { gap:space.md },
  field: { gap:space.xs, minWidth:0 },
  label: { color:editorial.forest, fontSize:15, fontWeight:fontWeight.bold },
  small: { color:editorial.ink, fontSize:13, lineHeight:19 },
  copy: { color:editorial.ink, fontSize:16, lineHeight:25 },
  title: { color:editorial.forest, fontWeight:fontWeight.heavy, fontSize:24, lineHeight:32, flexShrink:1 },
  input: { backgroundColor:colors.paper, minHeight:48, borderWidth:1, borderColor:colors.line, borderRadius:10,
    paddingHorizontal:space.sm, paddingVertical:space.sm, fontSize:16, color:editorial.forest, minWidth:0 },
  dateInput: { flex:1, minWidth:112 },
  multiline: { minHeight:96, textAlignVertical:'top' },
  invalid: { borderColor:colors.danger },
  chip: { minHeight:46, borderColor:colors.line, borderWidth:1, borderRadius:40, paddingHorizontal:space.md,
    paddingVertical:space.xs, justifyContent:'center', alignItems:'center', maxWidth:'100%' },
  chipLabel: { color:editorial.forest, fontSize:13, fontWeight:fontWeight.bold, textAlign:'center' },
  activeChip: { backgroundColor:editorial.forest, borderColor:editorial.forest },
  activeLabel: { color:editorial.ivory },
  activeHover: { backgroundColor:colors.hover },
  chipHover: { backgroundColor:colors.tint },
  disabled: { opacity:0.55 },
  danger: { color:colors.danger },
  divider: { borderTopWidth:1, borderTopColor:colors.line, paddingTop:space.md },
  panel: { backgroundColor:colors.tint, borderRadius:8, padding:space.md, gap:space.sm, minWidth:0 },
  scrim: { flex:1, backgroundColor:'#102B22BB', alignItems:'center', justifyContent:'center', padding:space.sm },
  dialog:{width:'100%',maxWidth:520,maxHeight:'85%',backgroundColor:editorial.ivory,borderRadius:12,padding:space.md},
  calendar: { width:'100%', maxWidth:392, padding:space.sm, borderRadius:12, backgroundColor:editorial.ivory, gap:space.sm },
  calendarHeader: { flexDirection:'row', justifyContent:'space-between', alignItems:'center' },
  calendarGrid: { flexDirection:'row', flexWrap:'wrap' },
  calendarCell: { width:'14.285%', minHeight:33, alignItems:'center', justifyContent:'center' },
  calendarDay: { width:'100%', minHeight:44, borderRadius:10, justifyContent:'center', alignItems:'center' },
  iconButton: { minWidth:46, minHeight:46, alignItems:'center', justifyContent:'center', borderRadius:20 },
})
