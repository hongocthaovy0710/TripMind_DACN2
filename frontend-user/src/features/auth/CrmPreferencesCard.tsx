import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import api from '../../services/api'
import { errorMessage } from '../../services/auth'
import { colors, space } from '../../theme'
import { AppButton, AppCard, AppText, FormError, FormSuccess, LoadingIndicator } from './ui'

type Preferences = { customerCareEnabled: boolean; serviceNoticeEnabled: boolean }
const path = '/api/v1/me/email-preferences'
const choices = [
  { key: 'customerCareEnabled', label: 'Chăm sóc khách hàng', description: 'Phản hồi hỗ trợ và hỏi thăm trải nghiệm.' },
  { key: 'serviceNoticeEnabled', label: 'Thông báo dịch vụ', description: 'Thông báo về vận hành và lịch bảo trì.' },
] as const

export function CrmPreferencesCard() {
  const [preferences, setPreferences] = useState<Preferences | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [load, setLoad] = useState(0)
  const pending = useRef(false)

  useEffect(() => {
    const request = new AbortController()
    api.get<Preferences>(path, { signal: request.signal }).then(({ data }) => {
      if (!request.signal.aborted) setPreferences(data)
    }).catch(failure => { if (!request.signal.aborted) setError(errorMessage(failure)) })
    return () => request.abort()
  }, [load])

  async function toggle(key: keyof Preferences, value: boolean) {
    if (!preferences || pending.current) return
    pending.current = true
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const { data } = await api.patch<Preferences>(path, { [key]: value })
      setPreferences(data)
      setSaved(true)
    } catch (failure) { setError(errorMessage(failure)) }
    finally { pending.current = false; setBusy(false) }
  }

  return <AppCard>
    <AppText kind="title">Email từ TripMind</AppText>
    <AppText>Bạn chọn từng loại thư muốn nhận. Email xác minh và mật khẩu có cài đặt riêng.</AppText>
    <FormError message={error} />
    <FormSuccess message={saved ? 'Đã lưu tùy chọn email.' : null} />
    {preferences ? choices.map(item => <View key={item.key} style={styles.row}>
      <View style={styles.copy}><AppText kind="label">{item.label}</AppText><AppText>{item.description}</AppText></View>
      <Switch accessibilityLabel={item.label} value={preferences[item.key]} disabled={busy}
        onValueChange={value => void toggle(item.key, value)} trackColor={{ false: colors.line, true: colors.primary }} />
    </View>) : error
      ? <AppButton title="Tải lại tùy chọn" variant="secondary" onPress={() => { setError(null); setLoad(load + 1) }} />
      : <LoadingIndicator />}
  </AppCard>
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  copy: { flex: 1, gap: 4 },
})
