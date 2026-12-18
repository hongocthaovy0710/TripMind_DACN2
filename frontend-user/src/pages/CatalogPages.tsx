import { Text } from '../components/Typography'
import { useLocalSearchParams, usePathname } from 'expo-router'
import { ExternalLink } from 'lucide-react-native'
import { useCallback, useState, type ReactNode } from 'react'
import { Linking, StyleSheet, View, useWindowDimensions } from 'react-native'
import { AppIcon, Control, ResponsiveContainer } from '../components/TripUI'
import { CatalogMessage, EditorialHeading, EditorialLink, EditorialPhoto, TemplateStory } from '../features/catalog/EditorialUI'
import { catalogPhotos } from '../features/catalog/catalogPhotos'
import { useCatalogResource } from '../features/catalog/useCatalogResource'
import { tripTemplateService } from '../services/catalog'
import { editorial, space } from '../theme'
import { useSession } from '../features/auth/useSession'
import { loginLink } from '../navigation/routes'

function PageLayout({ title, children }: { title: string; children: ReactNode }) {
  return <ResponsiveContainer style={styles.page}>
    <EditorialHeading title={title} />
    {children}
  </ResponsiveContainer>
}

function StoryGrid<T>({ items, render }: { items: T[]; render: (item: T) => ReactNode }) {
  const { width } = useWindowDimensions()
  return <View style={styles.grid}>
    {items.map((item, index) => <View key={index} style={[styles.gridCell, { flexBasis: width >= 1080 ? '30%' : width >= 600 ? '45%' : '100%' }]}>
      {render(item)}
    </View>)}
  </View>
}

function Pagination({ page, pages, change }: { page: number; pages: number; change: (page: number) => void }) {
  if (pages <= 1) return null
  return <View style={styles.pagination}>
    {page > 0 && <Control accessibilityRole="button" onPress={() => change(page - 1)} style={styles.pageButton}>
      <Text style={styles.copy}>Trang trước</Text></Control>}
    <Text accessibilityLiveRegion="polite" style={styles.copy}>Trang {page + 1} / {pages}</Text>
    {page + 1 < pages && <Control accessibilityRole="button" onPress={() => change(page + 1)} style={styles.pageButton}>
      <Text style={styles.copy}>Trang sau</Text></Control>}
  </View>
}

export function TemplatesPage() {
  const [page, setPage] = useState(0)
  const result = useCatalogResource(useCallback((signal: AbortSignal) => tripTemplateService.list(page, signal), [page]))
  return <PageLayout title="Lịch trình du lịch">
    {result.status === 'loading' && <CatalogMessage message="Đang tải lịch trình…" loading />}
    {result.status === 'error' && <CatalogMessage message={result.message} retry={result.retry} />}
    {result.status === 'ready' && (result.data.items.length
      ? <><StoryGrid items={result.data.items} render={template => <TemplateStory template={template} />} />
        <Pagination page={page} pages={result.data.totalPages} change={setPage} /></>
      : <CatalogMessage message="Chưa có lịch trình mẫu được công bố." />)}
    <EditorialLink href="/photo-credits" label="Nguồn ảnh" />
  </PageLayout>
}

