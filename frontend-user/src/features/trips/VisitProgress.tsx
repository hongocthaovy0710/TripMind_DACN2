import { useEffect, useRef, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native'
import { Text } from '../../components/Typography'
import { colors, space } from '../../theme'
import { ui } from './TripControls'

export function VisitProgress({ visited, total, children }: { visited: number; total: number; children?: ReactNode }) {
  const percent = total > 0 ? Math.min(100, Math.round(visited / total * 100)) : 0
  const fill = useRef(new Animated.Value(0)).current
  useEffect(() => {
    let active = true
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then(reduced => {
      if (!active) return
      if (reduced) fill.setValue(percent)
      else Animated.timing(fill, { toValue: percent, duration: 360, useNativeDriver: false }).start()
    })
    return () => { active = false; fill.stopAnimation() }
  }, [fill, percent])
  return <View style={styles.root}>
    <View style={ui.spread}><Text style={ui.label}>{total ? visited + '/' + total + ' điểm đã ghé thăm' : 'Chưa có điểm ghé để tính tiến độ'}</Text>
      <Text style={ui.label}>{percent}%</Text></View>
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} style={styles.track}>
      <Animated.View style={[styles.fill, { width: fill.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }]} />
    </View>
    {total > 0 && visited === total && children}
  </View>
}

const styles = StyleSheet.create({
  root: { gap: space.xs },
  track: { height: 9, overflow: 'hidden', borderRadius: 6, backgroundColor: colors.tint },
  fill: { height: '100%', backgroundColor: colors.primary, borderRadius: 6 },
})
