import axios from 'axios'
import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import api from './api'

export type Profile = {
  id: string
  email: string
  displayName: string
  bio: string | null
  avatarUrl: string | null
  role: 'USER'
  status: 'ACTIVE'
  interestIds: string[]
  emailVerified: boolean
  emailVerificationRequired: boolean
  joinedAt?: string
  phoneNumber?: string | null
  residence?: string | null
  preferredLanguage?: 'vi' | 'en' | null
  profileUpdatedAt?: string | null
  emailVerifiedAt?: string | null
  extendedProfileAvailable?: boolean
}
export type NotificationPreferences = {
  itineraryUpdatesEnabled: boolean; travelRemindersEnabled: boolean
  weatherAlertsEnabled: boolean; reviewInvitesEnabled: boolean
}

export type LoginSession = { id: string; createdAt: string; expiresAt: string; current: boolean }
type Tokens = { accessToken: string; refreshToken?: string }
type SessionState = {
  status: 'loading' | 'anonymous' | 'authenticated' | 'unavailable'
  profile: Profile | null
}
type AuthRequest = { tripmindRetried?: boolean; tripmindToken?: string }
type Problem = { code?: string; detail?: string; fieldErrors?: { field: string; message: string }[] }

const web = Platform.OS === 'web'
const refreshStorageKey = 'tripmind.user.refresh'
const transport = axios.create({
  baseURL: api.defaults.baseURL,
  timeout: api.defaults.timeout,
  withCredentials: web,
  headers: web ? { 'X-TripMind-Client': 'web' } : undefined,
})

let state: SessionState = { status: 'loading', profile: null }
let accessToken: string | null = null
let sessionGeneration = 0
let refreshFlight: Promise<string> | null = null
let restoreFlight: Promise<void> | null = null
const subscribers = new Set<() => void>()

export function subscribeSession(listener: () => void) {
  subscribers.add(listener)
  return () => { subscribers.delete(listener) }
}

export function sessionSnapshot() { return state }

function publish(next: SessionState) {
  state = next
  subscribers.forEach(listener => listener())
}

function clearSession() {
  sessionGeneration++
  accessToken = null
  publish({ status: 'anonymous', profile: null })
}

async function readRefresh() {
  return web ? null : SecureStore.getItemAsync(refreshStorageKey)
}

async function storeTokens(tokens: Tokens, generation: number) {
  if (generation !== sessionGeneration) throw new Error('Phiên đăng nhập đã thay đổi.')
  if (!web) {
    if (!tokens.refreshToken) throw new Error('Không thể lưu phiên đăng nhập.')
    await SecureStore.setItemAsync(refreshStorageKey, tokens.refreshToken, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    })
  }
  if (generation !== sessionGeneration) throw new Error('Phiên đăng nhập đã thay đổi.')
  accessToken = tokens.accessToken
  return tokens.accessToken
}

async function clearRefresh() {
  if (!web) await SecureStore.deleteItemAsync(refreshStorageKey)
}

function withWebLock<T>(action: () => Promise<T>): Promise<T> {
  return web && typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request('tripmind.user.refresh', action)
    : action()
}

function refreshAccess() {
  if (refreshFlight) return refreshFlight
  const generation = sessionGeneration
  refreshFlight = withWebLock(async () => {
    if (generation !== sessionGeneration) throw new Error('Phiên đăng nhập đã thay đổi.')
    const refreshToken = await readRefresh()
    if (!web && !refreshToken) return ''
    const { data } = await transport.post<Tokens>('/api/v1/auth/refresh', web ? {} : { refreshToken })
    return storeTokens(data, generation)
  }).catch(async (error: unknown) => {
    if (generation === sessionGeneration && axios.isAxiosError(error) && error.response?.status === 401) {
      clearSession()
      await clearRefresh().catch(() => undefined)
    }
    throw error
  }).finally(() => { refreshFlight = null })
  return refreshFlight
}

api.interceptors.request.use(config => {
  if (config.url?.startsWith('/api/v1/') && accessToken) {
    config.headers.set('Authorization', 'Bearer ' + accessToken)
    const tagged: typeof config & AuthRequest = config
    tagged.tripmindToken = accessToken
  }
  return config
})

api.interceptors.response.use(response => response, async (error: unknown) => {
  if (!axios.isAxiosError<Problem>(error) || !error.config) throw error
  const request = error.config as typeof error.config & AuthRequest
  if (error.response?.status !== 401 || error.response.data?.code === 'INVALID_CREDENTIALS'
      || !request.tripmindToken || request.tripmindRetried) throw error
  request.tripmindRetried = true
  const replacement = accessToken && request.tripmindToken !== accessToken ? accessToken : await refreshAccess()
  if (!replacement) {
    clearSession()
    throw error
  }
  return api.request(request)
})

