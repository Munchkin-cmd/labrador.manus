'use client'

import { useEffect, useMemo, useState } from 'react'
import { GeoJSON, MapContainer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'

type MapFeature = Feature<Polygon | MultiPolygon>
type MapData = FeatureCollection<Polygon | MultiPolygon>
type MapSource = 'geoboundaries' | 'natural-earth' | 'map-units' | 'map-subunits'

type RawProperties = Record<string, unknown>

type NormalizedProperties = RawProperties & {
  mapCode: string
  mapName: string
  mapId: string
  copy_offset?: number
}

interface DynamicMapProps {
  onRegionClick?: (regionName: string, countryName: string, regionImageUrl?: string | null, regionId?: string | null) => void
  filteredCountryNames?: string[]
  isFilterActive?: boolean
  countryVisuals?: Record<string, { name: string; color: string | null }>
  regionIdsByMapKey?: Record<string, string>
  territoryVisualsByMapKey?: Record<string, { name: string; color: string | null }>
}

/**
 * GeoBoundaries fica em public/geoboundaries.
 * O Natural Earth original fica em Script/maps, mas precisa ser convertido
 * para GeoJSON e copiado para public/natural-earth antes do carregamento.
 */
const MAP_PATHS: Record<MapSource, string[]> = {
  geoboundaries: [
    '/geoboundaries/geoBoundariesCGAZ_ADM0_simplified.geojson',
  ],
  'natural-earth': [
    '/natural-earth/ne_50m_admin_0_countries_lakes.geojson',
  ],
  'map-units': [
    '/natural-earth/ne_50m_admin_0_map_units.geojson',
  ],
  'map-subunits': [
    '/natural-earth/ne_50m_admin_0_map_subunits.geojson',
  ],
}

const SOURCE_LABELS: Record<MapSource, string> = {
  geoboundaries: 'geoBoundaries ADM0 simplificado',
  'natural-earth': 'Natural Earth 1:50m sem lagos de fronteira',
  'map-units': 'Natural Earth Map Units',
  'map-subunits': 'Natural Earth Map Subunits',
}

const COUNTRY_PALETTE = [
  '#2dd4bf', '#60a5fa', '#f59e0b', '#f472b6', '#a78bfa', '#34d399',
  '#fb7185', '#22d3ee', '#facc15', '#c084fc', '#4ade80', '#38bdf8',
  '#fb923c', '#e879f9', '#818cf8', '#84cc16', '#f97316',
]

function colorForCountry(code: string) {
  let hash = 0
  for (let index = 0; index < code.length; index += 1) {
    hash = (hash * 31 + code.charCodeAt(index)) | 0
  }
  return COUNTRY_PALETTE[Math.abs(hash) % COUNTRY_PALETTE.length]
}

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
  // shapeGroup/shapeName/shapeID são os nomes usados pelo arquivo atual do projeto.
  // Os demais cobrem os campos mais comuns do geoBoundaries e do Natural Earth.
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

  return {
    ...properties,
    mapCode,
    mapName,
    mapId,
  }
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

function isAntarctica(properties: NormalizedProperties) {
  const code = String(properties.mapCode ?? '').toUpperCase()
  const name = String(properties.mapName ?? '').toLowerCase()
  return code === 'ATA' || name.includes('antarctica') || name.includes('antártica')
}

function makeMapKey(source: MapSource, properties: NormalizedProperties) {
  return `${source === 'geoboundaries' ? 'ADM0' : 'NE_COUNTRY'}:${properties.mapId}`
}

export default function DynamicMap({
  onRegionClick,
  filteredCountryNames = [],
  isFilterActive = false,
  countryVisuals = {},
  regionIdsByMapKey = {},
  territoryVisualsByMapKey = {},
}: DynamicMapProps) {
  // Começa com uma camada pequena para a página não tentar ler o arquivo
  // geoBoundaries original de centenas de MB logo na abertura.
  const [mapSource, setMapSource] = useState<MapSource>('map-units')
  const [mapData, setMapData] = useState<MapData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [selectedMapKey, setSelectedMapKey] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setSelectedMapKey(null)

    async function load() {
      try {
        let response: Response | null = null

        for (const candidatePath of MAP_PATHS[mapSource]) {
          const candidateResponse = await fetch(candidatePath, { cache: 'no-store' })
          if (candidateResponse.ok) {
            response = candidateResponse
            break
          }
        }

        if (!response) {
          throw new Error(`Não foi possível carregar nenhum arquivo de ${mapSource}. Caminhos testados: ${MAP_PATHS[mapSource].join(', ')}`)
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
  }, [mapSource])

  const centralFeatures = useMemo(
    () => (mapData?.features ?? []).filter((feature) => Number((feature.properties as NormalizedProperties | null)?.copy_offset ?? 0) === 0),
    [mapData],
  )

  const countryCodes = useMemo(() => {
    const values = new Set<string>()
    centralFeatures.forEach((feature) => {
      const properties = (feature.properties ?? {}) as NormalizedProperties
      if (properties.mapCode) values.add(properties.mapCode)
    })
    return Array.from(values).sort()
  }, [centralFeatures])

  const normalizedSearch = search.trim().toUpperCase()
  const filteredCodes = useMemo(
    () => normalizedSearch ? countryCodes.filter((code) => code.includes(normalizedSearch)) : countryCodes,
    [countryCodes, normalizedSearch],
  )
  const filterActive = normalizedSearch.length > 0

  const externalFilterActive = isFilterActive && filteredCountryNames.length > 0
  const externalFilterCodes = useMemo(() => new Set(
    Object.entries(countryVisuals)
      .filter(([, country]) => filteredCountryNames.includes(country.name))
      .map(([code]) => code.toUpperCase()),
  ), [countryVisuals, filteredCountryNames])

  const onEachFeature = (feature: MapFeature, layer: L.Layer) => {
    const properties = (feature.properties ?? {}) as NormalizedProperties
    const mapKey = makeMapKey(mapSource, properties)

    layer.on({
      click: () => {
        const country = countryVisuals[properties.mapCode]
        const territory = territoryVisualsByMapKey[mapKey]
        const regionId = regionIdsByMapKey[mapKey] ?? null

        setSelectedMapKey(mapKey)
        onRegionClick?.(
          properties.mapName,
          country?.name || territory?.name || properties.mapName,
          null,
          regionId,
        )
      },
    })
  }

  if (loading) {
    return <div className="flex h-full items-center justify-center bg-[#080b12] text-xs uppercase tracking-widest text-white/50">Carregando {SOURCE_LABELS[mapSource]}...</div>
  }

  if (error || !mapData) {
    return <div className="flex h-full items-center justify-center bg-[#080b12] p-6 text-center text-sm text-red-300">{error || 'Mapa indisponível.'}</div>
  }

  return (
    <div className="relative h-full w-full bg-[#0b4f71]">
      <div className="absolute left-3 top-3 z-[1000] flex items-center gap-2 rounded-lg border border-white/15 bg-[#07131dcc] p-2 shadow-lg backdrop-blur">
        <button
          type="button"
          onClick={() => setMapSource('geoboundaries')}
          className={`rounded px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide transition ${mapSource === 'geoboundaries' ? 'bg-cyan-400 text-slate-950' : 'text-white/70 hover:bg-white/10'}`}
        >
          geoBoundaries ADM0
        </button>
        <button
          type="button"
          onClick={() => setMapSource('natural-earth')}
          className={`rounded px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide transition ${mapSource === 'natural-earth' ? 'bg-cyan-400 text-slate-950' : 'text-white/70 hover:bg-white/10'}`}
        >
          Natural Earth
        </button>
        <button
          type="button"
          onClick={() => setMapSource('map-units')}
          className={`rounded px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide transition ${mapSource === 'map-units' ? 'bg-cyan-400 text-slate-950' : 'text-white/70 hover:bg-white/10'}`}
        >
          Map Units
        </button>
        <button
          type="button"
          onClick={() => setMapSource('map-subunits')}
          className={`rounded px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide transition ${mapSource === 'map-subunits' ? 'bg-cyan-400 text-slate-950' : 'text-white/70 hover:bg-white/10'}`}
        >
          Map Subunits
        </button>
        <span className="border-l border-white/15 pl-2 text-[10px] text-white/50">{centralFeatures.length} entidades</span>
      </div>

      <MapContainer
        center={[20, 0]}
        zoom={2}
        minZoom={2}
        worldCopyJump
        preferCanvas
        zoomControl
        style={{ height: '100%', width: '100%', background: '#0b4f71' }}
      >
        <GeoJSON
          key={`${mapSource}-${mapData.features.length}-${normalizedSearch}-${Object.keys(countryVisuals).length}`}
          data={mapData}
          onEachFeature={onEachFeature}
          style={(feature) => {
            const properties = (feature?.properties ?? {}) as NormalizedProperties
            const mapKey = makeMapKey(mapSource, properties)
            const country = countryVisuals[properties.mapCode] || territoryVisualsByMapKey[mapKey]
            const isPermanentWhite = isAntarctica(properties)
            const isVisible = (!filterActive || filteredCodes.includes(properties.mapCode))
              && (!externalFilterActive || externalFilterCodes.has(properties.mapCode))

            if (selectedMapKey === mapKey) {
              return { color: '#f8fafc', weight: 2.2, opacity: 1, fillColor: '#ffffff', fillOpacity: 1 }
            }

            if (isPermanentWhite) {
              return { color: '#cbd5e1', weight: 1, opacity: 1, fillColor: '#ffffff', fillOpacity: 1 }
            }

            if (!isVisible) {
              return { color: '#17415a', weight: 0.45, opacity: 0.55, fillColor: '#12364b', fillOpacity: 0.28 }
            }

            return {
              color: '#203746',
              weight: 0.9,
              opacity: 0.95,
              fillColor: country?.color || colorForCountry(properties.mapCode || properties.mapName),
              fillOpacity: 0.72,
            }
          }}
        />
        <FitData features={centralFeatures} />
      </MapContainer>
    </div>
  )
}
