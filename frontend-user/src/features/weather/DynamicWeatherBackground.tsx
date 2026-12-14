import { LinearGradient } from 'expo-linear-gradient'
import { CloudMoon, CloudSun, Moon, Snowflake, Sparkles, Sun } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, AppState, Platform, StyleSheet, View } from 'react-native'
import { WeatherTheme, WeatherVisualState, resolveWeatherTheme } from './weatherVisual'

type Props = { state: WeatherVisualState; isDay: boolean }
const nativeDriver = Platform.OS !== 'web'

export function DynamicWeatherBackground({ state, isDay }: Props) {
  const [previous, setPrevious] = useState<{ state: WeatherVisualState; isDay: boolean } | null>(null)
  const [current, setCurrent] = useState({ state, isDay })
  const [isMotionAllowed, setIsMotionAllowed] = useState(false)
  const crossfade = useRef(new Animated.Value(1)).current
  const currentRef = useRef({ state, isDay })

  useEffect(() => {
    if (state === currentRef.current.state && isDay === currentRef.current.isDay) return
    const oldState = currentRef.current
    const nextState = { state, isDay }
    currentRef.current = nextState
    setPrevious(oldState)
    setCurrent(nextState)
    crossfade.setValue(0)
    const animation = Animated.timing(crossfade, { toValue: 1, duration: 820, useNativeDriver: nativeDriver })
    animation.start(({ finished }) => { if (finished) setPrevious(null) })
    return () => animation.stop()
  }, [state, isDay, crossfade])

  useEffect(() => {
    let mounted = true
    let reduced = false
    let appActive = AppState.currentState !== 'background' && AppState.currentState !== 'inactive'
    let documentVisible = true
    const update = () => { if (mounted) setIsMotionAllowed(!reduced && appActive && documentVisible) }
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { reduced = value; update() }).catch(() => update())
    const motionSubscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { reduced = value; update() })
    const appSubscription = AppState.addEventListener('change', value => {
      appActive = value === 'active'
      update()
    })
    const visibilityChange = () => { documentVisible = !document.hidden; update() }
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', visibilityChange)
      documentVisible = !document.hidden
    }
    update()
    return () => {
      mounted = false
      motionSubscription.remove()
      appSubscription.remove()
      if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', visibilityChange)
    }
  }, [])

  const theme = resolveWeatherTheme(current.state, current.isDay)
  const previousTheme = previous ? resolveWeatherTheme(previous.state, previous.isDay) : null
  return <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
    <LinearGradient colors={[previousTheme?.top ?? theme.top, previousTheme?.middle ?? theme.middle, previousTheme?.bottom ?? theme.bottom]} locations={[0, 0.54, 1]}
      start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
    {previousTheme && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: crossfade }]}>
      <LinearGradient colors={[theme.top, theme.middle, theme.bottom]} locations={[0, 0.54, 1]}
        start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
    </Animated.View>}
    <WeatherAnimationLayer state={current.state} theme={theme} enabled={isMotionAllowed} />
  </View>
}

