import axios from 'axios'
import { useCallback, useEffect, useState } from 'react'

type Result<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; message: string; missing: boolean }
type Loader<T> = (signal: AbortSignal) => Promise<T>

export function useCatalogResource<T>(load: Loader<T> | null): Result<T> & { retry: () => void } {
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt(value => value + 1), [])
  const [snapshot, setSnapshot] = useState<{ load: Loader<T>; attempt: number; result: Result<T> }>()
  useEffect(() => {
    if (!load) return
    const controller = new AbortController()
    void load(controller.signal).then(
      data => {
        if (!controller.signal.aborted) setSnapshot({ load, attempt, result: { status: 'ready', data } })
      },
      error => {
        if (controller.signal.aborted) return
        const request = axios.isAxiosError<{ code?: string; detail?: string }>(error) ? error : undefined
        const response = request?.response
        const missing = response?.status === 404
        const message = (response?.data?.code?.startsWith('GEOAPIFY_') || response?.data?.code?.startsWith('TRIP_')) && response?.data?.detail
          ? response.data.detail : missing ? 'Nội dung hiện không khả dụng.' : response?.data?.code === 'CATALOG_PENDING'
          ? 'Danh mục du lịch đang chờ cập nhật.' : request?.code === 'ECONNABORTED'
          ? 'Máy chủ phản hồi quá lâu. Hãy thử lại.' : request && !response
          ? 'Không kết nối được với TripMind. Hãy kiểm tra kết nối rồi thử lại.'
          : 'Chưa tải được dữ liệu. Hãy thử lại.'
        setSnapshot({ load, attempt, result: { status: 'error', message, missing } })
      },
    )
    return () => controller.abort()
  }, [load, attempt])

  const current: Result<T> = snapshot && snapshot.load === load && snapshot.attempt === attempt
    ? snapshot.result : { status: 'loading' }
  return { ...current, retry }
}
