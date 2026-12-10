import { Text, TextInput, useBrandFontStyle } from '../../components/Typography'
import { Image as ExpoImage } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, type Href } from 'expo-router'
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, View, useWindowDimensions, type TextInputProps,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { colors, radius, shadow, space, typography, wideBreakpoint } from '../../theme'

export function AppText({ children, kind = 'body' }: { children: ReactNode; kind?: 'body' | 'title' | 'label' }) {
  return <Text accessibilityRole={kind === 'title' ? 'header' : undefined} style={styles[kind]}>{children}</Text>
}

export function AppButton({ title, onPress, busy = false, variant = 'primary' }: {
  title: string; onPress: () => void; busy?: boolean; variant?: 'primary' | 'secondary'
}) {
  const [hover, setHover] = useState(false)
  const [focused, setFocused] = useState(false)
  const primary = variant === 'primary'
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy}
    onPress={onPress} onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => [styles.button, primary ? styles.primary : styles.secondaryButton,
      (hover || pressed) && (primary ? styles.primaryHover : styles.secondaryHover), focused && styles.buttonFocus]}>
    {busy ? <ActivityIndicator accessibilityLabel="Đang xử lý" color={primary ? colors.paper : colors.dark} /> :
      <Text style={[styles.buttonLabel, primary && styles.buttonLabelLight]}>{title}</Text>}
  </Pressable>
}

export function AppTextInput({ label, error, trailing, ...props }: TextInputProps & { label: string; error?: string; trailing?: ReactNode }) {
  const [focused, setFocused] = useState(false)
  return <View style={styles.field}>
    <AppText kind="label">{label}</AppText>
    <View style={[styles.inputWrap, focused && styles.inputFocus, error && styles.inputError]}>
      <TextInput {...props} accessibilityLabel={props.accessibilityLabel ?? label} placeholderTextColor={colors.secondary}
        onFocus={event => { setFocused(true); props.onFocus?.(event) }}
        onBlur={event => { setFocused(false); props.onBlur?.(event) }}
        style={[styles.input, props.multiline && styles.multiline, props.style]} />
      {trailing}
    </View>
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.fieldError}>{error}</Text>}
  </View>
}

export function PasswordInput({ strength, ...props }: React.ComponentProps<typeof AppTextInput> & { strength?: boolean }) {
  const [show, setShow] = useState(false)
  const value = props.value || ''
  const score = Number(value.length >= 8) + Number(value.length >= 12) + Number(/[0-9]/.test(value) && /[^\p{L}\d\s]/u.test(value))
  return <View style={styles.field}>
    <AppTextInput {...props} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false}
      trailing={<Pressable accessibilityRole="button" accessibilityLabel={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        onPress={() => setShow(old => !old)} style={styles.visibility}>
        <Text style={styles.link}>{show ? 'Ẩn' : 'Hiện'}</Text>
      </Pressable>} />
    {strength && !!value && <View accessibilityLiveRegion="polite" style={styles.strength}>
      <View style={styles.meter}>{[1, 2, 3].map(segment => <View key={segment}
        style={[styles.meterSegment, segment <= score && styles.meterFilled]} />)}</View>
      <Text style={styles.helper}>{['Chưa đủ dài', 'Cơ bản', 'Khá', 'Mạnh'][score]}</Text>
    </View>}
  </View>
}

export function FormError({ message }: { message: string | null }) {
  return message ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorBox}>{message}</Text> : null
}

export function FormSuccess({ message }: { message: string | null }) {
  return message ? <Text accessibilityLiveRegion="polite" style={styles.successBox}>{message}</Text> : null
}

export function TextLink({ href, children }: { href: Href; children: ReactNode }) {
  return <Link href={href} style={useBrandFontStyle(styles.link)}>{children}</Link>
}

export function LoadingIndicator() {
  return <View style={styles.loading}>
    <ActivityIndicator color={colors.primary} size="large" accessibilityLabel="Đang tải" />
  </View>
}

export function AppCard({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>
}

export function Avatar({ name, url, size = 64 }: { name: string; url: string | null; size?: number }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const letters = name.trim().split(/\s+/).slice(-2).map(part => part[0]?.toUpperCase()).join('')
  return <View accessibilityLabel={'Ảnh đại diện của ' + name} style={[styles.avatar, { width: size, height: size }]}>
    {url && url !== failedUrl
      ? <Image source={{ uri: url }} onError={() => setFailedUrl(url)} style={{ width: size, height: size }} />
      : <Text style={[styles.avatarInitials, { fontSize: Math.round(size * 0.36) }]}>{letters}</Text>}
  </View>
}

export function AuthLayout({ title, subtitle, children, account = false }: {
  title: string; subtitle?: string; children: ReactNode; account?: boolean
}) {
  const { width } = useWindowDimensions()
  const heroBrand = useBrandFontStyle(styles.heroBrand)
  const brand = useBrandFontStyle(styles.brand)
  const [mounted, setMounted] = useState(false)
  // Static HTML and the first browser render must use the same layout.
  useEffect(() => { setMounted(true) }, [])
  const wide = mounted && width >= wideBreakpoint
  if (account) return <View style={styles.accountPage}>
    <View style={[styles.shell, styles.shellAccount]}>
      <View style={styles.form}>
        <View style={styles.heading}>
          <AppText kind="title">{title}</AppText>
          {subtitle && <AppText>{subtitle}</AppText>}
        </View>
        {children}
      </View>
    </View>
  </View>
  return <SafeAreaView style={styles.safe}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.safe}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={[styles.shell, wide && styles.shellWide]}>
          {wide && <View style={styles.hero}>
            <ExpoImage source={require('../../assets/trang-an-hero.jpg')} contentFit="cover" accessible={false} style={StyleSheet.absoluteFill} />
            <LinearGradient pointerEvents="none" colors={['#102B20EF','#102B202E']} style={StyleSheet.absoluteFill} />
            <View style={styles.heroCopy}>
              <Link href="/" accessibilityLabel="TripMind · Trang chủ" style={heroBrand}>TripMind</Link>
              <Text style={styles.heroTitle}>Chuyến đi hay{'\n'}<Text style={styles.heroAccent}>bắt đầu từ đây.</Text></Text>
              <Text style={styles.heroBody}>Lên kế hoạch, tìm điều mới và lưu lại những nơi bạn đã đi qua.</Text>
            </View>
            <Text style={styles.imageNote}>Tràng An · Ảnh minh họa AI</Text>
          </View>}
          <View style={[styles.form, wide && styles.formWide]}>
            {!wide && <Link href="/" accessibilityLabel="TripMind · Trang chủ" style={brand}>TripMind</Link>}
            <View style={styles.heading}>
              <AppText kind="title">{title}</AppText>
              {subtitle && <AppText>{subtitle}</AppText>}
            </View>
            {children}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>
}

