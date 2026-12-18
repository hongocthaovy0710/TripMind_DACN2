import { useEffect, useState } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Alert, Platform, View } from 'react-native'
import { authService, errorMessage, userService, type LoginSession } from '../../services/auth'
import { useSession } from './useSession'
import { safeReturnTo } from '../../navigation/routes'
import { InterestEditor } from '../catalog/InterestEditor'
import { recommendationService } from '../../services/catalog'
import { tripService } from '../../services/trips'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { CatalogMessage } from '../catalog/EditorialUI'
import { Chip, ui } from '../trips/TripControls'
import {
  AppButton, AppCard, AppText, AppTextInput, AuthLayout, Avatar, FormError, FormSuccess,
  LoadingIndicator, PasswordInput, TextLink, layoutStyles,
} from './ui'

const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 254
function validOptionalPhone(value: string) {
  const input = value.trim()
  if (!input) return true
  if (input.length > 40 || !/^[+0-9 ()-]+$/.test(input)) return false
  const phone = input.replace(/[ ()-]/g, '')
  if (/^0[1-9][0-9]{8,9}$/.test(phone)) return true
  return phone.startsWith('+84') ? /^\+84[1-9][0-9]{8,9}$/.test(phone) : /^\+[1-9][0-9]{7,14}$/.test(phone)
}
const utf8Size = (value: string) => Array.from(value).reduce((length, character) => {
  const point = character.codePointAt(0) ?? 0
  return length + (point < 128 ? 1 : point < 2048 ? 2 : point < 65536 ? 3 : 4)
}, 0)
const newPasswordError = (password: string) =>
  Array.from(password).length < 8 ? 'Mật khẩu cần ít nhất 8 ký tự.'
    : utf8Size(password) > 72 ? 'Mật khẩu tối đa 72 byte UTF-8.' : undefined

function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    if (busy) return
    setError(null)
    setBusy(true)
    try { await action() } catch (failure) { setError(errorMessage(failure)) }
    finally { setBusy(false) }
  }
  return { busy, error, run }
}

export function LoginScreen() {
  const router = useRouter()
  const { notice, returnTo, registeredEmail } = useLocalSearchParams<{ notice?: string; returnTo?: string; registeredEmail?: string }>()
  const destination = safeReturnTo(returnTo)
  const { status } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [attempted, setAttempted] = useState(false)
  const action = useAction()
  const submit = () => {
    setAttempted(true)
    if (!validEmail(email) || !password || utf8Size(password) > 72) return
    void action.run(async () => {
      await authService.login(email.trim(), password)
      router.replace(destination ?? '/')
    })
  }
  const success = notice === 'registered' ? 'Đăng ký thành công. Hãy kiểm tra email để xác minh tài khoản.'
    : notice === 'registered-old' ? 'Đăng ký thành công. Bạn có thể đăng nhập.'
    : notice === 'password' ? 'Mật khẩu đã được cập nhật. Hãy đăng nhập lại.' : null

  return <AuthLayout title="Đăng nhập" subtitle="Mở lại lịch trình và tiếp tục lên kế hoạch cho chuyến đi của bạn.">
    <View style={layoutStyles.formStack}>
      <FormSuccess message={success} />
      {notice === 'registered' && <TextLink href={{ pathname: '/resend-verification', params: { email: registeredEmail } }}>Gửi lại email xác minh</TextLink>}
      <FormError message={action.error} />
      <AppTextInput label="Email" placeholder="ban@example.com" value={email} onChangeText={setEmail}
        autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address"
        error={attempted && !validEmail(email) ? 'Nhập email hợp lệ.' : undefined} />
      <PasswordInput label="Mật khẩu" value={password} onChangeText={setPassword} autoComplete="current-password"
        onSubmitEditing={submit} error={attempted && (!password || utf8Size(password) > 72) ? 'Nhập mật khẩu hợp lệ.' : undefined} />
      <TextLink href="/forgot-password">Quên mật khẩu?</TextLink>
      <AppButton title="Đăng nhập" onPress={submit} busy={action.busy || status === 'loading'} />
      <View style={layoutStyles.links}>
        <AppText>Chưa có tài khoản?</AppText>
        <TextLink href={{ pathname: '/register', params: { returnTo: typeof destination === 'string' ? destination : undefined } }}>Đăng ký</TextLink>
      </View>
    </View>
  </AuthLayout>
}

