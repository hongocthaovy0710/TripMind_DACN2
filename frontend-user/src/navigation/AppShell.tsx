import { Text } from '../components/Typography'
import { Link, usePathname, useRouter } from 'expo-router'
import { ChevronDown, LogOut, Menu, Sparkles, X } from 'lucide-react-native'
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { ActionLink, AppIcon, AppLogo, ConfirmDialog, Control, IconButton, ResponsiveContainer, Toast } from '../components/TripUI'
import { Avatar } from '../features/auth/ui'
import { useSession } from '../features/auth/useSession'
import { authService, errorMessage } from '../services/auth'
import { breakpoints, colors, editorial, fontWeight, homeTabHeight, layers, radius, shadow, space } from '../theme'
import { accountLinks, isActiveRoute, mobileTabs, primaryLinks } from './routes'

const footerGroups = [
  { title: 'Khám phá', links: [['/explore', 'Điểm đến'], ['/itinerary-templates', 'Lịch trình mẫu'], ['/ai-planner', 'Lập kế hoạch du lịch'], ['/weather', 'Thời tiết']] },
  { title: 'TripMind', links: [['/about', 'Giới thiệu dự án'], ['/support', 'Hỗ trợ'], ['/contact', 'Liên hệ']] },
  { title: 'Thông tin sử dụng', links: [['/terms', 'Điều khoản sử dụng'], ['/privacy', 'Chính sách quyền riêng tư'], ['/photo-credits', 'Nguồn ảnh']] },
] as const

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { width } = useWindowDimensions()
  const { top } = useSafeAreaInsets()
  const desktop = Platform.OS === 'web' && width >= breakpoints.desktop
  const home = pathname === '/'
  const { profile, status } = useSession()
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null)
  const [menu, setMenu] = useState<'account' | 'mobile' | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [overHero, setOverHero] = useState(true)
  const glassHeader = home && overHero && !menu
  const authReady = status !== 'loading'
  const closeMenu = () => setMenu(null)

  useEffect(() => {
    setMenu(null)
    setOverHero(true)
    scroller.current?.scrollTo({ y: 0, animated: false })
  }, [pathname])
  useEffect(() => { setMenu(null) }, [desktop])
  useEffect(() => {
    if (Platform.OS !== 'web' || !menu) return
    const handleEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(null) }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [menu])

  const signOut = async () => {
    setBusy(true)
    try {
      await authService.logout()
      router.replace('/')
    } catch (error) {
      setNotice(errorMessage(error))
    } finally {
      setConfirm(false)
      setBusy(false)
    }
  }

  const logoutItem = <Control accessibilityRole="button" onPress={() => { closeMenu(); setConfirm(true) }} style={styles.menuLink}>
    <AppIcon icon={LogOut} size={18} /><Text style={styles.navLabel}>Đăng xuất</Text>
  </Control>

  return <SafeAreaView style={styles.screen} edges={home ? ['left', 'right'] : ['top', 'left', 'right']}>
    <View testID="tripmind-header" style={[styles.header, home && styles.homeHeader, home && { paddingTop: top },
      home && overHero && !menu && styles.transparentHeader]}>
      <ResponsiveContainer>
        <View style={styles.headerRow}>
          <AppLogo light={glassHeader} />
          {desktop && <View style={styles.nav} accessibilityRole="navigation" accessibilityLabel="Điều hướng chính">
            {primaryLinks.map(({ route, title }) => {
              const active = isActiveRoute(pathname, route)
              return <Link key={route} href={route} asChild>
                <Control accessibilityRole="link" aria-current={active ? 'page' : undefined}
                  style={StyleSheet.flatten([styles.navLink, active && (glassHeader ? styles.selectedOnDark : styles.selected)])}>
                  <Text style={[styles.navLabel, glassHeader && styles.navLabelOnDark]}>{title}</Text>
                </Control>
              </Link>
            })}
          </View>}
          {desktop ? <View style={styles.headerActions}>
            <ActionLink href="/ai-planner" label="Lập lịch trình AI" icon={Sparkles} />
            {profile
              ? <Control accessibilityRole="button" accessibilityLabel={`Tài khoản: ${profile.displayName}`}
                accessibilityState={{ expanded: menu === 'account' }} style={styles.account}
                onPress={() => setMenu(menu === 'account' ? null : 'account')}>
                <Avatar name={profile.displayName} url={profile.avatarUrl} size={31} />
                <Text numberOfLines={1} style={[styles.accountName, glassHeader && styles.navLabelOnDark]}>{profile.displayName}</Text>
                <AppIcon icon={ChevronDown} size={16} color={glassHeader ? colors.paper : colors.primary} />
              </Control>
              : authReady && <><ActionLink href="/login" label="Đăng nhập" variant={glassHeader ? 'outline' : 'light'} />
                <ActionLink href="/register" label="Đăng ký" variant={glassHeader ? 'outline' : 'quiet'} /></>}
          </View> : <View style={styles.headerActions}>
            {profile && <Link href="/profile" asChild><Control accessibilityRole="link" accessibilityLabel={`Tài khoản: ${profile.displayName}`} style={styles.account}>
              <Avatar name={profile.displayName} url={profile.avatarUrl} size={30} />
              <Text numberOfLines={1} style={[styles.accountNameCompact, glassHeader && styles.navLabelOnDark]}>{profile.displayName}</Text>
            </Control></Link>}
            <IconButton icon={menu === 'mobile' ? X : Menu} label={menu === 'mobile' ? 'Đóng menu' : 'Mở menu'}
              expanded={menu === 'mobile'} onPress={() => setMenu(menu === 'mobile' ? null : 'mobile')} />
          </View>}
        </View>
        {desktop && menu === 'account' && profile && <View style={styles.dropdown}>
          <Text numberOfLines={1} style={styles.accountEmail}>{profile.email}</Text>
          {accountLinks.map(({ route, title, icon }) => <MenuLink key={route} route={route} title={title} icon={icon} close={closeMenu} />)}
          {logoutItem}
        </View>}
        {!desktop && menu === 'mobile' && <ScrollView style={styles.compactMenu} keyboardShouldPersistTaps="handled">
          <View style={styles.compactGrid}>
            <MenuLink {...primaryLinks[3]} close={closeMenu} />
            <MenuLink route="/support" title="Hỗ trợ" icon={Menu} close={closeMenu} />
            {profile && accountLinks.filter(({ route }) => route !== '/trips').map(item => <MenuLink key={item.route} {...item} close={closeMenu} />)}
            {profile ? logoutItem : authReady && <View style={styles.compactActions}>
              <ActionLink href="/login" label="Đăng nhập" />
              <ActionLink href="/register" label="Đăng ký" variant="quiet" />
            </View>}
          </View>
        </ScrollView>}
      </ResponsiveContainer>
    </View>
    <ScrollView ref={scroller} style={styles.scroll} contentContainerStyle={styles.scrollContent}
      onScroll={home ? event => setOverHero(event.nativeEvent.contentOffset.y < 96) : undefined}
      scrollEventThrottle={48}
      keyboardShouldPersistTaps="handled" onScrollBeginDrag={closeMenu}>
      <View style={styles.content} onTouchStart={menu ? closeMenu : undefined}>{children}</View>
      {Platform.OS === 'web' && <Footer wide={width >= breakpoints.tablet} />}
    </ScrollView>
    {!desktop && <SafeAreaView edges={['bottom']} style={styles.tabsSurface}>
      <View style={styles.tabs} accessibilityRole={Platform.OS === 'web' ? 'navigation' : 'tablist'} accessibilityLabel="Điều hướng di động">
        {mobileTabs.map(({ route, title, icon }) => {
          const active = isActiveRoute(pathname, route) || (route === '/profile' && ['/favorites', '/travel-history', '/settings'].includes(pathname))
          const ai = route === '/ai-planner'
          return <Link key={route} href={route} asChild>
            <Control accessibilityRole={Platform.OS === 'web' ? 'link' : 'tab'}
              aria-current={Platform.OS === 'web' && active ? 'page' : undefined}
              accessibilityState={Platform.OS === 'web' ? undefined : { selected: active }}
              style={StyleSheet.flatten([styles.tab, active && styles.selected])}>
              <View style={ai && styles.aiTab}><AppIcon icon={icon} size={19} color={ai ? colors.paper : colors.primary} /></View>
              <Text style={[styles.tabLabel, active && styles.activeTabLabel]}>{title}</Text>
            </Control>
          </Link>
        })}
      </View>
    </SafeAreaView>}
    <ConfirmDialog visible={confirm} busy={busy} onClose={() => setConfirm(false)} onConfirm={() => { void signOut() }} />
    {!!notice && <Toast message={notice} onDismiss={() => setNotice('')} />}
  </SafeAreaView>
}

