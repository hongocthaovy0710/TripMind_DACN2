import { usePathname, useRouter } from 'expo-router'
import { Heart, Star } from 'lucide-react-native'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AppState, StyleSheet, View } from 'react-native'
import { Control } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import { loginLink } from '../../navigation/routes'
import api from '../../services/api'
import { tripError, type PlaceRef } from '../../services/trips'
import { colors, radius, space } from '../../theme'
import { useSession } from '../auth/useSession'
import { ui } from '../trips/TripControls'

export type Favorite = {
  key: string; placeId: string | null; externalId: string | null; slug: string | null; name: string
  city: string | null; country: string | null; category: string | null; description: string | null
  imageUrl: string | null; latitude: number | null; longitude: number | null; attribution: string | null
}
type Listing = { owner?: string; items: Favorite[]; loading?: boolean; error?: string }
const base = '/api/v1/me/favorites'
const keyFor = (place: PlaceRef) => place.placeId ?? 'geoapify:' + place.externalId
const FavoritesContext = createContext<{
  listing: Listing; reload: () => void; isBusy: (key: string) => boolean; toggle: (place: PlaceRef) => void
}>({ listing: { items: [] }, reload: () => {}, isBusy: () => false, toggle: () => {} })

export const useFavorites = () => useContext(FavoritesContext)

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const session = useSession()
  const owner = session.status === 'authenticated' ? session.profile?.id : undefined
  const currentOwner = useRef(owner)
  currentOwner.current = owner
  const [state, setState] = useState<Listing>({ items: [] })
  const [busy, setBusy] = useState<string[]>([])
  const [notice, setNotice] = useState<{ owner: string; text: string; error?: boolean }>()
  const pending = useRef(new Set<string>())
  const request = useRef<AbortController | null>(null)
  const listing = state.owner === owner ? state : { owner, items: [], loading: Boolean(owner) }

  const reload = useCallback(async () => {
    if (!owner || owner !== currentOwner.current) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setState(prior => ({ owner, items: prior.owner === owner ? prior.items : [], loading: true }))
    try {
      const { data } = await api.get<Favorite[]>(base, { signal: controller.signal })
      if (!controller.signal.aborted && currentOwner.current === owner) {
        setState({ owner, items: data })
        return data
      }
    } catch (error) {
      if (!controller.signal.aborted && currentOwner.current === owner)
        setState(prior => ({ owner, items: prior.owner === owner ? prior.items : [], error: tripError(error) }))
    }
  }, [owner])

  useEffect(() => {
    if (!owner) setState({ items: [] })
    reload()
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') reload() })
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('focus', reload)
    return () => {
      request.current?.abort()
      subscription.remove()
      if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('focus', reload)
    }
  }, [owner, reload])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(undefined), 4200)
    return () => clearTimeout(timer)
  }, [notice])

  async function toggle(place: PlaceRef) {
    if (!owner) return
    const key = keyFor(place)
    const task = owner + '/' + key
    if (pending.current.has(task)) return
    pending.current.add(task)
    setBusy([...pending.current])
    try {
      // If the last read failed, recover membership before deciding whether to add or remove.
      const readError = listing.error
      const items = readError ? await reload() : listing.items
      if (!items) {
        if (readError && currentOwner.current === owner) setNotice({ owner, text: readError, error: true })
        return
      }
      if (currentOwner.current !== owner) return
      const favorite = !items.some(item => item.key === key)
      const path = place.placeId ? 'tripmind/' + place.placeId : 'geoapify/' + place.externalId
      await api.put(base + '/' + path, { favorite })
      if (currentOwner.current !== owner) return
      if (!favorite) setState(prior => ({ ...prior, items: prior.items.filter(item => item.key !== key) }))
      setNotice({ owner, text: favorite ? 'Đã thêm vào địa điểm yêu thích' : 'Đã bỏ yêu thích' })
      await reload()
    } catch (error) {
      if (currentOwner.current === owner) setNotice({ owner, text: tripError(error), error: true })
    } finally {
      pending.current.delete(task)
      setBusy([...pending.current])
    }
  }

  return <FavoritesContext.Provider value={{ listing, reload, isBusy: key => busy.includes(owner + '/' + key), toggle }}>
    {children}
    {notice && notice.owner === owner && <View pointerEvents="none" accessibilityLiveRegion="polite"
      style={[styles.toast, notice.error && styles.toastError]}><Text style={styles.toastText}>{notice.text}</Text></View>}
  </FavoritesContext.Provider>
}

export function FavoriteButton({ place, name, star = false, labeled = false }: {
  place: PlaceRef; name?: string; star?: boolean; labeled?: boolean
}) {
  const session = useSession()
  const router = useRouter()
  const pathname = usePathname()
  const { listing, toggle, isBusy } = useContext(FavoritesContext)
  const key = keyFor(place)
  const selected = listing.items.some(item => item.key === key)
  const busy = isBusy(key)
  const label = selected ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'
  const Icon = star ? Star : Heart
  const ink = selected ? (star ? '#A76814' : colors.primary) : colors.mid
  return <Control accessibilityRole="button" accessibilityLabel={name ? label + ' ' + name : label}
    accessibilityState={{ selected, busy }} disabled={busy || session.status === 'loading' || Boolean(listing.loading)}
    style={[styles.toggle, selected && styles.selected]}
    onPress={() => session.status === 'authenticated' ? toggle(place) : router.push(loginLink(pathname))}>
    <Icon size={19} color={ink} fill={selected ? ink : 'none'} />
    {labeled && <Text style={ui.small}>{busy ? 'Đang lưu…' : selected ? 'Bỏ yêu thích' : 'Yêu thích'}</Text>}
  </Control>
}

const styles = StyleSheet.create({
  toggle: { minHeight: 44, minWidth: 44, paddingHorizontal: space.sm, alignSelf: 'flex-start', borderRadius: radius.control,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, backgroundColor: colors.paper,
    borderWidth: 1, borderColor: colors.line },
  selected: { backgroundColor: colors.tint },
  toast: { position: 'absolute', bottom: 90, alignSelf: 'center', maxWidth: '90%', zIndex: 80,
    backgroundColor: colors.dark, borderRadius: radius.control, paddingHorizontal: space.md, paddingVertical: space.sm },
  toastError: { backgroundColor: '#8d3227' },
  toastText: { color: '#ffffff' },
})
