'use client'

import { useEffect, useMemo, useState } from 'react'
import { GeoJSON, MapContainer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'

type MapFeature = Feature<Polygon | MultiPolygon>
type MapData = FeatureCollection<Polygon | MultiPolygon>

type RawProperties = Record<string, unknown>

type NormalizedProperties = RawProperties & {
  mapCode: string
  mapName: string
  mapId: string
  naturalEarthKey: string
  copy_offset?: number
}

interface DynamicMapProps {
  onRegionClick?: (regionName: string, countryName: string, regionImageUrl?: string | null, regionId?: string | null) => void
  filteredCountryNames?: string[]
  isFilterActive?: boolean
  countryVisuals?: Record<string, { name: string; color: string | null }>
  regionIdsByMapKey?: Record<string, string>
  regionNamesByMapKey?: Record<string, string>
  territoryVisualsByMapKey?: Record<string, { name: string; color: string | null }>
}

const MAP_PATH = '/natural-earth/ne_50m_admin_0_countries_lakes.geojson'

function firstText(properties: RawProperties, keys: string[]) {
  for (const key of keys) {
    const value = properties[key]
    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value).trim()
    }
  }
  return ''
}

function normalizeProperties(properties: RawProperties = {}): NormalizedProperties {
  const mapCode = firstText(properties, [
    'shapeGroup', 'ISO_A3', 'ADM0_A3', 'SOV_A3', 'SU_A3',
    'GID_0', 'GID_0_code', 'iso_3166_1_alpha_3', 'ISO3', 'country_code',
  ]).toUpperCase()

  const mapName = firstText(properties, [
    'shapeName', 'NAME_LONG', 'NAME_EN', 'NAME', 'ADMIN', 'name',
    'country', 'COUNTRY', 'parent_name',
  ]) || 'País sem nome'

  const mapId = firstText(properties, [
    'shapeID', 'GID_0', 'ADM0_A3', 'ISO_A3', 'id', 'ID',
  ]) || mapCode || mapName

  const naturalEarthAdminCode = firstText(properties, ['ADM0_A3', 'ISO_A3', 'SOV_A3', 'shapeGroup']).toUpperCase()
  const naturalEarthCountryCode = firstText(properties, ['ISO_A2', 'ISO_A3', 'ADM0_A3']).toUpperCase()

  return {
    ...properties,
    mapCode,
    mapName,
    mapId,
    naturalEarthKey: `natural-earth:${naturalEarthAdminCode || mapId}:${naturalEarthCountryCode || mapCode}`,
  }
}

function findCountryVisual(
  properties: NormalizedProperties,
  countryVisuals: Record<string, { name: string; color: string | null }>,
) {
  const codes = [
    properties.mapCode,
    firstText(properties, ['ISO_A3', 'ADM0_A3', 'SOV_A3', 'SU_A3', 'GID_0', 'shapeGroup']),
  ]
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean)

  for (const code of codes) {
    const visual = countryVisuals[code]
    if (visual) return visual
  }

  return undefined
}

function shiftFeatureLongitude(feature: MapFeature, offset: number): MapFeature {
  const geometry = feature.geometry
  const shiftPosition = (position: number[]) => [position[0] + offset, ...position.slice(1)]
  const shiftCoordinates = (coordinates: any): any => {
    if (typeof coordinates?.[0] === 'number') return shiftPosition(coordinates)
    return coordinates.map(shiftCoordinates)
  }

  return {
    ...feature,
    properties: { ...(feature.properties ?? {}), copy_offset: offset },
    geometry: {
      ...geometry,
      coordinates: shiftCoordinates((geometry as any).coordinates),
    } as typeof geometry,
  }
}

function FitData({ features }: { features: MapFeature[] }) {
  const map = useMap()

  useEffect(() => {
    const bounds = L.geoJSON({
      type: 'FeatureCollection',
      features,
    } as any).getBounds()

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: features.length === 1 ? 8 : 3 })
    } else {
      map.fitBounds([[-60, -180], [85, 180]], { padding: [12, 12] })
    }
  }, [features, map])

  return null
}

