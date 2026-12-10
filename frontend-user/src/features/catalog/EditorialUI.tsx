import { Text } from '../../components/Typography'
import { Image, type ImageSource } from 'expo-image'
import { Link, type Href } from 'expo-router'
import { ArrowRight, ArrowUpRight, ImageOff, MapPinned } from 'lucide-react-native'
import { useState, type ReactNode } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import { AppIcon, Control } from '../../components/TripUI'
import type { Place, Template } from '../../services/catalog'
import { editorial, fontWeight, space } from '../../theme'
import { catalogPhotos } from './catalogPhotos'

export function EditorialLink({ href, label, filled = false, light = false }: {
  href: Href; label: string; filled?: boolean; light?: boolean
}) {
  const ink = filled || light ? editorial.ivory : editorial.forest
  return <Link href={href} asChild>
    <Control accessibilityRole="link" style={StyleSheet.flatten([styles.cta, filled && styles.filled])}
      hoveredStyle={filled ? styles.filledHover : light ? styles.lightHover : styles.hover}>
      <Text style={[styles.ctaLabel, { color: ink }]}>{label}</Text>
      <AppIcon icon={filled ? ArrowRight : ArrowUpRight} size={17} color={ink} />
    </Control>
  </Link>
}

export function EditorialHeading({ title, children }: { title: string; children?: ReactNode }) {
  const { width } = useWindowDimensions()
  return <View style={styles.sectionHead}>
    <Text accessibilityRole="header" style={[styles.title,{ fontSize: Math.min(58, Math.max(34, width * 0.042)) }]}>{title}</Text>
    {children}
  </View>
}

export function EditorialPhoto({ url, alt, height, featured }: { url: string | null; alt?: string | null; height: number; featured?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null)
  const asset = url ? catalogPhotos[url]?.asset : undefined
  const source: ImageSource | number | undefined = asset ?? (url?.startsWith('https://') ? { uri: url } : undefined)
  return <View style={[styles.photo, { height }]}>
    {source && url !== failed
      ? <Image source={source} accessibilityLabel={alt ?? undefined} accessible={!!alt} contentFit="cover"
          style={StyleSheet.absoluteFill} priority={featured ? 'normal' : 'low'} onError={() => setFailed(url)} recyclingKey={url ?? undefined} />
      : <AppIcon icon={ImageOff} color={editorial.forest} size={30} />}
  </View>
}

export function PlaceStory({ place, height = 240, priority = false }: { place: Place; height?: number; priority?: boolean }) {
  return <View style={styles.story}>
    <Link href={{ pathname: '/destinations/[slug]', params: { slug: place.slug } }} asChild>
      <Control accessibilityRole="link" accessibilityLabel={`Xem ${place.name}`} style={styles.storyLink} hoveredStyle={styles.hover}>
        <EditorialPhoto url={place.imageUrl} alt={place.imageAlt} height={height} featured={priority} />
        <View style={styles.storyBody}>
          <Text style={styles.meta}>{place.region} · {place.category}</Text>
          <View style={styles.storyRow}>
            <Text style={styles.storyTitle}>{place.name}</Text>
            <AppIcon icon={ArrowUpRight} size={19} color={editorial.forest} />
          </View>
          {!!(place.seasonalNote || place.description) && <Text numberOfLines={place.seasonalNote ? undefined : 2} style={styles.copy}>
            {place.seasonalNote || place.description}
          </Text>}
        </View>
      </Control>
    </Link>
  </View>
}

export function TemplateStory({ template, photograph = true, coverHeight = 220 }: {
  template: Template
  photograph?: boolean
  coverHeight?: number
}) {
  return <Link href={{ pathname: '/itinerary-templates/[slug]', params: { slug: template.slug } }} asChild>
    <Control accessibilityRole="link" accessibilityLabel={`Xem lịch trình ${template.title}`}
      style={photograph ? styles.storyLink : styles.templateLine} hoveredStyle={styles.hover}>
      {photograph && <EditorialPhoto url={template.coverUrl} height={coverHeight} />}
      <View style={styles.storyBody}>
        <Text style={styles.meta}>{template.region}{template.dayCount > 0 ? ` · ${template.dayCount} ngày` : ''}</Text>
        <View style={styles.storyRow}>
          <Text style={styles.storyTitle}>{template.title}</Text>
          <AppIcon icon={ArrowUpRight} size={19} color={editorial.forest} />
        </View>
        {!!template.description && <Text numberOfLines={2} style={styles.copy}>{template.description}</Text>}
      </View>
    </Control>
  </Link>
}

export function CatalogMessage({ message, loading = false, retry }: { message: string; loading?: boolean; retry?: () => void }) {
  return <View accessibilityLiveRegion="polite" style={styles.status} accessibilityState={{ busy: loading }}>
    {loading ? <View style={styles.skeleton} /> : <AppIcon icon={MapPinned} size={19} />}
    <Text style={[styles.copy, styles.message]}>{message}</Text>
    {retry && <Control accessibilityRole="button" onPress={retry} style={styles.retry} hoveredStyle={styles.hover}>
      <Text style={styles.meta}>Thử lại</Text>
    </Control>}
  </View>
}

const styles = StyleSheet.create({
  cta: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: space.sm, borderRadius: 100,
    paddingHorizontal: 19, justifyContent: 'center', alignSelf: 'flex-start' },
  ctaLabel: { fontWeight: fontWeight.bold, fontSize: 14 },
  filled: { backgroundColor: editorial.forest },
  filledHover: { backgroundColor: editorial.green },
  hover: { backgroundColor: editorial.sand },
  lightHover: { backgroundColor: editorial.green },
  title: { color: editorial.forest, fontWeight: fontWeight.heavy, letterSpacing: -1.05, flexShrink: 1 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: space.sm },
  photo: { backgroundColor: editorial.sand, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderRadius: 3 },
  story: { gap: space.sm, minWidth: 0 },
  storyLink: { gap: space.xs, borderRadius: 4, overflow: 'hidden' },
  storyRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm, alignItems: 'center' },
  storyBody: { gap: space.xs, padding: space.sm, minWidth: 0, flex: 1 },
  storyTitle: { fontSize: 24, color: editorial.forest, fontWeight: fontWeight.heavy, flexShrink: 1 },
  copy: { color: editorial.ink, fontSize: 15, lineHeight: 23 },
  meta: { color: editorial.green, fontWeight: fontWeight.bold, fontSize: 12, letterSpacing: 0.3 },
  templateLine: { paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: editorial.sage },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 65, paddingVertical: space.sm },
  message: { flex: 1 },
  retry: { borderColor: editorial.sage, borderWidth: 1, minHeight: 44, paddingHorizontal: space.md, borderRadius: 100, justifyContent: 'center' },
  skeleton: { width: 24, height: 18, borderRadius: 4, backgroundColor: editorial.sage },
})
