import api from './api'
import type { Region } from './trips'

export type RouteMode = 'CAR' | 'MOTORBIKE' | 'WALK' | 'BIKE'
export type PlaceSuggestion = {
  provider: 'geoapify'; externalId: string; name: string; address: string | null; region: string | null
  latitude: number | null; longitude: number | null; categories: string[]; attribution: string | null
  attributionUrl: string | null; country: string | null; countryCode: string | null; timeZone: string | null
}
export type Coordinate = [longitude: number, latitude: number]
export type MapStop = {
  id: string; title: string; placeName: string | null; position: number; startsAt: string | null; status: string
  placeId: string | null; externalPlaceId: string | null; latitude: number | null; longitude: number | null
}
export type SavedPoint = {
  id: string; name: string; provider: string; address: string | null; latitude: number | null; longitude: number | null
}
export type DayMap = { id: string; date: string; regionId: number; title: string | null; stops: MapStop[] }
export type TripMapData = { tripId: string; version: number; destinations: Region[]; days: DayMap[]; savedPlaces: SavedPoint[] }
export type RouteLine = { type: 'MultiLineString'; coordinates: Coordinate[][] }
export type Leg = { fromId: string; toId: string; distanceMeters: number; durationSeconds: number }
export type Gap = { fromId: string; toId: string; reason: 'MISSING_COORDINATES' | 'NO_ROUTE' | 'PROVIDER_UNAVAILABLE' }
export type DayRoute = {
  dayId: string; version: number; mode: RouteMode; provider: 'geoapify'; geometry: RouteLine | null
  status: 'READY' | 'PARTIAL' | 'INSUFFICIENT_COORDINATES'; distanceMeters: number | null; durationSeconds: number | null
  legs: Leg[]; gaps: Gap[]; attribution: string
}

const tripPath = (id: string) => '/api/v1/trips/' + encodeURIComponent(id)
export const mapService = {
  async autocomplete(query: string, signal?: AbortSignal) {
    return (await api.get<PlaceSuggestion[]>('/api/v1/places/autocomplete', {
      params: { q: query }, signal, timeout: 8_000,
    })).data
  },
  async resolveDestination(externalId: string) {
    return (await api.post<{ regionId: number; place: PlaceSuggestion }>(
      '/api/v1/places/destination', { externalId }, { timeout: 10_000 },
    )).data
  },
  async trip(id: string, signal: AbortSignal) {
    return (await api.get<TripMapData>(tripPath(id) + '/map', { signal })).data
  },
  async route(tripId: string, dayId: string, version: number, mode: RouteMode, signal: AbortSignal) {
    const path = tripPath(tripId) + '/days/' + encodeURIComponent(dayId) + '/route'
    return (await api.post<DayRoute>(path, { version, mode }, { signal })).data
  },
}

export function coordinate(latitude: number | null, longitude: number | null): Coordinate | null {
  return latitude != null && longitude != null && Number.isFinite(latitude) && Number.isFinite(longitude)
    && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? [longitude, latitude] : null
}