export function restoreSession() {
  if (restoreFlight) return restoreFlight
  const generation = sessionGeneration
  publish({ status: 'loading', profile: null })
  restoreFlight = (async () => {
    try {
      const token = await refreshAccess()
      if (generation !== sessionGeneration) return
      if (!token) { clearSession(); return }
      const profile = await userService.profile()
      if (generation === sessionGeneration) publish({ status: 'authenticated', profile })
    } catch {
      if (generation === sessionGeneration) publish({ status: 'unavailable', profile: null })
    }
  })().finally(() => { restoreFlight = null })
  return restoreFlight
}

export const authService = {
  async login(email: string, password: string) {
    const generation = ++sessionGeneration
    if (refreshFlight) await refreshFlight.catch(() => undefined)
    await withWebLock(async () => {
      const { data } = await transport.post<Tokens>('/api/v1/auth/login', { email, password })
      await storeTokens(data, generation)
    })
    const profile = await userService.profile()
    if (generation === sessionGeneration) publish({ status: 'authenticated', profile })
  },

  async register(displayName: string, email: string, password: string) {
    return (await transport.post<Profile>('/api/v1/auth/register', { displayName, email, password })).data
  },

  async resendVerification(email: string) { await transport.post('/api/v1/auth/resend-verification', { email }) },
  async verifyEmail(token: string) { await transport.post('/api/v1/auth/verify-email', { token }) },

  async forgot(email: string) {
    await transport.post('/api/v1/auth/forgot-password', { email })
  },

  async reset(token: string, newPassword: string) {
    await transport.post('/api/v1/auth/reset-password', { token, newPassword })
    clearSession()
    await clearRefresh()
  },

  async logout() {
    sessionGeneration++
    if (refreshFlight) await refreshFlight.catch(() => undefined)
    const token = accessToken
    await withWebLock(async () => {
      const refreshToken = await readRefresh()
      await transport.post('/api/v1/auth/logout', web ? {} : { refreshToken },
        !web && !refreshToken && token ? { headers: { Authorization: 'Bearer ' + token } } : undefined)
    })
    clearSession()
    await clearRefresh()
  },
}

export const userService = {
  async profile() {
    const { data } = await api.get<Profile>('/api/v1/me')
    return data
  },

  async update(payload: Partial<Pick<Profile, 'displayName' | 'bio' | 'avatarUrl' | 'phoneNumber' | 'residence' | 'preferredLanguage'>>) {
    const { data } = await api.patch<Profile>('/api/v1/me', payload)
    if (state.status === 'authenticated') publish({ status: 'authenticated', profile: data })
  },

  async updateInterests(interestIds: string[]) {
    const account = state.profile?.id
    const { data } = await api.put<Profile>('/api/v1/me/interests', { interestIds })
    if (account && state.profile?.id === account && data.id === account) publish({ status: 'authenticated', profile: data })
    return data.interestIds
  },

  async changePassword(currentPassword: string, newPassword: string) {
    await api.post('/api/v1/auth/change-password', { currentPassword, newPassword },
      web ? { withCredentials: true, headers: { 'X-TripMind-Client': 'web' } } : undefined)
    clearSession()
    await clearRefresh()
  },

  async sessions() {
    return (await api.get<LoginSession[]>('/api/v1/me/sessions')).data
  },

  async notificationPreferences(signal?: AbortSignal) {
    return (await api.get<NotificationPreferences>('/api/v1/me/notification-preferences', { signal })).data
  },
  async updateNotificationPreferences(value: Partial<NotificationPreferences>) {
    return (await api.patch<NotificationPreferences>('/api/v1/me/notification-preferences', value)).data
  },

  async revoke(id: string) {
    await api.delete('/api/v1/me/sessions/' + id)
  },
}

export function errorMessage(error: unknown) {
  if (axios.isAxiosError<Problem>(error)) {
    if (!error.response) return 'Không kết nối được với TripMind. Hãy kiểm tra mạng hoặc máy chủ rồi thử lại.'
    if (error.response.data?.detail) return error.response.data.detail
    if (error.response.status === 403) return 'Bạn không có quyền thực hiện thao tác này.'
    if (error.response.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
  }
  return error instanceof Error && !axios.isAxiosError(error) ? error.message : 'Có lỗi xảy ra. Vui lòng thử lại.'
}