export const layoutStyles = StyleSheet.create({
  formStack: { gap: space.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, alignItems: 'center' },
})

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: space.md },
  shell: { width: '100%', maxWidth: 510, borderRadius: radius.card, backgroundColor: colors.paper, ...shadow },
  shellWide: { flexDirection: 'row', minHeight: 575, maxWidth: 1040, overflow: 'hidden' },
  shellAccount: { maxWidth: 680 },
  accountPage: { alignItems: 'center', paddingHorizontal: space.md, paddingVertical: space.xl },
  hero: { flex: 1, minHeight: 540, backgroundColor: colors.dark, overflow: 'hidden' },
  heroCopy: { position: 'relative', zIndex: 1, padding: space.xxl, gap: space.md },
  heroBrand: { color: colors.highlight, fontSize: 22, fontWeight: '800', letterSpacing: -0.7 },
  heroTitle: { fontSize: 48, lineHeight: 54, color: colors.paper, fontWeight: '700', letterSpacing: -1.8 },
  heroAccent: { fontStyle: 'italic', color: colors.cream },
  heroBody: { color: colors.softWhite, fontSize: typography.copy, lineHeight: 24, maxWidth: 270 },
  imageNote: { position: 'absolute', bottom: space.md, left: space.xxl, color: colors.paper, backgroundColor: colors.footerInk,
    fontSize: typography.small, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: 4 },
  brand: { color: colors.primary, fontSize: 22, fontWeight: '800', letterSpacing: -0.7 },
  form: { padding: space.lg, gap: space.lg },
  formWide: { flex: 1, justifyContent: 'center', padding: space.xxl },
  heading: { gap: space.sm },
  title: { color: colors.text, fontWeight: '800', fontSize: typography.title, lineHeight: 42, letterSpacing: -0.9 },
  body: { color: colors.secondary, fontSize: typography.copy, lineHeight: 22 },
  label: { color: colors.text, fontWeight: '700', fontSize: typography.small },
  helper: { color: colors.secondary, fontSize: 12 },
  field: { gap: space.xs },
  inputWrap: { minHeight: 49, borderWidth: 1, borderRadius: radius.control, borderColor: colors.line,
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background },
  inputFocus: { backgroundColor: colors.paper, borderColor: colors.primary, boxShadow: '0px 0px 0px 2px #C5D8C7' },
  inputError: { borderColor: colors.danger },
  input: { flex: 1, minWidth: 0, color: colors.text, paddingHorizontal: space.md, paddingVertical: space.sm,
    fontSize: typography.copy, outlineWidth: 0 },
  multiline: { minHeight: 100, textAlignVertical: 'top' },
  fieldError: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  visibility: { padding: space.md, minHeight: 48, justifyContent: 'center' },
  strength: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  meter: { flex: 1, flexDirection: 'row', gap: space.xs },
  meterSegment: { height: 4, flex: 1, borderRadius: 4, backgroundColor: colors.line },
  meterFilled: { backgroundColor: colors.primary },
  button: { minHeight: 50, borderRadius: radius.control, borderWidth: 2, paddingHorizontal: space.md,
    alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.primary, borderColor: colors.primary },
  primaryHover: { backgroundColor: colors.hover, borderColor: colors.hover },
  secondaryButton: { backgroundColor: colors.paper, borderColor: colors.line },
  secondaryHover: { backgroundColor: colors.tint },
  buttonFocus: { borderColor: colors.highlight },
  buttonLabel: { color: colors.dark, fontWeight: '800', fontSize: typography.copy },
  buttonLabelLight: { color: colors.paper },
  link: { color: colors.primary, fontWeight: '700', fontSize: typography.small, textDecorationLine: 'underline' },
  errorBox: { color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: radius.control,
    padding: space.md, lineHeight: 21 },
  successBox: { color: colors.dark, backgroundColor: colors.tint, borderRadius: radius.control,
    padding: space.md, lineHeight: 21 },
  loading: { flex: 1, minHeight: 200, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.control, padding: space.md, gap: space.sm },
  avatar: { width: 64, height: 64, borderRadius: radius.round, backgroundColor: colors.tint,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarInitials: { color: colors.primary, fontWeight: '800', fontSize: 23 },
})
