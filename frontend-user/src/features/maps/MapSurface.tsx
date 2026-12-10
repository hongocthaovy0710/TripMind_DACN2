import { useEffect, useMemo, useRef, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { WebView, type WebViewMessageEvent } from 'react-native-webview'
import { Control } from '../../components/TripUI'
import { Text } from '../../components/Typography'
import { colors, space } from '../../theme'
import { MapNotice } from './MapCanvas'
import { rasterStyle, routeColor, type MapSurfaceProps } from './mapStyle'

const pack = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
const cdn = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/'

const script = String.raw`
const send = (type, id) => window.ReactNativeWebView?.postMessage(JSON.stringify({ type, id }));
let points = [], activeMarkers = [], scope, routeLine, loaded = false, hasTile = false;
const map = new maplibregl.Map({ container: 'map', style: BASEMAP, center: CENTER, zoom: 13, maxZoom: 20,
  attributionControl: false, dragRotate: false, pitchWithRotate: false });
map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
function fit() {
  if (!points.length) return;
  const bounds = new maplibregl.LngLatBounds();
  points.forEach(point => bounds.extend(point.position));
  routeLine?.coordinates.forEach(segment => segment.forEach(point => bounds.extend(point)));
  if (bounds.getWest() === bounds.getEast() && bounds.getSouth() === bounds.getNorth()) {
    map.easeTo({ center: points[0].position, zoom: 15 }); return;
  }
  map.fitBounds(bounds, { padding: 52, duration: 280, maxZoom: 15 });
}
window.fitTripMindMap = fit;
map.on('resize', fit);
window.updateTripMindMap = (data) => {
  if (!loaded) return;
  routeLine = data.line;
  const changed = data.scope !== scope;
  if (changed) {
    scope = data.scope;
    points = data.points;
    activeMarkers.forEach(item => item.marker.remove());
    activeMarkers = points.map(point => {
      const button = document.createElement('button');
      button.className = 'marker ' + point.kind;
      button.textContent = point.label;
      button.setAttribute('aria-label', point.title);
      button.onclick = () => send('select', point.id);
      return { point, button, marker: new maplibregl.Marker({ element: button }).setLngLat(point.position).addTo(map) };
    });
  }
  let selected;
  activeMarkers.forEach(({point, button}) => {
    const active = data.selected === point.id;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
    if (active) selected = point;
  });
  if (selected) map.easeTo({ center: selected.position, zoom: Math.max(13, map.getZoom()) });
  else fit();
  map.getSource('route').setData({ type:'FeatureCollection',
    features: data.line ? [{ type:'Feature', properties:{}, geometry:data.line }] : [] });
};
map.on('load', () => {
  map.addSource('route', { type:'geojson', data:{type:'FeatureCollection',features:[]} });
  map.addLayer({ id:'outline', type:'line', source:'route', layout:{'line-join':'round','line-cap':'round'},
    paint:{'line-color':'white','line-width':8} });
  map.addLayer({ id:'path', type:'line', source:'route', layout:{'line-join':'round','line-cap':'round'},
    paint:{'line-color':ROUTE_COLOR,'line-width':5} });
  loaded = true;
  send('ready');
});
map.on('error', () => send('tileError'));
map.on('sourcedata', event => {
  if (!hasTile && event.sourceId === 'basemap' && event.sourceDataType === 'content' && event.tile?.state === 'loaded') {
    hasTile = true; send('tileReady');
  }
});
`

function createDocument(key: string, center: MapSurfaceProps['points'][number]['position']) {
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' ${cdn}maplibre-gl.js; style-src 'unsafe-inline' ${cdn}maplibre-gl.css; connect-src https://maps.geoapify.com; worker-src blob:; img-src data: blob: https://maps.geoapify.com; base-uri 'none'; form-action 'none'">
  <link rel="stylesheet" href="${cdn}maplibre-gl.css" integrity="sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK" crossorigin="anonymous">
  <style>html,body,#map{margin:0;height:100%;width:100%;background:#e8ece1} .marker{width:44px;height:44px;border:3px solid #fff;border-radius:50%;background:#173d30;color:#fff;font:700 14px system-ui;box-shadow:0 2px 8px #173d3065}.marker.saved{background:#e8ece1;color:#173d30}.marker.skipped{background:#596c60}.marker.active{background:#e9b872;color:#173d30;z-index:1}</style>
  </head><body><div id="map" aria-label="Bản đồ tương tác"></div>
  <script src="${cdn}maplibre-gl.js" integrity="sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL" crossorigin="anonymous"></script>
  <script>const BASEMAP=${pack(rasterStyle(key))}, CENTER=${pack(center)}, ROUTE_COLOR=${pack(routeColor)};
  try { ${script} } catch { window.ReactNativeWebView?.postMessage('{"type":"tileError"}'); }</script></body></html>`
}

export default function MapSurface({ points, mapKey, scope, selected, line, select, height }: MapSurfaceProps) {
  const web = useRef<WebView<unknown>>(null)
  const [ready, setReady] = useState(false)
  const [tileReady, setTileReady] = useState(false)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const initialCenter = useRef(points[0].position)
  const source = useMemo(() => ({ html: createDocument(mapKey, initialCenter.current) }), [mapKey])

  useEffect(() => {
    if (!ready) return
    web.current?.injectJavaScript(`window.updateTripMindMap?.(${pack({ points, selected, line, scope })});true;`)
  }, [ready, points, selected, line, scope])

  useEffect(() => {
    if (tileReady) return
    const timer = setTimeout(() => setError(true), 12_000)
    return () => clearTimeout(timer)
  }, [tileReady, attempt])

  function onMessage(event: WebViewMessageEvent) {
    const { data, url } = event.nativeEvent
    if ((url && url !== 'about:blank') || data.length > 512) return
    let message: { type?: unknown; id?: unknown }
    try {
      const parsed: unknown = JSON.parse(data)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return
      message = parsed
    } catch { return }
    if (message.type === 'ready') setReady(true)
    if (message.type === 'tileReady') { setTileReady(true); setError(false) }
    if (message.type === 'tileError') setError(true)
    if (message.type === 'select' && typeof message.id === 'string' && points.some(point => point.id === message.id))
      select(message.id)
  }

  return <View style={[styles.frame, { height }]}>
    <WebView<unknown> key={attempt} ref={web} source={source} originWhitelist={['*']}
      onShouldStartLoadWithRequest={request => request.url === 'about:blank'}
      onMessage={onMessage} onError={() => setError(true)} onHttpError={() => setError(true)}
      setSupportMultipleWindows={false} javaScriptCanOpenWindowsAutomatically={false}
      allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
      sharedCookiesEnabled={false} thirdPartyCookiesEnabled={false} geolocationEnabled={false}
      allowsLinkPreview={false} textInteractionEnabled={false} style={styles.web} />
    <View pointerEvents="box-none" style={styles.controls}>
      {ready && <MapButton label="Xem toàn bộ điểm" press={() => web.current?.injectJavaScript('window.fitTripMindMap?.();true;')} />}
      {error && <MapButton label="Thử tải lại bản đồ" press={() => {
        setReady(false); setTileReady(false); setError(false); setAttempt(value => value + 1)
      }} />}
    </View>
    {(!tileReady || error) && <View pointerEvents="none" style={styles.notice}>
      <MapNotice height={48} loading={!error} message={error ? 'Chưa tải được bản đồ nền.' : 'Đang tải bản đồ…'} />
    </View>}
    <View style={styles.attribution}>
      <Attribution name="Geoapify" url="https://www.geoapify.com/" />
      <Attribution name="© OpenStreetMap" url="https://www.openstreetmap.org/copyright" />
      <Attribution name="OpenMapTiles" url="https://openmaptiles.org/" />
    </View>
  </View>
}

function MapButton({ label, press }: { label: string; press: () => void }) {
  return <Control accessibilityRole="button" onPress={press} style={styles.button}><Text style={styles.credit}>{label}</Text></Control>
}

function Attribution({ name, url }: { name: string; url: string }) {
  return <Text accessibilityRole="link" onPress={() => { void Linking.openURL(url).catch(() => undefined) }} style={styles.credit}>{name}</Text>
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.tint },
  web: { backgroundColor: colors.tint }, controls: { position: 'absolute', top: 10, left: 10, right: 54,
    flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm,
    backgroundColor: colors.paper, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
  notice: { position: 'absolute', bottom: 37, left: 8, right: 8 },
  attribution: { position: 'absolute', bottom: 0, right: 0, flexDirection: 'row', flexWrap: 'wrap',
    paddingHorizontal: space.xs, paddingVertical: 4, gap: space.xs, backgroundColor: colors.paper },
  credit: { color: colors.dark, fontSize: 11 },
})
