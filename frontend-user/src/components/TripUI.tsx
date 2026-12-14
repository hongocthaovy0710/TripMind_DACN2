import { Text, TextInput } from './Typography'
import { Link, type Href } from 'expo-router'
import { ArrowUpRight, Compass, Search, X, type LucideIcon } from 'lucide-react-native'
import { useState, type ReactNode } from 'react'
import { Keyboard, Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions,
  type PressableProps, type StyleProp, type ViewStyle } from 'react-native'
import { AppButton, TextLink } from '../features/auth/ui'
import { breakpoints, colors, fontWeight, layers, motion, radius, shadow, space } from '../theme'

export function ResponsiveContainer({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { width } = useWindowDimensions()
  const gutter = width < 480 ? 16 : width < breakpoints.tablet ? 20 : width < breakpoints.desktop ? 24
    : width < 1440 ? 32 : width < 1920 ? 48 : 64
  return <View style={[styles.container, { paddingHorizontal: gutter }, style]}>{children}</View>
}

export function AppIcon({ icon: Icon, color = colors.primary, size = 21 }: { icon: LucideIcon; color?: string; size?: number }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Icon color={color} size={size} strokeWidth={1.8} />
  </View>
}

type ControlProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; hoveredStyle?: StyleProp<ViewStyle> }

export function Control({ style, hoveredStyle, onFocus, onBlur, onHoverIn, onHoverOut, ...props }: ControlProps) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const webTransition = Platform.OS === 'web'
    ? { transition: `background-color ${motion.quick}ms ease, transform ${motion.quick}ms ease, box-shadow ${motion.quick}ms ease, border-color ${motion.quick}ms ease` }
    : undefined
  return <Pressable
    {...props}
    onHoverIn={event => { setHovered(true); onHoverIn?.(event) }}
    onHoverOut={event => { setHovered(false); onHoverOut?.(event) }}
    onFocus={event => { setFocused(true); onFocus?.(event) }}
    onBlur={event => { setFocused(false); onBlur?.(event) }}
    style={({ pressed }) => [webTransition as ViewStyle | undefined, style, (hovered || pressed) && (hoveredStyle ?? styles.hovered), focused && styles.focused]}
  />
}

export function IconButton({ icon, label, onPress, expanded }: {
  icon: LucideIcon; label: string; onPress: () => void; expanded?: boolean
}) {
  return <Control accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded }}
    onPress={onPress} style={styles.iconButton}>
    <AppIcon icon={icon} />
  </Control>
}

export function AppLogo({ inverse = false, light = false }: { inverse?: boolean; light?: boolean }) {
  return <Link href="/" asChild>
    <Control accessibilityRole="link" accessibilityLabel="TripMind · Trang chủ" style={styles.logo}
      hoveredStyle={inverse || light ? styles.logoHoverInverse : styles.hovered}>
      <View style={[styles.mark, (inverse || light) && styles.markInverse]}>
        <AppIcon icon={Compass} color={inverse || light ? colors.dark : colors.paper} size={22} />
      </View>
      <Text style={[styles.logotype, (inverse || light) && styles.textInverse]}>TripMind</Text>
    </Control>
  </Link>
}

export function ActionLink({ href, label, icon, variant = 'primary' }: {
  href: Href; label: string; icon?: LucideIcon; variant?: 'primary' | 'light' | 'outline' | 'quiet'
}) {
  const ink = variant === 'primary' || variant === 'outline' ? colors.paper : colors.dark
  const hovered = { primary: styles.primaryHover, light: styles.lightHover, outline: styles.outlineHover, quiet: styles.quietHover }
  return <Link href={href} asChild>
    <Control accessibilityRole="link" style={StyleSheet.flatten([styles.action, styles[variant]])} hoveredStyle={hovered[variant]}>
      {icon && <AppIcon icon={icon} color={ink} size={17} />}
      <Text style={[styles.actionText, { color: ink }]}>{label}</Text>
    </Control>
  </Link>
}

export function ShortcutLink({ href, label, icon }: { href: Href; label: string; icon: LucideIcon }) {
  return <Link href={href} asChild>
    <Control accessibilityRole="link" style={styles.shortcut}>
      <View style={styles.shortcutIcon}><AppIcon icon={icon} size={22} /></View>
      <Text style={styles.shortcutLabel}>{label}</Text>
    </Control>
  </Link>
}