function WeatherAnimationLayer({ state, theme, enabled }: { state: WeatherVisualState; theme: WeatherTheme; enabled: boolean }) {
  const drift = useRef(new Animated.Value(0)).current
  const glow = useRef(new Animated.Value(0)).current
  const flash = useRef(new Animated.Value(0)).current
  const rainy = state === 'drizzle' || state === 'rain' || state === 'heavy-rain' || state === 'sleet' || state === 'thunderstorm'
  const snowy = state === 'snow' || state === 'heavy-snow'
  const cloudy = state === 'partly-cloudy-day' || state === 'partly-cloudy-night' || state === 'cloudy' || state === 'overcast'
  const foggy = state === 'fog'
  const sunny = state === 'clear-day' || state === 'partly-cloudy-day'
  const stormy = state === 'thunderstorm'

  useEffect(() => {
    drift.stopAnimation(); glow.stopAnimation(); flash.stopAnimation()
    drift.setValue(0); glow.setValue(0); flash.setValue(0)
    if (!enabled) return
    const duration = rainy ? (state === 'heavy-rain' || stormy ? 1350 : 2100) : snowy ? 12_000 : 22_000
    const movement = Animated.loop(Animated.timing(drift, { toValue: 1, duration, useNativeDriver: nativeDriver }))
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 3_000, useNativeDriver: nativeDriver }),
      Animated.timing(glow, { toValue: 0, duration: 3_000, useNativeDriver: nativeDriver }),
    ]))
    const lightning = Animated.loop(Animated.sequence([
      Animated.delay(5_500), Animated.timing(flash, { toValue: 0.2, duration: 100, useNativeDriver: nativeDriver }),
      Animated.timing(flash, { toValue: 0, duration: 250, useNativeDriver: nativeDriver }), Animated.delay(7_000),
    ]))
    if (rainy || snowy || cloudy || foggy) movement.start()
    if (sunny || state === 'clear-night' || state === 'partly-cloudy-night') pulse.start()
    if (stormy) lightning.start()
    return () => { movement.stop(); pulse.stop(); lightning.stop() }
  }, [enabled, state, rainy, snowy, cloudy, foggy, sunny, stormy, drift, glow, flash])

  const stars = state === 'clear-night' || state === 'partly-cloudy-night'
  const particleCount = state === 'heavy-rain' || state === 'thunderstorm' ? 22
    : state === 'rain' || state === 'heavy-snow' ? 17 : 11
  const particles = Array.from({ length: particleCount }, (_, index) => {
    const left = (index * 47 + 9) % 100
    if (rainy) {
      const y = drift.interpolate({ inputRange: [0, 1], outputRange: [-160 + index * 27, 940 + index * 31] })
      const opacity = 0.2 + ((index * 13) % 5) * 0.1
      return <Animated.View key={`rain-${index}`} style={[styles.drop, { left: `${left}%`, opacity, transform: [
        { translateY: y }, { rotate: '14deg' },
      ] }]} />
    }
    const y = drift.interpolate({ inputRange: [0, 1], outputRange: [-100 + index * 52, 940 + index * 39] })
    const x = drift.interpolate({ inputRange: [0, 1], outputRange: [-18, 26 + (index % 4) * 5] })
    return <Animated.View key={`snow-${index}`} style={[styles.flake, { left: `${left}%`, opacity: 0.3 + ((index * 17) % 6) * 0.1,
      width: 4 + (index % 4) * 2, height: 4 + (index % 4) * 2, transform: [{ translateY: y }, { translateX: x }] }]} />
  })

  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {sunny && <Animated.View style={[styles.sunGlow, { opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.16, 0.34] }),
      transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.08] }) }] }]}>
      {state === 'partly-cloudy-day' ? <CloudSun size={112} color="#FFF1B5" strokeWidth={1.1} /> : <Sun size={124} color="#FFE38A" strokeWidth={1.1} />}
    </Animated.View>}
    {stars && <>
      <Animated.View style={[styles.moon, { opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }) }]}>
        {state === 'partly-cloudy-night' ? <CloudMoon size={102} color="#DCEBFF" strokeWidth={1.1} /> : <Moon size={92} color="#E6EEFF" strokeWidth={1.1} />}
      </Animated.View>
      {Array.from({ length: 18 }, (_, index) => {
        const left = `${(index * 61 + 7) % 98}%`
        const top = `${(index * 37 + 5) % 55}%`
        const opacity = glow.interpolate({ inputRange: [0, 1], outputRange: [index % 2 ? 0.25 : 0.8, index % 2 ? 0.82 : 0.28] })
        return <Animated.View key={`star-${index}`} style={[styles.star, { left, top, opacity, width: index % 4 === 0 ? 4 : 2, height: index % 4 === 0 ? 4 : 2 }]} />
      })}
    </>}
    {(cloudy || rainy) && <>
      <Animated.View style={[styles.cloud, styles.cloudFirst, { opacity: 0.12, transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-18, 30] }) }] }]}>
        <CloudShape light={theme.tone === 'light'} scale={1.3} />
      </Animated.View>
      <Animated.View style={[styles.cloud, styles.cloudSecond, { opacity: 0.09, transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [22, -28] }) }] }]}>
        <CloudShape light={theme.tone === 'light'} scale={0.9} />
      </Animated.View>
    </>}
    {foggy && <>
      <Animated.View style={[styles.fogBand, styles.fogHigh, { opacity: 0.16, transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-28, 16] }) }] }]} />
      <Animated.View style={[styles.fogBand, styles.fogLow, { opacity: 0.24, transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [22, -20] }) }] }]} />
    </>}
    {(rainy || snowy) && particles}
    {snowy && <View style={styles.snowHint}><Snowflake size={18} color={theme.tone === 'light' ? '#FFFFFFCC' : '#E5F3FFAA'} /></View>}
    {stormy && <Animated.View style={[StyleSheet.absoluteFill, styles.lightningFlash, { opacity: flash }]} />}
    <Animated.View style={[styles.ambientSparkle, { opacity: stars || sunny ? 0 : 0.05 }]}>
      <Sparkles size={170} color="#FFFFFF" strokeWidth={0.5} />
    </Animated.View>
  </View>
}

