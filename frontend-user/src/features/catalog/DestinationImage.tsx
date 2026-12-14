import { Image, type ImageSource } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { useEffect, useMemo, useState } from 'react'
import { Linking, Platform, StyleSheet, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native'
import { Text } from '../../components/Typography'
import { catalogPhotos } from './catalogPhotos'
import { editorial } from '../../theme'

export type DestinationRef = {
  id?: string | number | null
  name?: string | null
  region?: string | null
  country?: string | null
  latitude?: number | null
  longitude?: number | null
}

type WikimediaPhoto = { uri: string; title: string; pageUrl: string; artist?: string; license?: string; licenseUrl?: string; regionalLabel?: string }
type CachedPhoto = { expiresAt: number; value: WikimediaPhoto | null }
type ImageCandidate = number | ImageSource

const travelIllustration = require('../../assets/trips-hero-generated.jpg')
const PHOTO_CACHE_NAMESPACE = 'v2'

const memoryCache = new Map<string, CachedPhoto>()
const pending = new Map<string, Promise<WikimediaPhoto | null>>()
let requestQueue = Promise.resolve()
let lastRequestAt = 0
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000
const NEGATIVE_CACHE_TTL = 6 * 60 * 60 * 1000

function clean(value?: string | null) {
  return (value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').trim()
}

function cacheKey(ref: DestinationRef) {
  return [ref.id, ref.name, ref.region, ref.country, ref.latitude?.toFixed(3), ref.longitude?.toFixed(3)]
    .map(value => clean(String(value ?? '')).replace(/[^a-z0-9.-]+/g, '-')).filter(Boolean).join(':')
}

function fromCatalog(ref: DestinationRef): { asset: number; title: string; source: string; author: string; license: string } | null {
  const terms = [ref.name, ref.region].map(clean).filter(Boolean)
  if (!terms.length) return null
  for (const [path, photo] of Object.entries(catalogPhotos)) {
    const title = clean(photo.title)
    const pathName = clean(path.split('/').pop()?.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' '))
    const candidates = [title, pathName].filter(Boolean)
    if (terms.some(term => candidates.some(candidate => candidate === term
      || (candidate.length >= 6 && term.includes(candidate))
      || (term.length >= 6 && candidate.includes(term))))) {
      return { asset: photo.asset, title: photo.title, source: photo.source, author: photo.author, license: photo.license }
    }
  }
  return null
}

function initialCandidate(url: string | null | undefined): ImageCandidate | null {
  if (!url) return null
  if (catalogPhotos[url]) return catalogPhotos[url].asset
  return url.startsWith('https://') ? { uri: url } : null
}

function storageRead(key: string): CachedPhoto | null {
  try {
    if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return null
    const value = localStorage.getItem(`tripmind:image:${PHOTO_CACHE_NAMESPACE}:` + key)
    return value ? JSON.parse(value) as CachedPhoto : null
  } catch { return null }
}

function remember(key: string, value: WikimediaPhoto | null) {
  const cached = { expiresAt: Date.now() + (value ? CACHE_TTL : NEGATIVE_CACHE_TTL), value }
  memoryCache.set(key, cached)
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined')
      localStorage.setItem(`tripmind:image:${PHOTO_CACHE_NAMESPACE}:` + key, JSON.stringify(cached))
  } catch { /* Browser storage may be disabled or full. */ }
}

async function fetchJson(url: URL): Promise<Record<string, any> | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } })
    if (!response.ok) return null
    return await response.json() as Record<string, any>
  } catch { return null }
  finally { clearTimeout(timeout) }
}

function politeLookup<T>(task: () => Promise<T>) {
  const result = requestQueue.then(async () => {
    const wait = Math.max(0, 900 - (Date.now() - lastRequestAt))
    if (wait) await new Promise(resolve => setTimeout(resolve, wait))
    lastRequestAt = Date.now()
    return task()
  })
  requestQueue = result.then(() => undefined, () => undefined)
  return result
}

function textFromHtml(value?: string) {
  return value?.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim().slice(0, 100) || undefined
}

