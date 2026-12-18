import { Text } from '../components/Typography'
import type { Href } from 'expo-router'
import { Compass, KeyRound, LifeBuoy, Shield, UserRound, type LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import { ActionLink, AppIcon, ResponsiveContainer } from '../components/TripUI'
import { colors, fontWeight, radius, space } from '../theme'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useScreenRefresh } from '../hooks/useScreenRefresh'
import { userService, type NotificationPreferences } from '../services/auth'
import { AppText } from '../features/auth/ui'
import { CrmPreferencesCard } from '../features/auth/CrmPreferencesCard'
import { tripError } from '../services/trips'
import { CatalogMessage } from '../features/catalog/EditorialUI'

type ModuleProps = {
  icon: LucideIcon; title: string; description: string; children: ReactNode
}

function ModulePage({ icon, title, description, children }: ModuleProps) {
  return <ResponsiveContainer style={styles.page}>
    <View style={styles.intro}>
      <View style={styles.icon}><AppIcon icon={icon} size={27} /></View>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text style={styles.copy}>{description}</Text>
    </View>
    <View style={styles.body}>{children}</View>
  </ResponsiveContainer>
}

export function SettingsPage() {
  const [preferences,setPreferences]=useState<NotificationPreferences|null>(null)
  const [error,setError]=useState<string|null>(null)
  const [saved,setSaved]=useState(false)
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const pending=useRef(false)
  const readRequest=useRef<AbortController | null>(null)
  const reload=useCallback(async () => {
    if(pending.current)return
    readRequest.current?.abort()
    const controller=new AbortController()
    readRequest.current=controller
    setLoading(true);setError(null)
    try {
      const value=await userService.notificationPreferences(controller.signal)
      if(!controller.signal.aborted)setPreferences(value)
    }
    catch(failure) {if(!controller.signal.aborted)setError(tripError(failure))}
    finally {if(!controller.signal.aborted)setLoading(false)}
  },[])
  useScreenRefresh(reload)
  useEffect(()=>()=>readRequest.current?.abort(),[])
  async function toggle(key:keyof NotificationPreferences,value:boolean) {
    if(!preferences||pending.current||loading||preferences[key]===value)return
    pending.current=true;setSaving(true);setError(null);setSaved(false)
    const next={...preferences,[key]:value};setPreferences(next)
    try{setPreferences(await userService.updateNotificationPreferences({[key]:value}));setSaved(true)}
    catch(failure){setPreferences(preferences);setError(tripError(failure))}
    finally {pending.current=false;setSaving(false)}
  }
  const options: {key:keyof NotificationPreferences;label:string;description:string}[]=[
    {key:'itineraryUpdatesEnabled',label:'Cập nhật lịch trình',description:'Email khi chuyến đi được cập nhật hoặc hủy.'},
    {key:'travelRemindersEnabled',label:'Nhắc nhở chuyến đi',description:'Nhắc trước ngày đi, chúc khởi hành và cảm ơn sau chuyến đi.'},
    {key:'reviewInvitesEnabled',label:'Mời chia sẻ đánh giá',description:'Lời mời góp ý sau chuyến đi; có thể bỏ qua bất cứ lúc nào.'},
  ]
  return <ModulePage icon={UserRound} title="Cài đặt tài khoản" description="Quản lý thông tin cá nhân, mật khẩu và các phiên đăng nhập.">
    <View style={styles.settings}>
      <ActionLink href="/profile/edit" label="Chỉnh sửa hồ sơ" icon={UserRound} variant="quiet" />
      <ActionLink href="/profile/change-password" label="Đổi mật khẩu" icon={KeyRound} variant="quiet" />
      <ActionLink href="/profile/sessions" label="Quản lý phiên đăng nhập" icon={Shield} variant="quiet" />
    </View>
    <View style={styles.emailSettings}>
      <Text accessibilityRole="header" style={styles.emailTitle}>Email chăm sóc chuyến đi</Text>
      <AppText>Tùy chọn này áp dụng cho email chuyến đi. Email xác minh và mật khẩu được quản lý riêng.</AppText>
      {error&&<CatalogMessage message={error} retry={()=>{void reload()}} />}
      {saved&&<View accessibilityLiveRegion="polite"><AppText>Đã lưu cài đặt.</AppText></View>}
      {(loading||saving)&&<CatalogMessage loading message={saving?'Đang lưu cài đặt…':'Đang tải cài đặt…'} />}
      {preferences&&options.map(option=><View key={option.key} style={styles.preferenceRow}>
        <View style={styles.preferenceCopy}><AppText kind="label">{option.label}</AppText><AppText>{option.description}</AppText></View>
        <Switch accessibilityLabel={option.label} disabled={saving||loading} value={preferences[option.key]}
          onValueChange={value=>void toggle(option.key,value)} trackColor={{ false: colors.line, true: colors.primary }} />
      </View>)}
    </View>
    <CrmPreferencesCard />
  </ModulePage>
}