function CloudShape({ light, scale }: { light: boolean; scale: number }) {
  const color = light ? '#FFFFFF' : '#162B3B'
  return <View style={{ width: 190 * scale, height: 72 * scale }}>
    <View style={[styles.cloudPuff, { width: 76 * scale, height: 60 * scale, left: 14 * scale, top: 8 * scale, backgroundColor: color }]} />
    <View style={[styles.cloudPuff, { width: 89 * scale, height: 73 * scale, left: 54 * scale, top: 0, backgroundColor: color }]} />
    <View style={[styles.cloudPuff, { width: 66 * scale, height: 54 * scale, left: 109 * scale, top: 13 * scale, backgroundColor: color }]} />
    <View style={[styles.cloudBase, { left: 5 * scale, bottom: 1 * scale, width: 175 * scale, height: 38 * scale, backgroundColor: color }]} />
  </View>
}

const styles = StyleSheet.create({
  sunGlow: { position: 'absolute', right: '15%', top: '7%', alignItems: 'center', justifyContent: 'center',
    width: 230, height: 230, borderRadius: 999, backgroundColor: '#FFF2B4', ...{ boxShadow: '0px 0px 100px rgba(255,221,135,0.48)' } },
  moon: { position: 'absolute', right: '16%', top: '8%', opacity: 0.85 },
  star: { position: 'absolute', borderRadius: 99, backgroundColor: '#FFFFFF' },
  cloud: { position: 'absolute' }, cloudFirst: { top: '19%', right: '8%' }, cloudSecond: { top: '34%', left: '10%' },
  cloudPuff: { position: 'absolute', borderRadius: 999 }, cloudBase: { position: 'absolute', borderRadius: 999 },
  fogBand: { position: 'absolute', height: 86, left: '-10%', right: '-10%', borderRadius: 999, backgroundColor: '#FFFFFF' },
  fogHigh: { top: '37%' }, fogLow: { top: '64%' },
  drop: { position: 'absolute', top: 0, width: 2, height: 34, borderRadius: 99, backgroundColor: '#D7F2FF' },
  flake: { position: 'absolute', top: 0, borderRadius: 99, backgroundColor: '#FFFFFF' },
  snowHint: { position: 'absolute', right: '23%', top: '22%', opacity: 0.55 },
  lightningFlash: { backgroundColor: '#FFFFFF' },
  ambientSparkle: { position: 'absolute', top: '26%', left: '30%' },
})