function reusableLicense(value?: string) {
  const license = (value ?? '').toLowerCase()
  if (/\b(nc|nd)\b|non.?commercial|no.?derivative/.test(license)) return false
  return /cc\s*by|cc0|public domain|pdm|free art license/.test(license)
}

function pageList(data: Record<string, any> | null): Record<string, any>[] {
  const pages = data?.query?.pages
  if (Array.isArray(pages)) return pages as Record<string, any>[]
  return Object.values(pages ?? {}) as Record<string, any>[]
}

async function lookupCommonsPhoto(ref: DestinationRef): Promise<WikimediaPhoto | null> {
  const place = ref.name?.trim()
  const region = ref.region?.split(/[,·]/).map(value => value.trim()).filter(Boolean)[0]
  const country = ref.country?.trim()
  const queries = [...new Set([
    [place, region && clean(place) !== clean(region) ? region : undefined, country].filter(Boolean).join(' '),
    [region || place, country].filter(Boolean).join(' '),
  ].filter(Boolean))]

  for (const query of queries) {
    const search = new URL('https://commons.wikimedia.org/w/api.php')
    search.search = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'search',
      gsrsearch: query, gsrnamespace: '6', gsrlimit: '12', prop: 'imageinfo',
      iiprop: 'url|extmetadata', iiurlwidth: '1400',
    }).toString()
    const data = await fetchJson(search)
    for (const page of pageList(data)) {
      const info = page.imageinfo?.[0]
      const metadata = info?.extmetadata ?? {}
      const license = textFromHtml(metadata.LicenseShortName?.value)
      const uri = info?.thumburl ?? info?.url
      const mime = String(info?.thumbmime ?? info?.mime ?? '')
      if (!uri?.startsWith('https://') || !license || !reusableLicense(license)
        || (mime && !mime.startsWith('image/'))) continue
      return {
        uri,
        title: String(page.title ?? '').replace(/^File:/i, ''),
        pageUrl: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(String(page.title ?? '').replace(/ /g, '_'))}`,
        artist: textFromHtml(metadata.Artist?.value) ?? textFromHtml(metadata.Credit?.value),
        license,
        licenseUrl: metadata.LicenseUrl?.value,
      }
    }
  }
  return null
}

async function imageForWikipediaPage(page: Record<string, any>, regionalLabel?: string): Promise<WikimediaPhoto | null> {
  if (!page.pageimage || !page.thumbnail?.source) return null
  const imageInfo = new URL('https://en.wikipedia.org/w/api.php')
  imageInfo.search = new URLSearchParams({ action: 'query', format: 'json', origin: '*',
    titles: 'File:' + page.pageimage, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '1400' }).toString()
  const infoData = await fetchJson(imageInfo)
  const file = pageList(infoData)[0]
  const info = file?.imageinfo?.[0]
  const metadata = info?.extmetadata ?? {}
  const license = textFromHtml(metadata.LicenseShortName?.value)
  const uri = info?.thumburl ?? info?.url ?? page.thumbnail.source
  if (!uri?.startsWith('https://') || !license || !reusableLicense(license)) return null
  return {
    uri, title: page.title, pageUrl: info.descriptionurl ?? page.fullurl,
    artist: textFromHtml(metadata.Artist?.value), license,
    licenseUrl: metadata.LicenseUrl?.value, regionalLabel,
  }
}

async function lookupWikimedia(ref: DestinationRef): Promise<WikimediaPhoto | null> {
  const key = cacheKey(ref)
  const liveCache = memoryCache.get(key) ?? storageRead(key) ?? undefined
  if (liveCache && liveCache.expiresAt > Date.now()) { memoryCache.set(key, liveCache); return liveCache.value }
  const current = pending.get(key)
  if (current) return current
  const job = politeLookup(async () => {
    const terms = [ref.name, ref.region].map(value => value?.trim()).filter((value): value is string => !!value)
    if (!terms.length) return null
    const city = terms[0].split(/[,·]/)[0].trim()
    if (!city) return null
    const search = new URL('https://en.wikipedia.org/w/api.php')
    search.search = new URLSearchParams({
      action: 'query', format: 'json', origin: '*', redirects: '1', generator: 'search',
      gsrsearch: [city, ref.country].filter(Boolean).join(' '), gsrnamespace: '0', gsrlimit: '8',
      prop: 'pageimages|info|pageprops|coordinates', piprop: 'thumbnail', pithumbsize: '1400', inprop: 'url', colimit: '5',
    }).toString()
    const searchData = await fetchJson(search)
    const pages = Object.values(searchData?.query?.pages ?? {}) as Record<string, any>[]
    const normalizedCity = clean(city)
    const page = pages.find(item => {
      if (item.pageprops?.disambiguation || clean(item.title) !== normalizedCity || !item.thumbnail?.source || !item.pageimage) return false
      if (typeof ref.latitude !== 'number' || typeof ref.longitude !== 'number') return true
      const point = (item.coordinates ?? []).find((coordinate: { lat?: number; lon?: number }) =>
        typeof coordinate.lat === 'number' && typeof coordinate.lon === 'number')
      if (!point) return false
      const rad = (degrees: number) => degrees * Math.PI / 180
      const deltaLat = rad(point.lat - ref.latitude!)
      const deltaLon = rad(point.lon - ref.longitude!)
      const distance = 6371 * 2 * Math.asin(Math.sqrt(Math.sin(deltaLat / 2) ** 2
        + Math.cos(rad(ref.latitude!)) * Math.cos(rad(point.lat)) * Math.sin(deltaLon / 2) ** 2))
      return distance <= 100
    })
    if (page) {
      const exactPhoto = await imageForWikipediaPage(page)
      if (exactPhoto) return exactPhoto
    }

    // Search Commons directly when the destination has no usable Wikipedia article image.
    // This finds distinct, location-specific photos and returns the file's license and author.
    const commonsPhoto = await lookupCommonsPhoto(ref)
    if (commonsPhoto) return commonsPhoto

    let imagePage = page
    let regionalLabel: string | undefined
    const regionParts = ref.region?.split(/[,·]/).map(value => value.trim()).filter(Boolean) ?? []
    const country = ref.country?.trim() || (regionParts.length > 1 ? regionParts.at(-1) : undefined)
    if (!imagePage && country) {
      const countrySearch = new URL('https://en.wikipedia.org/w/api.php')
      countrySearch.search = new URLSearchParams({ action: 'query', format: 'json', origin: '*', redirects: '1',
        titles: country, prop: 'pageimages|info|pageprops', piprop: 'thumbnail', pithumbsize: '1400', inprop: 'url' }).toString()
      const countryData = await fetchJson(countrySearch)
      const countryPages = Object.values(countryData?.query?.pages ?? {}) as Record<string, any>[]
      imagePage = countryPages.find(item => clean(item.title) === clean(country) && !item.pageprops?.disambiguation
        && item.thumbnail?.source && item.pageimage)
      if (imagePage) regionalLabel = country
    }
    return imagePage ? imageForWikipediaPage(imagePage, regionalLabel) : null
  })
  pending.set(key, job)
  try {
    const result = await job
    remember(key, result)
    return result
  } finally { pending.delete(key) }
}

/** A single photo resolver for trip cards, trip heroes, AI previews and map fallbacks. */
export function DestinationImage({ destination, preferredUrl, alt, style, imageStyle, priority = false }: {
  destination: DestinationRef
  preferredUrl?: string | null
  alt?: string
  style?: StyleProp<ViewStyle>
  imageStyle?: StyleProp<ImageStyle>
  priority?: boolean
}) {
  const catalog = useMemo(() => preferredUrl && catalogPhotos[preferredUrl]
    ? catalogPhotos[preferredUrl] : fromCatalog(destination), [destination.name, destination.region, destination.country, preferredUrl])
  const preferred = useMemo(() => initialCandidate(preferredUrl), [preferredUrl])
  const catalogCandidate = catalog?.asset
  const [candidate, setCandidate] = useState<ImageCandidate | null>(preferred ?? catalogCandidate ?? null)
  const [remote, setRemote] = useState<WikimediaPhoto | null>(null)
  const [retried, setRetried] = useState(false)

  useEffect(() => {
    setCandidate(preferred ?? catalogCandidate ?? null)
    setRemote(null)
    setRetried(false)
    let current = true
    if (!preferred && !catalogCandidate) {
      void lookupWikimedia(destination).then(result => {
        if (!current) return
        setRemote(result)
        setCandidate(result ? { uri: result.uri } : null)
      })
    }
    return () => { current = false }
  }, [destination.id, destination.name, destination.region, destination.country, destination.latitude, destination.longitude, preferred, catalogCandidate])

  async function recover() {
    if (preferred && catalogCandidate && candidate !== catalogCandidate) {
      setCandidate(catalogCandidate)
      return
    }
    if (!retried) {
      setRetried(true)
      const result = await lookupWikimedia(destination)
      setRemote(result)
      setCandidate(result ? { uri: result.uri } : null)
      return
    }
    setCandidate(null)
  }

  return <View style={[styles.container, style]}>
    <Image source={travelIllustration} contentFit="cover" accessible={!candidate && !!alt}
      accessibilityLabel={!candidate ? `Ảnh minh họa du lịch${destination.name ? ` cho ${destination.name}` : ''}` : undefined}
      style={[StyleSheet.absoluteFill, imageStyle]} />
    {!candidate && <>
      <LinearGradient colors={['#102B3510', '#102B3540', '#102B35D9']}
        locations={[0.28, 0.64, 1]} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={styles.illustrationLabel}>
        <Text numberOfLines={1} style={styles.illustrationText}>
          Ảnh minh họa du lịch{destination.name ? ` · ${destination.name}` : ''}
        </Text>
      </View>
    </>}
    {!!candidate && <Image source={candidate} contentFit="cover" accessible={!!alt} accessibilityLabel={alt}
      priority={priority ? 'high' : 'normal'} cachePolicy="memory-disk" style={[StyleSheet.absoluteFill, imageStyle]} onError={() => { void recover() }} />}
    {!!remote && <View pointerEvents="box-none" style={styles.creditRow}>
      <Text numberOfLines={1} style={styles.credit}>{[remote.regionalLabel ? `Ảnh minh họa khu vực: ${remote.regionalLabel}` : 'Wikimedia', remote.artist, remote.license].filter(Boolean).join(' · ')}</Text>
      <Text accessibilityRole="link" onPress={() => { void Linking.openURL(remote.pageUrl) }} style={styles.creditLink}>Nguồn</Text>
      {!!remote.licenseUrl && <Text accessibilityRole="link" onPress={() => { void Linking.openURL(remote.licenseUrl!) }} style={styles.creditLink}>Giấy phép</Text>}
    </View>}
    {!!catalog && <View pointerEvents="box-none" style={styles.creditRow}>
      <Text numberOfLines={1} style={styles.credit}>{catalog.author} · {licenseLabel(catalog.license)}</Text>
      <Text accessibilityRole="link" onPress={() => { void Linking.openURL(catalog.source) }} style={styles.creditLink}>Nguồn</Text>
      <Text accessibilityRole="link" onPress={() => { void Linking.openURL(catalog.license) }} style={styles.creditLink}>Giấy phép</Text>
    </View>}
  </View>
}

const styles = StyleSheet.create({
  container: { position: 'relative', overflow: 'hidden', backgroundColor: editorial.sand },
  illustrationLabel: { position: 'absolute', left: 8, right: 8, bottom: 8, alignItems: 'flex-start' },
  illustrationText: { maxWidth: '100%', overflow: 'hidden', color: '#FFFFFF', fontSize: 10, fontWeight: '700',
    paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, backgroundColor: '#102B35B8' },
  creditRow: { position: 'absolute', right: 8, bottom: 8, maxWidth: '95%', minHeight: 25, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 8, borderRadius: 7, backgroundColor: '#102B35C9' },
  credit: { flexShrink: 1, color: '#FFFFFF', fontSize: 9 },
  creditLink: { color: '#FFFFFF', fontSize: 9, textDecorationLine: 'underline' },
})

function licenseLabel(url: string) {
  const match = url.match(/licenses\/([^/]+)\/([^/]+)/)
  if (!match) return url.includes('publicdomain') ? 'Public domain' : 'Giấy phép'
  return match[1] === 'zero' ? 'CC0 ' + match[2] : 'CC ' + match[1].toUpperCase() + ' ' + match[2]
}