const information = {
  about: { title: 'Giới thiệu dự án', description: 'TripMind là đồ án chuyên ngành 2 về lập kế hoạch và quản lý chuyến du lịch.',
    detail: 'Nhóm đang phát triển các công cụ khám phá điểm đến, chuẩn bị lịch trình và quản lý chuyến đi trên web và điện thoại.', href: '/explore', action: 'Khám phá TripMind' },
  support: { title: 'Hỗ trợ', description: 'Các lối tắt để truy cập và quản lý tài khoản TripMind.',
    detail: 'Nếu quên mật khẩu, bạn có thể mở trang khôi phục. Tính năng gửi email đang chờ cấu hình.', href: '/forgot-password', action: 'Mở trang quên mật khẩu' },
  contact: { title: 'Liên hệ', description: 'TripMind đang chuẩn bị kênh liên hệ của dự án.',
    detail: 'Trong thời gian này, bạn có thể tìm các lối tắt về tài khoản trên trang hỗ trợ.', href: '/support', action: 'Mở trang hỗ trợ' },
  terms: { title: 'Điều khoản sử dụng', description: 'Nội dung điều khoản đang được chuẩn bị.',
    detail: 'TripMind sẽ công bố điều khoản chính thức sau khi nhóm dự án hoàn tất nội dung.', href: '/about', action: 'Xem giới thiệu dự án' },
  privacy: { title: 'Chính sách quyền riêng tư', description: 'Nội dung chính sách đang được chuẩn bị.',
    detail: 'TripMind sẽ công bố chính sách chính thức sau khi nhóm dự án hoàn tất nội dung.', href: '/about', action: 'Xem giới thiệu dự án' },
} satisfies Record<string, { title: string; description: string; detail: string; href: Href; action: string }>

export function InformationPage({ name }: { name: keyof typeof information }) {
  const page = information[name]
  return <ModulePage icon={name === 'support' ? LifeBuoy : Compass} title={page.title} description={page.description}>
    <Text style={styles.copy}>{page.detail}</Text>
    <ActionLink href={page.href} label={page.action} variant="quiet" />
  </ModulePage>
}

const styles = StyleSheet.create({
  page: { paddingVertical: space.xl, gap: space.lg },
  intro: { borderRadius: radius.card, padding: space.lg, gap: space.sm, backgroundColor: colors.tint },
  icon: { alignSelf: 'flex-start', padding: space.sm, borderRadius: radius.control, backgroundColor: colors.paper },
  title: { fontSize: 37, letterSpacing: -0.9, color: colors.dark, fontWeight: fontWeight.heavy },
  copy: { fontSize: 16, lineHeight: 24, color: colors.secondary, maxWidth: 700 },
  body: { maxWidth: 820, width: '100%', gap: space.md },
  settings: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  emailSettings: { gap: space.md, padding: space.md, backgroundColor: colors.paper, borderRadius: radius.card },
  emailTitle: { fontSize: 22, color: colors.dark, fontWeight: fontWeight.heavy },
  preferenceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.sm },
  preferenceCopy: { flex: 1, gap: 4 },
})
