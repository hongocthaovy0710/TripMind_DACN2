import api from './api'

type Category = { id: number; name: string }
export type ExpenseInput = { categoryId: number; description: string; amount: string; spentOn: string; notes: string | null }
export type Expense = ExpenseInput & { id: string; category: string }
export type Spending = {
  categories: Category[]; items: Expense[]; currencyCode: string; budget: string | null; total: string
  remaining: string | null; overBudget: string | null; usedPercent: number | null
  breakdown: { category: string; amount: string; percent: number }[]
}
export type Packing = {
  categories: Category[]; items: { id: string; categoryId: number; category: string; name: string; quantity: number; packed: boolean }[]
}
const path = (id: string) => '/api/v1/trips/' + encodeURIComponent(id)

export const tripTools = {
  async expenses(trip: string, signal: AbortSignal) {
    return (await api.get<Spending>(path(trip) + '/expenses', { signal })).data
  },
  async saveExpense(trip: string, id: string, input: ExpenseInput, editing: boolean) {
    const target = path(trip) + '/expenses/' + encodeURIComponent(id)
    return (editing ? await api.patch<Spending>(target, input) : await api.put<Spending>(target, input)).data
  },
  async removeExpense(trip: string, id: string) { await api.delete(path(trip) + '/expenses/' + encodeURIComponent(id)) },
  async packing(trip: string, signal: AbortSignal) {
    return (await api.get<Packing>(path(trip) + '/packing', { signal })).data
  },
  async addPacking(trip: string, input: { id: string; categoryId: number; name: string; quantity: number }) {
    return (await api.post<Packing>(path(trip) + '/packing', input)).data
  },
  async setPacked(trip: string, id: string, packed: boolean) {
    return (await api.patch<Packing>(path(trip) + '/packing/' + encodeURIComponent(id), { packed })).data
  },
  async removePacking(trip: string, id: string) { await api.delete(path(trip) + '/packing/' + encodeURIComponent(id)) },
}
