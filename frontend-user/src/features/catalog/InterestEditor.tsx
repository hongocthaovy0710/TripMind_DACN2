import { Text } from '../../components/Typography'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Control } from '../../components/TripUI'
import { errorMessage, userService } from '../../services/auth'
import { recommendationService } from '../../services/catalog'
import { editorial, fontWeight, radius, space } from '../../theme'
import { AppButton, AppText, FormError, FormSuccess } from '../auth/ui'
import { CatalogMessage } from './EditorialUI'
import { useCatalogResource } from './useCatalogResource'

export function InterestEditor({ initial }: { initial: string[] }) {
  const result = useCatalogResource(recommendationService.interests)
  const [selected, setSelected] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const limit = 12
  const save = async () => {
    if (result.status !== 'ready') return
    const active = new Set(result.data.map(interest => interest.id))
    const current = selected.filter(id => active.has(id))
    if (current.length > limit) { setError('Giảm lựa chọn xuống tối đa 12 sở thích trước khi lưu.'); return }
    setBusy(true)
    setError(null)
    try {
      setSelected(await userService.updateInterests(current))
      setSaved(true)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return <View style={styles.editor}>
    <AppText kind="label">Sở thích du lịch</AppText>
    <AppText>{selected.length} / {limit} đã chọn</AppText>
    {result.status === 'loading' && <CatalogMessage message="Đang tải sở thích…" loading />}
    {result.status === 'error' && <CatalogMessage message={result.message} retry={result.retry} />}
    {result.status === 'ready' && (result.data.length ? <>
      <View style={styles.options}>
        {result.data.map(interest => {
          const checked = selected.includes(interest.id)
          return <Control key={interest.id} accessibilityRole="checkbox" accessibilityState={{ checked, disabled: busy }}
            style={[styles.option, checked && styles.optionChecked]} disabled={busy} onPress={() => {
              setSaved(false)
              if (!checked && selected.length >= limit) { setError('Bạn có thể chọn tối đa 12 sở thích.'); return }
              setError(null)
              setSelected(items => checked ? items.filter(id => id !== interest.id) : [...items, interest.id])
            }}>
            <Text style={[styles.label, checked && styles.checkedLabel]}>{interest.name}</Text>
          </Control>
        })}
      </View>
      <FormError message={error} />
      <FormSuccess message={saved ? 'Đã lưu sở thích.' : null} />
      <AppButton title="Lưu sở thích" variant="secondary" busy={busy} onPress={() => { void save() }} />
    </> : <CatalogMessage message="Chưa có danh mục sở thích." />)}
  </View>
}

const styles = StyleSheet.create({
  editor: { gap: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: editorial.sage, paddingTop: space.md },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  option: { borderRadius: radius.round, borderWidth: 1, borderColor: editorial.sage, paddingHorizontal: space.sm, minHeight: 44, justifyContent: 'center' },
  optionChecked: { backgroundColor: editorial.sage },
  label: { color: editorial.forest, fontWeight: fontWeight.semibold },
  checkedLabel: { fontWeight: fontWeight.heavy },
})