export function RegisterScreen() {
  const router = useRouter()
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>()
  const destination = safeReturnTo(returnTo)
  const returnParams = { returnTo: typeof destination === 'string' ? destination : undefined }
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [attempted, setAttempted] = useState(false)
  const action = useAction()
  const nameError = !displayName.trim() || displayName.trim().length > 100 ? 'Nhập tên từ 1 đến 100 ký tự.' : undefined
  const emailError = !validEmail(email) ? 'Nhập email hợp lệ.' : undefined
  const mismatch = !confirmation || password !== confirmation
  const submit = () => {
    setAttempted(true)
    if (nameError || emailError || newPasswordError(password) || mismatch) return
    void action.run(async () => {
      const profile = await authService.register(displayName.trim(), email.trim(), password)
      router.replace({ pathname: '/login', params: { ...returnParams, notice: profile.emailVerificationRequired ? 'registered' : 'registered-old', registeredEmail: email.trim() } })
    })
  }
  return <AuthLayout title="Tạo tài khoản" subtitle="Bắt đầu lên kế hoạch cho chuyến đi đầu tiên cùng TripMind.">
    <View style={layoutStyles.formStack}>
      <FormError message={action.error} />
      <AppTextInput label="Họ và tên" autoComplete="name" value={displayName} onChangeText={setDisplayName}
        placeholder="Nguyễn Minh Anh" maxLength={100} error={attempted ? nameError : undefined} />
      <AppTextInput label="Email" value={email} onChangeText={setEmail} autoComplete="email" autoCorrect={false}
        autoCapitalize="none" keyboardType="email-address" placeholder="ban@example.com" error={attempted ? emailError : undefined} />
      <PasswordInput label="Mật khẩu" value={password} onChangeText={setPassword} strength
        autoComplete="new-password" error={attempted ? newPasswordError(password) : undefined} />
      <PasswordInput label="Xác nhận mật khẩu" value={confirmation} onChangeText={setConfirmation}
        autoComplete="new-password" onSubmitEditing={submit}
        error={attempted && mismatch ? 'Mật khẩu xác nhận chưa khớp.' : undefined} />
      <AppButton title="Đăng ký" onPress={submit} busy={action.busy} />
      <View style={layoutStyles.links}>
        <AppText>Đã có tài khoản?</AppText>
        <TextLink href={{ pathname: '/login', params: returnParams }}>Đăng nhập</TextLink>
      </View>
    </View>
  </AuthLayout>
}

export function ResendVerificationScreen() {
  const { email: initialEmail } = useLocalSearchParams<{ email?: string }>()
  const [email,setEmail]=useState(initialEmail ?? '')
  const [sent,setSent]=useState(false)
  const action=useAction()
  return <AuthLayout title="Xác minh email" subtitle="Nhập email đã dùng để tạo tài khoản TripMind.">
    <View style={layoutStyles.formStack}>
      <FormError message={action.error} />
      <FormSuccess message={sent ? 'Nếu tài khoản đang chờ xác minh, email mới sẽ được gửi trong ít phút.' : null} />
      <AppTextInput label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
        keyboardType="email-address" autoComplete="email" />
      <AppButton title="Gửi lại email xác minh" busy={action.busy} onPress={() => {
        if(validEmail(email)) void action.run(async()=>{await authService.resendVerification(email.trim());setSent(true)})
      }} />
      <TextLink href="/login">Quay về đăng nhập</TextLink>
    </View>
  </AuthLayout>
}

