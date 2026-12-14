import { Text } from '../components/Typography'
import type { Href } from 'expo-router'
import { CloudSun, Compass, Heart, Hotel, KeyRound, LifeBuoy, Route, Shield, UserRound, Utensils, type LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import { ActionLink, AppIcon, Badge, EmptyState, ResponsiveContainer } from '../components/TripUI'
import { colors, fontWeight, radius, space } from '../theme'
import { useEffect, useState } from 'react'
import { userService, type NotificationPreferences } from '../services/auth'
import { AppText } from '../features/auth/ui'

type ModuleProps = {
  icon: LucideIcon; title: string; description: string; children: ReactNode; badge?: string
}

function ModulePage({ icon, title, description, badge, children }: ModuleProps) {
  return <ResponsiveContainer style={styles.page}>
    <View style={styles.intro}>
      <View style={styles.icon}><AppIcon icon={icon} size={27} /></View>
      {badge && <Badge>{badge}</Badge>}
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text style={styles.copy}>{description}</Text>
    </View>
    <View style={styles.body}>{children}</View>
  </ResponsiveContainer>
}

const upcoming = {
  weather: { icon: CloudSun, title: 'Thời tiết', description: 'Theo dõi dự báo theo điểm đến và ngày khởi hành.',
    detail: 'Dữ liệu dự báo sẽ hiển thị khi TripMind kết nối nguồn thời tiết.', href: '/explore', action: 'Khám phá điểm đến' },
  hotels: { icon: Hotel, title: 'Khách sạn', description: 'Tìm chỗ ở phù hợp với kế hoạch và ngân sách.',
    detail: 'Danh sách chỗ ở sẽ xuất hiện khi tính năng gợi ý khách sạn có dữ liệu.', href: '/explore', action: 'Khám phá điểm đến' },
  restaurants: { icon: Utensils, title: 'Nhà hàng', description: 'Tìm nơi ăn uống theo điểm đến của bạn.',
    detail: 'Gợi ý ăn uống sẽ xuất hiện khi TripMind có dữ liệu nhà hàng.', href: '/explore', action: 'Khám phá điểm đến' },
  favorites: { icon: Heart, title: 'Địa điểm yêu thích', description: 'Khu vực lưu những nơi bạn muốn ghé thăm.',
    detail: 'Bạn sẽ có thể lưu địa điểm yêu thích khi tính năng khám phá được triển khai.', href: '/explore', action: 'Mở trang khám phá' },
  'travel-history': { icon: Route, title: 'Lịch sử du lịch', description: 'Xem lại các chuyến đi bạn đã hoàn thành.',
    detail: 'Lịch sử sẽ hiển thị khi TripMind hỗ trợ ghi nhận chuyến đi đã hoàn thành.', href: '/trips', action: 'Về chuyến đi của tôi' },
} satisfies Record<string, { icon: LucideIcon; title: string; description: string; detail: string; href: Href; action: string }>

export function UpcomingPage({ name }: { name: keyof typeof upcoming }) {
  const page = upcoming[name]
  return <ModulePage {...page} badge="Đang phát triển">
    <EmptyState icon={page.icon} title="Chưa có dữ liệu" detail={page.detail} href={page.href} action={page.action} />
  </ModulePage>
}

export function SettingsPage() {
  const [preferences,setPreferences]=useState<NotificationPreferences|null>(null)
  const [error,setError]=useState<string|null>(null)
  const [saved,setSaved]=useState(false)
  useEffect(()=>{void userService.notificationPreferences().then(setPreferences).catch(()=>setError('Không tải được cài đặt email.'))},[])
  async function toggle(key:keyof NotificationPreferences,value:boolean) {
    if(!preferences)return
    setError(null);setSaved(false)
    const next={...preferences,[key]:value};setPreferences(next)
    try{setPreferences(await userService.updateNotificationPreferences(next));setSaved(true)}
    catch{setPreferences(preferences);setError('Không lưu được cài đặt. Hãy thử lại.')}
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
      <AppText>Email bảo mật như xác minh, đặt lại mật khẩu và thay đổi mật khẩu luôn được gửi khi tính năng bật.</AppText>
      {error&&<AppText>{error}</AppText>}{saved&&<AppText>Đã lưu cài đặt.</AppText>}
      {!preferences&&<AppText>Đang tải…</AppText>}
      {preferences&&options.map(option=><View key={option.key} style={styles.preferenceRow}>
        <View style={styles.preferenceCopy}><AppText kind="label">{option.label}</AppText><AppText>{option.description}</AppText></View>
        <Switch value={preferences[option.key]} onValueChange={value=>void toggle(option.key,value)} />
      </View>)}
    </View>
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