export function SectionHeader({ title, description, href, linkLabel }: {
  title: string; description?: string; href?: Href; linkLabel?: string
}) {
  return <View style={styles.sectionHeader}>
    <View style={styles.sectionCopy}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      {description && <Text style={styles.copy}>{description}</Text>}
    </View>
    {href && linkLabel && <ActionLink href={href} label={linkLabel} icon={ArrowUpRight} variant="quiet" />}
  </View>
}

export function SearchBar({ initialValue = '', onSearch, compact = false }: {
  initialValue?: string; onSearch: (term: string) => void; compact?: boolean
}) {
  const [term, setTerm] = useState(initialValue)
  const [focused, setFocused] = useState(false)
  const submit = () => { Keyboard.dismiss(); onSearch(term.trim()) }

  return <View style={[styles.search, focused && styles.searchFocus, compact && styles.compactSearch]}>
    <AppIcon icon={Search} size={20} />
    <TextInput accessibilityLabel="Tìm điểm đến" autoCorrect={false} returnKeyType="search" enterKeyHint="search"
      value={term} maxLength={120} onChangeText={setTerm} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      onSubmitEditing={submit} placeholder="Bạn muốn đi đâu?" placeholderTextColor={colors.secondary} style={styles.searchInput} />
    {!!term && <IconButton icon={X} label="Xóa từ khóa" onPress={() => setTerm('')} />}
    <Control accessibilityRole="button" onPress={submit} style={styles.searchSubmit} hoveredStyle={styles.primaryHover}>
      <Text style={styles.searchLabel}>Tìm kiếm</Text>
    </Control>
  </View>
}

export function Badge({ children }: { children: ReactNode }) {
  return <View style={styles.badge}><Text style={styles.badgeText}>{children}</Text></View>
}

export function EmptyState({ icon, title, detail, href, action, tonal = false }: {
  icon: LucideIcon; title: string; detail: string; href?: Href; action?: string; tonal?: boolean
}) {
  return <View style={[styles.empty, tonal && styles.emptyTonal]}>
    <View style={[styles.emptyIcon, tonal && styles.emptyIconWarm]}><AppIcon icon={icon} size={24} /></View>
    <Text accessibilityRole="header" style={styles.emptyTitle}>{title}</Text>
    <Text style={styles.copy}>{detail}</Text>
    {href && action && <TextLink href={href}>{action}</TextLink>}
  </View>
}

export function Skeleton({ label }: { label: string }) {
  return <ResponsiveContainer style={styles.skeletonPage}>
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }} style={styles.empty}>
      <View style={styles.skeletonTitle} />
      <View style={styles.skeletonLine} />
      <Text accessibilityLiveRegion="polite" style={styles.copy}>{label}…</Text>
    </View>
  </ResponsiveContainer>
}

export function ErrorState({ title, detail, retry, secondary }: {
  title: string; detail: string; retry: () => void; secondary: Href
}) {
  return <ResponsiveContainer style={styles.skeletonPage}>
    <View style={styles.empty}>
      <Text accessibilityRole="header" style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.copy}>{detail}</Text>
      <AppButton title="Thử lại" onPress={retry} />
      <TextLink href={secondary}>Đi đến đăng nhập</TextLink>
    </View>
  </ResponsiveContainer>
}

export function ConfirmDialog({ visible, busy, onClose, onConfirm }: {
  visible: boolean; busy: boolean; onClose: () => void; onConfirm: () => void
}) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={busy ? undefined : onClose}>
    <View style={styles.scrim}>
      <View accessibilityViewIsModal style={styles.dialog}>
        <Text accessibilityRole="header" style={styles.emptyTitle}>Đăng xuất khỏi TripMind?</Text>
        <Text style={styles.copy}>Bạn có thể đăng nhập lại để mở hồ sơ và chuyến đi của mình.</Text>
        <View style={styles.dialogActions}>
          <AppButton title="Hủy" variant="secondary" busy={busy} onPress={onClose} />
          <AppButton title="Đăng xuất" busy={busy} onPress={onConfirm} />
        </View>
      </View>
    </View>
  </Modal>
}

export function Toast({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.toast}>
    <Text style={styles.toastText}>{message}</Text>
    <IconButton icon={X} label="Đóng thông báo" onPress={onDismiss} />
  </View>
}