export function VerifyEmailScreen() {
  const [token,setToken]=useState<string|null>(null)
  const [done,setDone]=useState(false)
  const action=useAction()
  useEffect(()=>{
    if(Platform.OS==='web' && typeof window!=='undefined') {
      const value=new URLSearchParams(window.location.hash.slice(1)).get('token')
      if(value && /^[A-Za-z0-9_-]{43}$/.test(value)) setToken(value)
    }
  },[])
  return <AuthLayout title="Xác minh email" subtitle="Xác minh địa chỉ email để hoàn tất tài khoản TripMind.">
    <View style={layoutStyles.formStack}>
      <FormError message={action.error ?? (!token ? 'Mở liên kết xác minh trong email.' : null)} />
      <FormSuccess message={done ? 'Email đã được xác minh. Bạn có thể đăng nhập.' : null} />
      {token && !done && <AppButton title="Xác minh email" busy={action.busy} onPress={()=>void action.run(async()=>{await authService.verifyEmail(token);setDone(true)})} />}
      <TextLink href="/login">Đăng nhập</TextLink>
    </View>
  </AuthLayout>
}

export function ForgotPasswordScreen() {
  const [email, setEmail] = useState('')
  const [attempted, setAttempted] = useState(false)
  const [sent, setSent] = useState(false)
  const action = useAction()
  const submit = () => {
    setAttempted(true)
    if (validEmail(email)) void action.run(async () => { await authService.forgot(email.trim()); setSent(true) })
  }
  return <AuthLayout title="Quên mật khẩu" subtitle="Nhập địa chỉ email của tài khoản TripMind.">
    <View style={layoutStyles.formStack}>
      <FormError message={action.error} />
      <FormSuccess message={sent ? 'Nếu tài khoản hợp lệ và dịch vụ email đã được bật, bạn sẽ nhận được liên kết đặt lại mật khẩu.' : null} />
      <AppTextInput label="Email" value={email} onChangeText={setEmail} autoComplete="email" autoCorrect={false}
        autoCapitalize="none" keyboardType="email-address" onSubmitEditing={submit}
        error={attempted && !validEmail(email) ? 'Nhập email hợp lệ.' : undefined} />
      <AppButton title="Gửi yêu cầu" onPress={submit} busy={action.busy} />
      <TextLink href="/login">Quay về đăng nhập</TextLink>
    </View>
  </AuthLayout>
}

export function ResetPasswordScreen() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const value = new URLSearchParams(window.location.hash.slice(1)).get('token')
      if (value && /^[A-Za-z0-9_-]{43}$/.test(value)) {
        setToken(value)
      }
    }
    setReady(true)
  }, [])
  return <AuthLayout title="Đặt lại mật khẩu" subtitle="Chọn mật khẩu mới cho tài khoản TripMind.">
    {!ready ? <LoadingIndicator /> : token ? <PasswordForm submit={async (_current, password) => {
      await authService.reset(token, password)
      router.replace({ pathname: '/login', params: { notice: 'password' } })
    }} /> : <View style={layoutStyles.formStack}>
      <FormError message="Mở liên kết đặt lại mật khẩu trong email. Nếu liên kết đã hết hạn, hãy gửi yêu cầu mới." />
      <TextLink href="/forgot-password">Yêu cầu liên kết mới</TextLink>
    </View>}
  </AuthLayout>
}

