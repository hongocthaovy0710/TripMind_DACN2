import api from './api'

export type Place = {
  id: string; slug: string; name: string; description: string | null; regionId: number
  region: string; category: string; imageUrl: string | null; imageAlt: string | null; seasonalNote: string | null
  latitude: number | null; longitude: number | null
}
export type Template = {
  id: string; slug: string; title: string; description: string | null; primaryRegionId: number
  region: string; coverUrl: string | null; publishedAt: string; dayCount: number
}
export type TemplateDetail = {
  template: Template
  days: {
    id: string; dayNumber: number; regionId: number | null; timeZone: string | null; title: string | null
    activities: { id: string; placeId: string | null; title: string; position: number; startsAt: string | null; endsAt: string | null; notes: string | null }[]
  }[]
}
export type Page<T> = { items: T[]; page: number; size: number; totalElements: number; totalPages: number }
export type PlaceFilter = { id: number; code: string; name: string }
export type PlaceFilters = { categories: PlaceFilter[]; regions: PlaceFilter[] }
export type PlaceSearch = {
  q: string; page: number; size: number; regionId?: number; categoryId?: number; month?: number
  sort: 'name' | 'relevance' | 'featured'
}
export type PlaceGuide = {
  place: Place
  location: { address: string | null; latitude: number | null; longitude: number | null }
  images: { url: string; alt: string | null }[]
  openingHours: { weekday: number; opensAt: string; closesAt: string; closesNextDay: boolean }[]
  seasons: { month: number; note: string | null }[]
  relatedPlaces: Place[]
  templates: Template[]
}
export type ExternalPlace = {
  provider: 'geoapify'; externalId: string; name: string; address: string | null; region: string | null
  latitude: number | null; longitude: number | null; openingHours: string | null; website: string | null
  phone: string | null; categories: string[]; attribution: string | null; attributionUrl: string | null
}
type Recommendations = { personalized: boolean; places: Place[] }
type Interest = { id: string; code: string; name: string }

export const destinationService = {
  async featured(signal: AbortSignal) {
    return (await api.get<Place[]>('/api/v1/destinations/featured', { signal })).data
  },
  async suggested(signal: AbortSignal) {
    return (await api.get<Place[]>('/api/v1/destinations/suggested', { signal })).data
  },
  async seasonal(month: number, signal: AbortSignal) {
    return (await api.get<Place[]>('/api/v1/destinations/seasonal', { params: { month }, signal })).data
  },
  async search(filters: PlaceSearch, signal: AbortSignal) {
    return (await api.get<Page<Place>>('/api/v1/places', { params: { ...filters, kind: 'ATTRACTION' }, signal })).data
  },
  async filters(signal: AbortSignal) {
    return (await api.get<PlaceFilters>('/api/v1/places/filters', { signal })).data
  },
  async guide(key: string, signal: AbortSignal) {
    return (await api.get<PlaceGuide>('/api/v1/places/' + encodeURIComponent(key) + '/guide', { signal })).data
  },
}

export const externalPlaceService = {
  async search(params: { q: string; area?: string; category?: string }, signal: AbortSignal) {
    return (await api.get<ExternalPlace[]>('/api/v1/places/external/search', { params, signal })).data
  },
  async autocomplete(q: string, signal: AbortSignal) {
    return (await api.get<ExternalPlace[]>('/api/v1/places/autocomplete', { params: { q }, signal })).data
  },
  async details(provider: string, externalId: string, signal: AbortSignal) {
    return (await api.get<ExternalPlace>('/api/v1/places/external/details', { params: { provider, externalId }, signal })).data
  },
}

export const tripTemplateService = {
  async curated(signal: AbortSignal) {
    return (await api.get<Template[]>('/api/v1/itinerary-templates/curated', { signal })).data
  },
  async list(page: number, signal: AbortSignal) {
    return (await api.get<Page<Template>>('/api/v1/itinerary-templates', { params: { page }, signal })).data
  },
  async detail(key: string, signal: AbortSignal) {
    return (await api.get<TemplateDetail>('/api/v1/itinerary-templates/' + encodeURIComponent(key), { signal })).data
  },
}

export const recommendationService = {
  async personalized(signal: AbortSignal) {
    return (await api.get<Recommendations>('/api/v1/recommendations/personalized', { signal })).data
  },
  async interests(signal: AbortSignal) {
    const interests: Interest[] = []
    let page = 0
    while (page <= 1000) {
      const { data } = await api.get<Page<Interest>>('/api/v1/travel-interests', { params: { page, size: 30 }, signal })
      interests.push(...data.items)
      page++
      if (page >= data.totalPages) break
    }
    return interests
  },
}
