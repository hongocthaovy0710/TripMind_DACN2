import api from './api'
import type { Page } from './catalog'
import axios from 'axios'
import { errorMessage } from './auth'

export type TripStatus = 'DRAFT' | 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
export type PartyType = 'SOLO' | 'COUPLE' | 'FRIENDS' | 'FAMILY' | 'OTHER'
export type TravelStyle = 'RELAXED' | 'BALANCED' | 'PACKED'
export type Transport = 'WALK' | 'BIKE' | 'CAR' | 'MOTORBIKE' | 'PUBLIC_TRANSIT' | 'OTHER'
export type PlaceRef = { placeId: string; externalId?: never } | { placeId?: never; externalId: string }
export type Summary = {
  id: string; title: string; startDate: string; endDate: string; partySize: number; status: TripStatus; archived: boolean
  budgetAmount: string | null; currencyCode: string; displayStatus: TripStatus | 'UPCOMING' | 'ARCHIVED'
  destinations: string | null; coverUrl: string | null; version: number
  countries: string | null; visited: number; visitable: number
  activities?: number; daysUntilDeparture?: number | null
}
export type TripStatistics = { trips: number; completed: number; countries: number; visitedPlaces: number; favorites: number | null;
  cities?: number; aiTrips?: number; travelDays?: number }
export type VisitedPlace = { id: string; name: string; address: string | null; country: string | null; city: string | null;
  latitude: number | null; longitude: number | null; trips: { id: string; title: string; date: string }[] }
export type TravelMap = { countries: string[]; cities: string[]; places: Page<VisitedPlace> }
export type Region = { id: number; name: string; timeZone: string }
export type SavedPlace = {
  id: string; provider: 'tripmind' | 'geoapify'; externalId: string | null; name: string; region: string | null
  address: string | null; latitude: number | null; longitude: number | null; imageUrl: string | null
  attribution: string | null; attributionUrl: string | null
}
export type ActivityInput = {
  title: string; placeId?: string | null; externalPlaceId?: string | null; startsAt?: string | null; endsAt?: string | null
  durationMinutes?: number | null; travelMinutes?: number | null; transportMode?: Transport | null
  estimatedCost?: string | null; currencyCode?: string | null; notes?: string | null; status?: 'PLANNED' | 'DONE' | 'SKIPPED'
}
export type Activity = ActivityInput & {
  id: string; position: number; source: 'MANUAL' | 'TEMPLATE' | 'AI'; placeName: string | null; overlaps: boolean
  imageUrl?: string | null; imageAlt?: string | null
  externalId?: string | null; visitedAt?: string | null
  latitude?: number | null; longitude?: number | null; address?: string | null
}
export type Day = { id: string; regionId: number; travelDate: string; timeZone: string; title: string | null; activities: Activity[] }
export type TripDetail = {
  trip: Summary; partyType: PartyType | null; companions: { position: number; name: string }[]
  destinations: Region[]; interests: { id: number; name: string }[]; travelStyle: TravelStyle | null
  transportMode: Transport | null; notes: string | null; sourceTemplateId: string | null; days: Day[]; savedPlaces: SavedPlace[]
  tripToolsAvailable?: boolean
}
export type TripInput = {
  title: string; startDate: string; endDate: string; partySize: number; partyType?: PartyType | null
  companions: string[]; regionIds: number[]; interestIds: number[]; travelStyle?: TravelStyle | null; transportMode?: Transport | null
  budgetAmount?: string | null; currencyCode?: string; notes?: string | null; clientRequestId?: string
  sourceTemplateId?: string; version?: number; places?: PlaceRef[]
}
const base = '/api/v1/trips'
const tripPath = (id: string) => base + '/' + encodeURIComponent(id)
const dayPath = (id: string, dayId: string) => tripPath(id) + '/days/' + encodeURIComponent(dayId)
export const tripService = {
  async statistics(signal: AbortSignal) { return (await api.get<TripStatistics>(base + '/statistics', {signal})).data },
  async travelMap(page: number, signal: AbortSignal) {
    return (await api.get<TravelMap>(base + '/visited-places', { params: { page }, signal })).data
  },
  async list(params: { q?: string; filter?: string; sort?: string; page?: number; size?: number }, signal?: AbortSignal) {
    return (await api.get<Page<Summary>>(base, { params, signal })).data
  },
  async detail(id: string, signal: AbortSignal) { return (await api.get<TripDetail>(tripPath(id), { signal })).data },
  async emailConfirmation(id: string) { await api.post(tripPath(id) + '/email-confirmation') },
  async create(input: TripInput) { return (await api.post<TripDetail>(base, input)).data },
  async copy(id: string, startDate: string, clientRequestId: string) {
    return (await api.post<TripDetail>(tripPath(id) + '/copy', { startDate, clientRequestId })).data
  },
  async update(id: string, input: TripInput) { return (await api.patch<TripDetail>(tripPath(id), input)).data },
  async status(id: string, status: TripStatus) { return (await api.patch<TripDetail>(tripPath(id) + '/status', { status })).data },
  async archive(id: string, archived: boolean) { return (await api.put<TripDetail>(tripPath(id) + '/archive', { archived })).data },
  async remove(id: string) { await api.delete(tripPath(id)) },
  async savePlace(id: string, place: PlaceRef, dayId?: string) { return (await api.post<TripDetail>(tripPath(id) + '/saved-places', { place, dayId })).data },
  async removePlace(id: string, placeId: string) { return (await api.delete<TripDetail>(tripPath(id) + '/saved-places/' + encodeURIComponent(placeId))).data },
  async setDay(id: string, dayId: string, regionId: number, title: string | null) {
    return (await api.patch<TripDetail>(dayPath(id, dayId), { regionId, title })).data
  },
  async activity(id: string, dayId: string, data: ActivityInput, activityId?: string) {
    const path = dayPath(id, dayId) + '/activities'
    return (activityId ? await api.patch<TripDetail>(path + '/' + encodeURIComponent(activityId), data) : await api.post<TripDetail>(path, data)).data
  },
  async removeActivity(id: string, dayId: string, activityId: string) {
    return (await api.delete<TripDetail>(dayPath(id, dayId) + '/activities/' + encodeURIComponent(activityId))).data
  },
  async visit(id: string, dayId: string, activityId: string, visited: boolean) {
    return (await api.put<TripDetail>(dayPath(id, dayId) + '/activities/' + encodeURIComponent(activityId) + '/visit', {visited})).data
  },
  async moveActivity(id: string, dayId: string, activityId: string, targetId: string) {
    const path = dayPath(id, dayId) + '/activities/' + encodeURIComponent(activityId) + '/day'
    return (await api.put<TripDetail>(path, { dayId: targetId })).data
  },
  async order(id: string, dayId: string, activityIds: string[]) {
    return (await api.put<TripDetail>(dayPath(id, dayId) + '/activity-order', { activityIds })).data
  },
  async addCompanion(id: string, name: string) { return (await api.post<TripDetail>(tripPath(id) + '/companions', { name })).data },
  async removeCompanion(id: string, position: number) { return (await api.delete<TripDetail>(tripPath(id) + '/companions/' + position)).data },
}
export function tripError(error: unknown) {
  if (axios.isAxiosError<{ detail?: string }>(error) && typeof error.response?.data?.detail === 'string') return error.response.data.detail
  return errorMessage(error)
}
