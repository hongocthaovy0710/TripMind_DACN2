import api from './api'
import type { RouteMode } from './maps'
import type { TravelStyle, TripDetail } from './trips'

export type PlannerPreferences = {
  title: string; regionId: number; startDate: string; endDate: string; partySize: number
  travelStyle: TravelStyle; transportMode: RouteMode; interestIds: number[]; budgetAmount: string | null
}
export type PlannerCandidate = {
  id: number; name: string; address: string | null; source: 'tripmind' | 'geoapify'; category: string
  latitude: number; longitude: number; attribution: string | null
  placeId: string | null; externalId: string | null
}
export type PlannerBatch = { id: string; expiresAt: string; candidates: PlannerCandidate[]; notices: string[] }
export type PlannerProposal = {
  id: string; expiresAt: string; budgetAmount: number | null; notices: string[]
  days: { date: string; stops: { place: PlannerCandidate; startsAt: string; endsAt: string; visitMinutes: number
    travelMinutes: number | null; distanceMeters: number | null }[] }[]
}

const base = '/api/v1/ai-planner'
export const plannerService = {
  async candidates(prefs: PlannerPreferences) {
    return (await api.post<PlannerBatch>(base + '/candidates', prefs, { timeout: 20_000 })).data
  },
  async generate(batchId: string, candidateIds: number[]) {
    return (await api.post<PlannerProposal>(base + '/proposals', { batchId, candidateIds }, { timeout: 45_000 })).data
  },
  async save(id: string, visitedCandidateIds: number[] = []) {
    return (await api.post<TripDetail>(base + '/proposals/' + encodeURIComponent(id) + '/save', { visitedCandidateIds })).data
  },
}