function PasswordForm({ change = false, submit }: { change?: boolean; submit: (current: string, next: string) => Promise<void> }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [attempted, setAttempted] = useState(false)
  const action = useAction()
  const mismatch = !confirmation || next !== confirmation
  const currentError = change && (!current || utf8Size(current) > 72) ? 'Nhập mật khẩu hiện tại.' : undefined
  const save = () => {
    setAttempted(true)
    if (!currentError && !newPasswordError(next) && !mismatch) void action.run(() => submit(current, next))
  }

  return <View style={layoutStyles.formStack}>
    <FormError message={action.error} />
    {change && <PasswordInput label="Mật khẩu hiện tại" value={current} onChangeText={setCurrent}
      autoComplete="current-password" error={attempted ? currentError : undefined} />}
    <PasswordInput label="Mật khẩu mới" value={next} onChangeText={setNext} strength autoComplete="new-password"
      error={attempted ? newPasswordError(next) : undefined} />
    <PasswordInput label="Xác nhận mật khẩu mới" value={confirmation} onChangeText={setConfirmation}
      autoComplete="new-password" onSubmitEditing={save}
      error={attempted && mismatch ? 'Mật khẩu xác nhận chưa khớp.' : undefined} />
    <AppButton title="Lưu mật khẩu mới" onPress={save} busy={action.busy} />
    <TextLink href={change ? '/profile' : '/login'}>Quay lại</TextLink>
  </View>
}

export function ChangePasswordScreen() {
  const router = useRouter()
  return <AuthLayout account title="Đổi mật khẩu" subtitle="Các phiên cũ sẽ kết thúc sau khi bạn đổi mật khẩu.">
    <PasswordForm change submit={async (current, next) => {
      await userService.changePassword(current, next)
      router.replace({ pathname: '/login', params: { notice: 'password' } })
    }} />
  </AuthLayout>
}

export function ProfileScreen() {
  const { profile } = useSession()
  const router = useRouter()
  const action = useAction()
  const [verificationRequested, setVerificationRequested] = useState(false)
  const statistics = useCatalogResource(tripService.statistics)
  const interests = useCatalogResource(recommendationService.interests)
  if (!profile) return <LoadingIndicator />
  const selected = interests.status === 'ready' ? interests.data.filter(interest => profile.interestIds.includes(interest.id)) : []
  return <AuthLayout account title="Hồ sơ của bạn">
    <View style={layoutStyles.formStack}>
      <AppCard>
        <Avatar name={profile.displayName} url={profile.avatarUrl} />
        <AppText kind="label">{profile.displayName}</AppText>
        {!!profile.bio && <AppText>{profile.bio}</AppText>}
        {!!profile.joinedAt && <AppText>Tham gia {new Date(profile.joinedAt).toLocaleDateString('vi-VN')}</AppText>}
        {!!profile.profileUpdatedAt && <AppText>Cập nhật {new Date(profile.profileUpdatedAt).toLocaleDateString('vi-VN')}</AppText>}
      </AppCard>
      <AppCard>
        <AppText kind="label">Thông tin liên hệ</AppText>
        <AppText>{profile.email}</AppText>
        <AppText>{profile.emailVerified ? 'Email đã xác thực' : 'Email chưa xác thực'}</AppText>
        {!profile.emailVerified && <AppButton title="Yêu cầu email xác minh" variant="secondary" busy={action.busy}
          onPress={() => void action.run(async () => {
            await authService.resendVerification(profile.email)
            setVerificationRequested(true)
          })} />}
        <FormSuccess message={verificationRequested && !profile.emailVerified
          ? 'Đã nhận yêu cầu. Nếu email xác minh đang bật, hãy kiểm tra hộp thư.' : null} />
        {!!profile.phoneNumber && <AppText>Điện thoại {profile.phoneNumber} · Chưa xác minh</AppText>}
        {!!profile.residence && <AppText>Sinh sống tại {profile.residence}</AppText>}
        {!!profile.preferredLanguage && <AppText>Ngôn ngữ ưu tiên {profile.preferredLanguage === 'vi' ? 'Tiếng Việt' : 'Tiếng Anh'}</AppText>}
      </AppCard>
      <AppCard>
        <AppText kind="label">Sở thích du lịch</AppText>
        {!!selected.length && <AppText>{selected.map(interest => interest.name).join(', ')}</AppText>}
        <TextLink href="/profile/edit">Cập nhật sở thích</TextLink>
      </AppCard>
      <AppCard>
        <AppText kind="label">Hành trình của bạn</AppText>
        {statistics.status === 'ready' ? <View style={ui.row}>
          {([
            ['Chuyến đi', statistics.data.trips], ['Đã hoàn thành', statistics.data.completed],
            ['Quốc gia đã đến', statistics.data.countries], ['Thành phố đã ghi nhận', statistics.data.cities],
            ['Điểm đã ghé', statistics.data.visitedPlaces], ['Điểm yêu thích', statistics.data.favorites],
            ['Chuyến có lịch trình AI', statistics.data.aiTrips], ['Ngày thuộc chuyến hoàn thành', statistics.data.travelDays],
          ] as const).map(([label,value]) => <View key={label} style={{ flexBasis: '45%', flexGrow: 1 }}>
            <AppText kind="label">{value ?? '—'}</AppText><AppText>{label}</AppText>
          </View>)}
        </View> : <CatalogMessage loading={statistics.status === 'loading'}
          message={statistics.status === 'loading' ? 'Đang tải thống kê…' : statistics.message}
          retry={statistics.status === 'error' ? statistics.retry : undefined} />}
        <TextLink href="/trips">Xem chuyến đi của tôi</TextLink>
        <TextLink href="/profile/travel-map">Bản đồ du lịch của tôi</TextLink>
      </AppCard>
      <FormError message={action.error} />
      <AppButton title="Chỉnh sửa hồ sơ" onPress={() => router.push('/profile/edit')} />
      <AppButton title="Cài đặt thông báo" variant="secondary" onPress={() => router.push('/settings')} />
      <AppButton title="Đổi mật khẩu" variant="secondary" onPress={() => router.push('/profile/change-password')} />
      <AppButton title="Phiên đăng nhập" variant="secondary" onPress={() => router.push('/profile/sessions')} />
      <AppButton title="Đăng xuất" variant="secondary" busy={action.busy} onPress={() => {
        void action.run(async () => { await authService.logout(); router.replace('/') })
      }} />
    </View>
  </AuthLayout>
}

