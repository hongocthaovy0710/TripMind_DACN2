import { AttributionControl, LngLatBounds, Map, Marker, NavigationControl, type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState } from 'react'
import { brandFont } from '../../components/Typography'
import type { RouteLine } from '../../services/maps'
import { routeColor, rasterStyle, type MapSurfaceProps, type Marker as MapPoint } from './mapStyle'

const routeSource = 'day-route'
const controlStyle = {
  minHeight: 44, border: '1px solid #cad6ca', borderRadius: 10, background: '#fff', color: '#173d30',
  fontFamily: brandFont.semibold + ', system-ui, sans-serif', padding: '6px 12px', cursor: 'pointer',
}

export default function MapSurface(props: MapSurfaceProps) {
  const { points, scope, line, selected, height, mapKey } = props
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<Map | null>(null)
  const markers = useRef(new globalThis.Map<string, { marker: Marker; element: HTMLButtonElement }>())
  const latest = useRef(props)
  latest.current = props
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const element = container.current
    const center = latest.current.points[0]?.position
    if (!element || !center) return
    let instance: Map
    try {
      instance = new Map({ container: element, style: rasterStyle(mapKey), center, zoom: 13,
        maxZoom: 20, attributionControl: false, cooperativeGestures: true, pitchWithRotate: false, dragRotate: false })
    } catch {
      setError('Trình duyệt chưa hỗ trợ bản đồ tương tác.')
      return
    }
    map.current = instance
    instance.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    instance.addControl(new AttributionControl(), 'bottom-right')
    let tileReady = false
    const watchdog = setTimeout(() => {
      if (!tileReady) setError('Bản đồ nền phản hồi quá lâu.')
    }, 12_000)
    instance.on('load', () => {
      instance.addSource(routeSource, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      instance.addLayer({ id: 'route-outline', source: routeSource, type: 'line',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#fff', 'line-width': 8 } })
      instance.addLayer({ id: 'route-color', source: routeSource, type: 'line',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': routeColor, 'line-width': 5 } })
      setReady(true)
    })
    instance.on('sourcedata', event => {
      if (event.sourceId === 'basemap' && event.sourceDataType === 'content' && event.tile?.state === 'loaded') {
        tileReady = true
        setError('')
      }
    })
    instance.on('error', () => {
      setError('Chưa tải được một phần bản đồ nền.')
      latest.current.onMapError?.()
    })
    let frame: number | undefined
    const observer = new ResizeObserver(() => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        instance.resize()
        const current = latest.current
        fit(instance, current.points, current.line, 0)
      })
    })
    observer.observe(element)
    const installed = markers.current
    return () => {
      clearTimeout(watchdog)
      if (frame !== undefined) cancelAnimationFrame(frame)
      observer.disconnect()
      for (const entry of installed.values()) entry.marker.remove()
      installed.clear()
      instance.remove()
      map.current = null
    }
  }, [mapKey, attempt])

  useEffect(() => {
    const instance = map.current
    if (!ready || !instance) return
    for (const entry of markers.current.values()) entry.marker.remove()
    markers.current.clear()
    for (const point of points) {
      const element = document.createElement('button')
      element.type = 'button'
      element.textContent = point.label
      element.setAttribute('aria-label', point.title)
      element.style.cssText = 'width:44px;height:44px;border:3px solid white;border-radius:50%;font-size:14px;box-shadow:0 2px 8px #173d3065;cursor:pointer;'
      element.style.fontFamily = brandFont.bold + ', system-ui, sans-serif'
      element.onclick = event => {
        event.stopPropagation()
        latest.current.select(point.id)
        instance.easeTo({ center: point.position, zoom: Math.max(13, instance.getZoom()) })
      }
      const marker = new Marker({ element }).setLngLat(point.position).addTo(instance)
      markers.current.set(point.id, { marker, element })
    }
    fit(instance, points, latest.current.line)
  }, [ready, points, scope])

  useEffect(() => {
    if (!ready) return
    for (const point of points) {
      const element = markers.current.get(point.id)?.element
      if (!element) continue
      const active = point.id === selected
      element.setAttribute('aria-pressed', String(active))
      element.style.zIndex = active ? '1' : '0'
      element.style.backgroundColor = active ? '#e9b872' : point.kind === 'saved' ? '#e8ece1' : point.kind === 'skipped' ? '#596c60' : routeColor
      element.style.color = active || point.kind === 'saved' ? '#173d30' : '#fff'
    }
    const point = points.find(item => item.id === selected)
    if (point && map.current) map.current.easeTo({ center: point.position, zoom: Math.max(13, map.current.getZoom()) })
  }, [ready, selected, points])

  useEffect(() => {
    const instance = map.current
    const source = instance?.getSource<GeoJSONSource>(routeSource)
    source?.setData({ type: 'FeatureCollection', features: line ? [{ type: 'Feature', geometry: line, properties: {} }] : [] })
    if (instance && source && line) fit(instance, latest.current.points, line)
  }, [ready, line])

  return <div style={{ position: 'relative', height, width: '100%', borderRadius: 16, overflow: 'hidden',
    border: '1px solid #cad6ca', background: '#e8ece1' }}>
    <div ref={container} role="region" aria-label="Bản đồ tương tác" style={{ position: 'absolute', inset: 0,
      fontFamily: brandFont.regular + ', system-ui, sans-serif' }} />
    <div style={{ position: 'absolute', top: 10, left: 10, right: 62, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'start' }}>
      {ready && <button type="button" style={controlStyle} onClick={() => map.current && fit(map.current, points, line)}>Xem toàn bộ điểm</button>}
      {error && <button type="button" style={controlStyle} onClick={() => { setReady(false); setError(''); setAttempt(value => value + 1) }}>Thử tải lại bản đồ</button>}
      {(!ready || error) && <span role="status" style={{ ...controlStyle, minHeight: 0, cursor: 'inherit', fontSize: 13 }}>
        {error || 'Đang tải bản đồ…'}
      </span>}
    </div>
  </div>
}

function fit(map: Map, points: MapPoint[], line?: RouteLine | null, duration = 280) {
  if (!points.length) return
  const bounds = new LngLatBounds()
  points.forEach(point => bounds.extend(point.position))
  line?.coordinates.forEach(segment => segment.forEach(point => bounds.extend(point)))
  if (bounds.getWest() === bounds.getEast() && bounds.getSouth() === bounds.getNorth()) {
    map.easeTo({ center: points[0].position, zoom: 15, duration })
    return
  }
  const bottom = map.getContainer().clientWidth < 500 ? 80 : 52
  map.fitBounds(bounds, { padding: { top: 65, right: 56, bottom, left: 40 }, maxZoom: 15, duration })
}