export default function DynamicMap({
  onRegionClick,
  filteredCountryNames = [],
  isFilterActive = false,
  countryVisuals = {},
  regionIdsByMapKey = {},
  regionNamesByMapKey = {},
  territoryVisualsByMapKey = {},
}: DynamicMapProps) {
  const [mapData, setMapData] = useState<MapData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedMapKey, setSelectedMapKey] = useState<string | null>(null)
  
  const [search, setSearch] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setSelectedMapKey(null)

    async function load() {
      try {
        const response = await fetch(MAP_PATH, { cache: 'no-store' })

        if (!response.ok) {
          throw new Error(`Não foi possível carregar o mapa.`)
        }

        const parsed = await response.json() as MapData
        if (parsed.type !== 'FeatureCollection' || !Array.isArray(parsed.features)) {
          throw new Error('O arquivo não é uma FeatureCollection GeoJSON válida.')
        }

        const central = parsed.features
          .filter((feature) => Boolean(feature.geometry))
          .map((feature) => ({
            ...feature,
            properties: normalizeProperties((feature.properties ?? {}) as RawProperties),
          })) as MapFeature[]

        const wrappedFeatures = central.flatMap((feature) => [
          { ...feature, properties: { ...(feature.properties ?? {}), copy_offset: 0 } },
          shiftFeatureLongitude(feature, 360),
          shiftFeatureLongitude(feature, -360),
        ])

        if (!cancelled) setMapData({ ...parsed, features: wrappedFeatures })
      } catch (reason) {
        if (!cancelled) {
          setMapData(null)
          setError(reason instanceof Error ? reason.message : 'Erro ao carregar o mapa.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [])

  const centralFeatures = useMemo(
    () => (mapData?.features ?? []).filter((feature) => Number((feature.properties as NormalizedProperties | null)?.copy_offset ?? 0) === 0),
    [mapData],
  )

  const normalizedSearch = search.trim().toUpperCase()
  const filteredCodes = useMemo(() => {
    if (!normalizedSearch) return []

    return centralFeatures
      .map((feature) => (feature.properties ?? {}) as NormalizedProperties)
      .filter((properties) => (
        properties.mapCode.includes(normalizedSearch)
        || properties.mapName.toUpperCase().includes(normalizedSearch)
      ))
      .map((properties) => properties.mapCode)
      .filter(Boolean)
  }, [centralFeatures, normalizedSearch])
  
  const filterActive = normalizedSearch.length > 0

  const externalFilterActive = isFilterActive && filteredCountryNames.length > 0
  const externalFilterCodes = useMemo(() => new Set(
    Object.entries(countryVisuals)
      .filter(([, country]) => filteredCountryNames.includes(country.name))
      .map(([code]) => code.toUpperCase()),
  ), [countryVisuals, filteredCountryNames])

  const onEachFeature = (feature: MapFeature, layer: L.Layer) => {
    const properties = (feature.properties ?? {}) as NormalizedProperties
    const mapKey = properties.naturalEarthKey

    layer.on({
      click: () => {
        const country = findCountryVisual(properties, countryVisuals)
        const territory = territoryVisualsByMapKey[mapKey]
        const regionId = regionIdsByMapKey[mapKey] ?? null
        const regionName = regionNamesByMapKey[mapKey] || country?.name || territory?.name || properties.mapName

        setSelectedMapKey(mapKey)
        onRegionClick?.(
          regionName,
          country?.name || territory?.name || properties.mapName,
          null,
          regionId,
        )
      },
    })
  }

  if (loading) {
    return <div className="flex h-full items-center justify-center bg-[#080b12] text-xs uppercase tracking-widest text-white/50">Carregando Natural Earth...</div>
  }

  if (error || !mapData) {
    return <div className="flex h-full items-center justify-center bg-[#080b12] p-6 text-center text-sm text-red-300">{error || 'Mapa indisponível.'}</div>
  }

  return (
    <div className="relative h-full w-full bg-[#0b4f71]">
      
      {/* ✅ BARRA SUPERIOR: Ajustada para não bater no botão voltar */}
      <div className="absolute left-[120px] right-3 top-4 z-[1000] flex items-center gap-2 rounded-lg border border-white/15 bg-[#07131dcc] p-2 shadow-lg backdrop-blur max-w-sm md:max-w-md">
        <div className="flex min-w-[120px] flex-1 items-center gap-2 rounded-md border border-white/10 bg-black/20 px-2">
          <span className="text-white/40">⌕</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filtrar por país..."
            className="w-full bg-transparent py-1.5 text-xs text-white outline-none placeholder:text-white/35"
            aria-label="Filtrar países"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="px-1 text-xs text-white/50 hover:text-white"
              aria-label="Limpar filtro"
            >
              ×
            </button>
          )}
        </div>
        
        <span className="px-1 text-[10px] text-white/50 font-mono tracking-widest border-l border-white/15 shrink-0">
          {filterActive ? `${filteredCodes.length}/${centralFeatures.length}` : centralFeatures.length}
        </span>
      </div>

      <MapContainer
        center={[20, 0]}
        zoom={2}
        minZoom={2}
        worldCopyJump
        preferCanvas
        zoomControl={false}
        style={{ height: '100%', width: '100%', background: '#0b4f71' }}
      >
        <GeoJSON
          key={`${mapData.features.length}-${Object.keys(countryVisuals).length}-${Object.keys(regionNamesByMapKey).length}-${normalizedSearch}`}
          data={mapData}
          onEachFeature={onEachFeature}
          style={(feature) => {
            const properties = (feature?.properties ?? {}) as NormalizedProperties
            const mapKey = properties.naturalEarthKey
            const country = findCountryVisual(properties, countryVisuals) || territoryVisualsByMapKey[mapKey]
            
            const isVisible = (!filterActive || filteredCodes.includes(properties.mapCode))
              && (!externalFilterActive || externalFilterCodes.has(properties.mapCode))

            if (selectedMapKey === mapKey) {
              return { color: '#f8fafc', weight: 2.2, opacity: 1, fillColor: '#ffffff', fillOpacity: 1 }
            }

            if (!isVisible) {
              return { color: '#17415a', weight: 0.45, opacity: 0.55, fillColor: '#12364b', fillOpacity: 0.28 }
            }

            return {
              color: '#203746',
              weight: 0.9,
              opacity: 0.95,
              fillColor: country?.color || '#64748b',
              fillOpacity: 0.72,
            }
          }}
        />
        <FitData features={centralFeatures} />
      </MapContainer>
    </div>
  )
}