export function EditProfileScreen() {
  const { profile } = useSession()
  const router = useRouter()
  const [name, setName] = useState(profile?.displayName ?? '')
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [avatar, setAvatar] = useState(profile?.avatarUrl ?? '')
  const [phone, setPhone] = useState(profile?.phoneNumber ?? '')
  const [residence, setResidence] = useState(profile?.residence ?? '')
  const [language, setLanguage] = useState(profile?.preferredLanguage ?? null)
  const [attempted, setAttempted] = useState(false)
  const [saved, setSaved] = useState(false)
  const action = useAction()
  const nameError = !name.trim() ? 'Nhập họ và tên.' : undefined
  const phoneChanged = phone.trim() !== (profile?.phoneNumber ?? '')
  const phoneError = phoneChanged && !validOptionalPhone(phone) ? 'Nhập số Việt Nam hoặc số quốc tế có mã nước.' : undefined
  const save = () => {
    setAttempted(true)
    if (nameError || phoneError) return
    void action.run(async () => {
      await userService.update({ displayName: name.trim(), bio: bio.trim() || null, avatarUrl: avatar.trim() || null,
        ...(profile?.extendedProfileAvailable && { residence: residence.trim() || null, preferredLanguage: language,
          ...(phoneChanged && { phoneNumber: phone.trim() || null }) }) })
      setSaved(true)
    })
  }

  return <AuthLayout account title="Chỉnh sửa hồ sơ">
    <View style={layoutStyles.formStack}>
      <FormError message={action.error} />
      <FormSuccess message={saved ? 'Đã lưu thay đổi.' : null} />
      <AppTextInput label="Họ và tên" maxLength={100} value={name} onChangeText={value => { setName(value); setSaved(false) }}
        error={attempted ? nameError : undefined} />
      <AppTextInput label="Email" value={profile?.email ?? ''} editable={false} />
      <AppTextInput label="URL ảnh đại diện · tùy chọn" value={avatar} autoCapitalize="none" keyboardType="url"
        maxLength={2048} onChangeText={value => { setAvatar(value); setSaved(false) }} placeholder="https://" />
      {profile?.extendedProfileAvailable && <>
        <AppTextInput label="Số điện thoại · tùy chọn" value={phone} keyboardType="phone-pad" autoComplete="tel"
          maxLength={40} placeholder="0912 345 678 hoặc +84 912 345 678"
          onChangeText={value => { setPhone(value); setSaved(false) }} error={attempted ? phoneError : undefined} />
        <AppText>Số bắt đầu bằng 0 dùng mã Việt Nam +84. Số quốc tế cần nhập mã nước.</AppText>
        <AppTextInput label="Quốc gia hoặc khu vực sinh sống · tùy chọn" value={residence} maxLength={120}
          onChangeText={value => { setResidence(value); setSaved(false) }} />
        <View style={ui.stack}>
          <AppText kind="label">Ngôn ngữ ưu tiên</AppText>
          <View style={ui.row}>{([['vi', 'Tiếng Việt'], ['en', 'Tiếng Anh'], [null, 'Chưa chọn']] as const).map(([value,label]) =>
            <Chip key={label} label={label} active={language === value} press={() => { setLanguage(value); setSaved(false) }} />)}</View>
        </View>
      </>}
      <AppTextInput label="Giới thiệu" multiline maxLength={500} value={bio}
        onChangeText={value => { setBio(value); setSaved(false) }} placeholder="Một vài điều về bạn" />
      <AppButton title="Lưu thay đổi" onPress={save} busy={action.busy} />
      {profile && <InterestEditor key={profile.id} initial={profile.interestIds} />}
      <AppButton title="Về hồ sơ" variant="secondary" onPress={() => router.replace('/profile')} />
    </View>
  </AuthLayout>
}

