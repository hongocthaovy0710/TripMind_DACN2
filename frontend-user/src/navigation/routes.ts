import type { Href } from 'expo-router'
import { CalendarDays, CloudSun, Compass, Heart, House, Route, Settings, Sparkles, UserRound } from 'lucide-react-native'

export const primaryLinks = [
  { route: '/', title: 'Trang chủ', icon: House },
  { route: '/explore', title: 'Khám phá', icon: Compass },
  { route: '/trips', title: 'Chuyến đi của tôi', icon: CalendarDays },
  { route: '/weather', title: 'Thời tiết', icon: CloudSun },
] as const

export const accountLinks = [
  { route: '/profile', title: 'Trang cá nhân', icon: UserRound },
  { route: '/trips', title: 'Chuyến đi của tôi', icon: CalendarDays },
  { route: '/favorites', title: 'Địa điểm yêu thích', icon: Heart },
  { route: '/travel-history', title: 'Lịch sử du lịch', icon: Route },
  { route: '/settings', title: 'Cài đặt tài khoản', icon: Settings },
] as const

export const mobileTabs = [
  { ...primaryLinks[0], title: 'Trang chủ' },
  { ...primaryLinks[1], title: 'Khám phá' },
  { route: '/ai-planner', title: 'Lịch trình AI', icon: Sparkles },
  { ...primaryLinks[2], title: 'Chuyến đi' },
  { ...accountLinks[0], title: 'Cá nhân' },
] as const

export function isActiveRoute(pathname: string, route: string) {
  if (route === '/') return pathname === '/'
  if (route === '/explore' && (['/hotels', '/restaurants'].includes(pathname) || /^\/(destinations|itinerary-templates)(\/|$)/.test(pathname))) return true
  return pathname === route || pathname.startsWith(route + '/')
}

export function safeReturnTo(candidate: unknown): Href | undefined {
  if (typeof candidate !== 'string') return
  if (/^\/(?:ai-planner|profile(?:\/(?:edit|change-password|sessions))?|favorites|travel-history|settings|trips(?:\/[A-Za-z0-9_-]{1,100}(?:\/edit)?)?|destinations\/[A-Za-z0-9_-]{1,160}|destinations\/external\/geoapify\/[a-f0-9]{16,512}|itinerary-templates\/[A-Za-z0-9_-]{1,160})$/.test(candidate)) {
    return candidate as Href
  }
}

export function loginLink(pathname: string): Href {
  const returnTo = safeReturnTo(pathname)
  return typeof returnTo === 'string' ? { pathname: '/login', params: { returnTo } } : '/login'
}
