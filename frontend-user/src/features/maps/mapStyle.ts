import type { Coordinate, RouteLine } from '../../services/maps'
import { colors } from '../../theme'

export type Marker = { id: string; title: string; position: Coordinate; label: string; kind: 'stop' | 'saved' | 'skipped' }
export type MapSurfaceProps = {
  points: Marker[]
  line?: RouteLine | null
  selected?: string
  select: (id: string) => void
  scope: string
  height: number
  mapKey: string
  onMapError?: () => void
}

export const mapKey = process.env.EXPO_PUBLIC_GEOAPIFY_MAP_KEY?.trim() ?? ''
export const mapAttribution = '© <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a>'
export const routeColor = colors.dark

export function rasterStyle(key: string) {
  return {
    version: 8 as const,
    sources: {
      basemap: {
        type: 'raster' as const, tiles: ['https://maps.geoapify.com/v1/tile/osm-bright-smooth/{z}/{x}/{y}.png?apiKey=' + encodeURIComponent(key)],
        tileSize: 256, maxzoom: 20, attribution: mapAttribution,
      },
    },
    layers: [{ id: 'basemap', type: 'raster' as const, source: 'basemap' }],
  }
}