export function SessionsScreen() {
  const router = useRouter()
  const [sessions, setSessions] = useState<LoginSession[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const action = useAction()

  async function load() {
    setLoadError(null)
    try { setSessions(await userService.sessions()) }
    catch (failure) { setLoadError(errorMessage(failure)) }
  }
  useEffect(() => { void load() }, [])

  function confirm(session: LoginSession) {
    const revoke = () => {
      void action.run(async () => {
        await userService.revoke(session.id)
        if (session.current) { await authService.logout(); router.replace('/') }
        else await load()
      })
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm('Kết thúc phiên đăng nhập này?')) revoke()
    } else {
      Alert.alert('Kết thúc phiên đăng nhập?', undefined, [
        { text: 'Hủy', style: 'cancel' }, { text: 'Kết thúc', style: 'destructive', onPress: revoke },
      ])
    }
  }

  return <AuthLayout account title="Phiên đăng nhập">
    <View style={layoutStyles.formStack}>
      <FormError message={loadError ?? action.error} />
      {!sessions && (loadError ? <AppButton title="Thử lại" onPress={() => { void load() }} /> : <LoadingIndicator />)}
      {sessions?.length === 0 && <AppText>Không có phiên đăng nhập hoạt động.</AppText>}
      {sessions?.map(session => <AppCard key={session.id}>
        <AppText kind="label">{session.current ? 'Phiên hiện tại' : 'Phiên khác'}</AppText>
        <AppText>Bắt đầu {new Date(session.createdAt).toLocaleString('vi-VN')}</AppText>
        <AppText>Hết hạn {new Date(session.expiresAt).toLocaleString('vi-VN')}</AppText>
        <AppButton title="Kết thúc phiên" variant="secondary" onPress={() => confirm(session)} busy={action.busy} />
      </AppCard>)}
      <TextLink href="/profile">Quay về hồ sơ</TextLink>
    </View>
  </AuthLayout>
}
