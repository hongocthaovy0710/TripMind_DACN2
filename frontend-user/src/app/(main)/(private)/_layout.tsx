import { Redirect, Slot, usePathname } from 'expo-router'
import { useSession } from '../../../features/auth/useSession'
import { ErrorState, Skeleton } from '../../../components/TripUI'
import { loginLink } from '../../../navigation/routes'
import { restoreSession } from '../../../services/auth'

export default function PrivateRoutes() {
  const { status } = useSession()
  const pathname = usePathname()
  if (status === 'loading') return <Skeleton label="Đang kiểm tra phiên đăng nhập" />
  if (status === 'unavailable') return <ErrorState
    title="Không thể khôi phục phiên"
    detail="Hãy kiểm tra kết nối rồi thử lại."
    retry={() => { void restoreSession() }}
    secondary={loginLink(pathname)}
  />
  if (status !== 'authenticated') return <Redirect href={loginLink(pathname)} />
  return <Slot />
}