const styles = StyleSheet.create({
  container: { width: '100%', alignSelf: 'center' },
  hovered: { backgroundColor: colors.tint },
  focused: { outlineColor: colors.highlight, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
  logo: { alignItems: 'center', flexDirection: 'row', gap: space.sm, minHeight: 48, borderRadius: radius.control },
  mark: { height: 37, width: 37, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary },
  markInverse: { backgroundColor: colors.highlight },
  logotype: { fontSize: 23, fontWeight: fontWeight.heavy, letterSpacing: -1, color: colors.dark },
  textInverse: { color: colors.paper },
  logoHoverInverse: { backgroundColor: colors.landscape },
  action: { minHeight: 44, borderRadius: radius.control, alignSelf: 'flex-start', flexDirection: 'row',
    justifyContent: 'center', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md,
    paddingVertical: space.sm, borderWidth: 1, borderColor: 'transparent' },
  actionText: { fontSize: 14, fontWeight: fontWeight.bold, textAlign: 'center' },
  primary: { backgroundColor: colors.primary },
  primaryHover: { backgroundColor: colors.hover },
  light: { backgroundColor: colors.paper },
  lightHover: { backgroundColor: colors.tint },
  outline: { borderColor: colors.softWhite },
  outlineHover: { backgroundColor: colors.landscape },
  quiet: { borderColor: colors.line, backgroundColor: 'transparent' },
  quietHover: { backgroundColor: colors.tint },
  shortcut: { width: '100%', flex: 1, minHeight: 109, gap: space.sm, padding: space.sm,
    borderRadius: radius.control, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  shortcutIcon: { backgroundColor: colors.tint, padding: space.sm, borderRadius: radius.control },
  shortcutLabel: { color: colors.dark, fontSize: 14, fontWeight: fontWeight.bold, textAlign: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: space.md },
  sectionCopy: { flexGrow: 1, flexShrink: 1, gap: space.xs, minWidth: 190 },
  sectionTitle: { color: colors.dark, fontWeight: fontWeight.heavy, fontSize: 31, letterSpacing: -0.8 },
  copy: { color: colors.secondary, fontSize: 15, lineHeight: 23 },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, width: '100%', maxWidth: 610,
    padding: space.xs, paddingLeft: space.md, borderRadius: radius.control, backgroundColor: colors.paper,
    borderWidth: 1, borderColor: colors.line },
  searchFocus: { borderColor: colors.primary, outlineColor: colors.highlight, outlineWidth: 2, outlineStyle: 'solid' },
  compactSearch: { gap: space.xs, paddingLeft: space.sm },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, color: colors.text, fontSize: 16, outlineWidth: 0 },
  searchSubmit: { minHeight: 44, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primary, paddingHorizontal: space.sm, borderRadius: 9 },
  searchLabel: { fontSize: 13, fontWeight: fontWeight.bold, color: colors.paper },
  badge: { alignSelf: 'flex-start', paddingHorizontal: space.sm, paddingVertical: space.xs,
    backgroundColor: colors.tint, borderRadius: radius.round },
  badgeText: { fontWeight: fontWeight.bold, fontSize: 12, color: colors.dark },
  empty: { backgroundColor: colors.paper, borderColor: colors.line, borderWidth: 1,
    borderRadius: radius.card, padding: space.lg, gap: space.sm },
  emptyTonal: { backgroundColor: colors.cream },
  emptyIcon: { backgroundColor: colors.tint, width: 48, height: 48, borderRadius: radius.control,
    alignItems: 'center', justifyContent: 'center' },
  emptyIconWarm: { backgroundColor: colors.warmTint },
  emptyTitle: { fontSize: 19, fontWeight: fontWeight.heavy, lineHeight: 26, color: colors.dark },
  skeletonPage: { paddingVertical: space.xl },
  skeletonTitle: { backgroundColor: colors.tint, width: '38%', height: 24, borderRadius: 6 },
  skeletonLine: { backgroundColor: colors.tint, width: '70%', height: 12, borderRadius: 6 },
  scrim: { flex: 1, backgroundColor: '#102B2280', padding: space.lg, alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '100%', maxWidth: 440, borderRadius: radius.card, backgroundColor: colors.paper,
    padding: space.lg, gap: space.md, ...shadow },
  dialogActions: { flexDirection: 'row', gap: space.sm, justifyContent: 'flex-end', flexWrap: 'wrap' },
  toast: { position: 'absolute', bottom: space.lg, right: space.lg, left: space.lg,
    maxWidth: 440, alignSelf: 'center', zIndex: layers.notice, backgroundColor: colors.dangerBg,
    borderRadius: radius.control, borderWidth: 1, borderColor: colors.danger,
    paddingLeft: space.md, flexDirection: 'row', alignItems: 'center', ...shadow },
  toastText: { flex: 1, paddingVertical: space.sm, color: colors.danger, fontWeight: fontWeight.semibold },
})