export function TemplateDetailPage() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const { status } = useSession()
  const pathname = usePathname()
  const result = useCatalogResource(useCallback((signal: AbortSignal) => tripTemplateService.detail(slug, signal), [slug]))
  if (result.status === 'loading') return <PageLayout title="Lịch trình"><CatalogMessage message="Đang tải lịch trình…" loading /></PageLayout>
  if (result.status === 'error') return <PageLayout title="Lịch trình">
    <CatalogMessage message={result.message} retry={result.missing ? undefined : result.retry} />
    <EditorialLink href="/itinerary-templates" label="Xem các lịch trình khác" />
  </PageLayout>
  const { template, days } = result.data
  return <PageLayout title={template.title}>
    <EditorialLink href={status === 'authenticated' ? { pathname: '/trips/create', params: { template: template.id } }
      : loginLink(pathname)} label="Sử dụng lịch trình này" filled />
    <Text style={styles.copy}>{template.region}{template.dayCount > 0 ? ` · ${template.dayCount} ngày` : ''}</Text>
    <EditorialPhoto url={template.coverUrl} height={330} featured />
    {!!template.description && <Text style={styles.copy}>{template.description}</Text>}
    {days.length ? days.map(day => <View key={day.id} style={styles.day}>
      <Text accessibilityRole="header" style={styles.dayTitle}>Ngày {day.dayNumber}{day.title ? ` · ${day.title}` : ''}</Text>
      {day.activities.length ? day.activities.map(activity => <View key={activity.id} style={styles.activity}>
        {!!activity.startsAt && <Text style={styles.copy}>{activity.startsAt.slice(0, 5)}{activity.endsAt ? ` – ${activity.endsAt.slice(0, 5)}` : ''}</Text>}
        <Text style={styles.activityTitle}>{activity.title}</Text>
        {!!activity.notes && <Text style={styles.copy}>{activity.notes}</Text>}
        {!!activity.placeId && <>
          <EditorialLink href={{ pathname: '/destinations/[slug]', params: { slug: activity.placeId } }} label="Xem địa điểm" />
          <FavoriteButton place={{ placeId: activity.placeId }} name={activity.title} labeled />
        </>}
      </View>) : <Text style={styles.copy}>Chưa có hoạt động cho ngày này.</Text>}
    </View>) : <CatalogMessage message="Lịch trình chưa có hoạt động chi tiết." />}
    <EditorialLink href="/itinerary-templates" label="Xem các lịch trình khác" />
    <EditorialLink href="/photo-credits" label="Nguồn ảnh" />
  </PageLayout>
}

export function PhotoCreditsPage() {
  return <PageLayout title="Nguồn ảnh">
    <Text style={styles.copy}>Ảnh hero là minh họa AI lấy cảm hứng từ Hà Giang. Ảnh danh mục bên dưới là ảnh chụp từ Wikimedia Commons, được tối ưu dung lượng và có thể được cắt khung khi hiển thị.</Text>
    {Object.values(catalogPhotos).map(photo => <View style={styles.day} key={photo.source}>
      <Control accessibilityRole="link" accessibilityLabel={`Nguồn ảnh ${photo.title}`} style={styles.sourceButton}
        onPress={() => { void Linking.openURL(photo.source).catch(() => undefined) }}>
        <Text style={styles.activityTitle}>{photo.title} · {photo.author}</Text>
        <AppIcon icon={ExternalLink} size={17} />
      </Control>
      <Control accessibilityRole="link" style={styles.sourceButton}
        onPress={() => { void Linking.openURL(photo.license).catch(() => undefined) }}>
        <Text style={styles.copy}>Xem giấy phép Creative Commons</Text>
      </Control>
    </View>)}
  </PageLayout>
}

const styles = StyleSheet.create({
  page: { paddingVertical: space.xl, gap: space.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  gridCell: { flexGrow: 1, minWidth: 0 },
  copy: { color: editorial.ink, fontSize: 16, lineHeight: 25, maxWidth: 850 },
  day: { gap: space.sm, borderTopWidth: 1, borderColor: editorial.sage, paddingTop: space.md },
  dayTitle: { color: editorial.forest, fontSize: 24, fontWeight: '700' },
  activity: { borderLeftWidth: 1, borderLeftColor: editorial.sage, paddingStart: space.md, paddingVertical: space.sm, gap: space.xs },
  activityTitle: { color: editorial.forest, fontWeight: '700', fontSize: 17, flexShrink: 1 },
  pagination: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  pageButton: { borderRadius: 30, borderWidth: 1, borderColor: editorial.sage, padding: space.sm },
  sourceButton: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
})
import { FavoriteButton } from '../features/catalog/Favorites'