function MenuLink({ route, title, icon, close }: {
  route: React.ComponentProps<typeof Link>['href']; title: string; icon: typeof Menu; close: () => void
}) {
  return <Link href={route} asChild>
    <Control accessibilityRole="link" onPress={close} style={styles.menuLink}>
      <AppIcon icon={icon} size={18} /><Text style={styles.navLabel}>{title}</Text>
    </Control>
  </Link>
}

function Footer({ wide }: { wide: boolean }) {
  return <View style={styles.footer} accessibilityRole="summary">
    <ResponsiveContainer style={styles.footerInner}>
      <View style={[styles.footerTop, wide && styles.footerWide]}>
        <View style={styles.footerBrand}>
          <AppLogo inverse />
          <Text style={styles.footerSlogan}>Mỗi chuyến đi bắt đầu từ đây.</Text>
          <Text style={styles.footerCopy}>TripMind hỗ trợ lập kế hoạch du lịch. Sản phẩm thuộc đồ án chuyên ngành 2.</Text>
        </View>
        <View style={styles.footerGroups}>
          {footerGroups.map(group => <View key={group.title} style={styles.footerGroup}>
            <Text accessibilityRole="header" style={styles.footerTitle}>{group.title}</Text>
            {group.links.map(([href, label]) => <Link key={href} href={href} asChild>
              <Control accessibilityRole="link" style={styles.footerLink} hoveredStyle={styles.footerHover}>
                <Text style={styles.footerCopy}>{label}</Text>
              </Control>
            </Link>)}
          </View>)}
        </View>
      </View>
      <Text style={styles.copyright}>© {new Date().getFullYear()} TripMind</Text>
    </ResponsiveContainer>
  </View>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { backgroundColor: colors.paper, borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth, zIndex: layers.menu },
  homeHeader: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: editorial.ivory },
  transparentHeader: { backgroundColor: 'transparent', borderBottomColor: 'transparent' },
  headerRow: { minHeight: 71, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexShrink: 1 },
  nav: { flexDirection: 'row', gap: space.xs, alignItems: 'center' },
  navLink: { paddingHorizontal: space.sm, paddingVertical: space.sm, minHeight: 44, justifyContent: 'center', borderRadius: radius.control },
  navLabel: { fontSize: 14, color: colors.dark, fontWeight: fontWeight.semibold, flexShrink: 1 },
  navLabelOnDark: { color: colors.paper },
  selected: { backgroundColor: colors.tint },
  selectedOnDark: { backgroundColor: '#FFFFFF24' },
  account: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.control, padding: space.xs, gap: space.xs, flexShrink: 1 },
  accountName: { maxWidth: 114, color: colors.dark, fontWeight: fontWeight.bold, fontSize: 13 },
  accountNameCompact: { maxWidth: 92, flexShrink: 1, color: colors.dark, fontWeight: fontWeight.bold, fontSize: 13 },
  accountEmail: { color: colors.secondary, fontSize: 13, padding: space.sm },
  dropdown: { position: 'absolute', right: space.xl, top: 65, width: 250, padding: space.xs,
    backgroundColor: colors.paper, borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, ...shadow },
  menuLink: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm,
    minHeight: 44, borderRadius: radius.control },
  compactMenu: { maxHeight: 280, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  compactGrid: { paddingVertical: space.xs },
  compactActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, padding: space.sm },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { flexGrow: 1 },
  tabsSurface: { backgroundColor: colors.paper, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  tabs: { flexDirection: 'row', paddingHorizontal: space.xs, paddingVertical: space.xs, width: '100%', maxWidth: 580, alignSelf: 'center', minHeight: homeTabHeight },
  tab: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 2,
    paddingVertical: 4, minHeight: 55, borderRadius: radius.control },
  aiTab: { backgroundColor: colors.primary, paddingVertical: 4, paddingHorizontal: space.sm, borderRadius: radius.round },
  tabLabel: { textAlign: 'center', color: colors.secondary, fontSize: 11, fontWeight: fontWeight.semibold },
  activeTabLabel: { color: colors.dark, fontWeight: fontWeight.heavy },
  footer: { backgroundColor: colors.footerInk },
  footerInner: { paddingTop: space.xl },
  footerTop: { gap: space.xl },
  footerWide: { flexDirection: 'row', justifyContent: 'space-between' },
  footerBrand: { maxWidth: 300, alignItems: 'flex-start', gap: space.xs },
  footerSlogan: { color: colors.paper, fontSize: 19, fontWeight: fontWeight.bold },
  footerCopy: { color: colors.softWhite, lineHeight: 20, fontSize: 14 },
  footerGroups: { flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1, gap: space.lg },
  footerGroup: { minWidth: 145, gap: 3, alignItems: 'flex-start' },
  footerTitle: { color: colors.highlight, fontWeight: fontWeight.bold, marginBottom: space.xs },
  footerLink: { paddingVertical: space.xs, borderRadius: 4 },
  footerHover: { backgroundColor: colors.landscape },
  copyright: { color: colors.softWhite, fontSize: 13, borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.mid, paddingVertical: space.md, marginTop: space.lg },
})
