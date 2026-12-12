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

type CountryVisual = {
  name: string
  color: string | null
  id?: string | null
  slug?: string | null
}

type MapSelection = {
  mapKey: string
  regionName: string
  countryName: string
  regionId: string | null
  countryId: string | null
  countrySlug: string | null
  coatOfArmsUrl: string | null
  countryImageUrl: string | null
  regionHref: string | null
  countryHref: string | null
}

interface DynamicMapProps {
  onRegionClick?: (regionName: string, countryName: string, regionImageUrl?: string | null, regionId?: string | null, selection?: MapSelection) => void
  filteredCountryNames?: string[]
  isFilterActive?: boolean
  countryVisuals?: Record<string, CountryVisual>
  regionIdsByMapKey?: Record<string, string>
  regionNamesByMapKey?: Record<string, string>
  regionCoatUrlsByMapKey?: Record<string, string | null>
  countryImageUrlsByMapKey?: Record<string, string | null>
  countryIdsByMapKey?: Record<string, string | null>
  countrySlugsByMapKey?: Record<string, string | null>
  territoryVisualsByMapKey?: Record<string, { name: string; color: string | null }>
}

/**
 * GeoBoundaries fica em public/geoboundaries.
 * O Natural Earth original fica em Script/maps, mas precisa ser convertido
 * para GeoJSON e copiado para public/natural-earth antes do carregamento.
 */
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
  countryVisuals: Record<string, CountryVisual>,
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

function makeMapKey(properties: NormalizedProperties) {
  return properties.naturalEarthKey
}

export default function DynamicMap({
  onRegionClick,
  filteredCountryNames = [],
  isFilterActive = false,
  countryVisuals = {},
  regionIdsByMapKey = {},
  regionNamesByMapKey = {},
  regionCoatUrlsByMapKey = {},
  countryImageUrlsByMapKey = {},
  countryIdsByMapKey = {},
  countrySlugsByMapKey = {},
  territoryVisualsByMapKey = {},
}: DynamicMapProps) {
  // Começa com uma camada pequena para a página não tentar ler o arquivo
  // geoBoundaries original de centenas de MB logo na abertura.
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
        const response = await fetch(MAP_PATH, { cache: 'no-store' })
        if (!response.ok) throw new Error('Não foi possível carregar o mapa Natural Earth.')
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

  const countryCodes = useMemo(() => {
    const values = new Set<string>()
    centralFeatures.forEach((feature) => {
      const properties = (feature.properties ?? {}) as NormalizedProperties
      if (properties.mapCode) values.add(properties.mapCode)
    })
    return Array.from(values).sort()
  }, [centralFeatures])

  const normalizedSearch = search.trim().toUpperCase()
  const filteredCodes = useMemo(() => {
    if (!normalizedSearch) return countryCodes

    return centralFeatures
      .map((feature) => (feature.properties ?? {}) as NormalizedProperties)
      .filter((properties) => (
        properties.mapCode.includes(normalizedSearch)
        || properties.mapName.toUpperCase().includes(normalizedSearch)
      ))
      .map((properties) => properties.mapCode)
      .filter(Boolean)
  }, [centralFeatures, countryCodes, normalizedSearch])
  const filterActive = normalizedSearch.length > 0

  const externalFilterActive = isFilterActive && filteredCountryNames.length > 0
  const externalFilterCodes = useMemo(() => new Set(
    Object.entries(countryVisuals)
      .filter(([, country]) => filteredCountryNames.includes(country.name))
      .map(([code]) => code.toUpperCase()),
  ), [countryVisuals, filteredCountryNames])

  const onEachFeature = (feature: MapFeature, layer: L.Layer) => {
    const properties = (feature.properties ?? {}) as NormalizedProperties
    const mapKey = makeMapKey(properties)

    layer.on({
      click: () => {
        const country = findCountryVisual(properties, countryVisuals)
        const territory = territoryVisualsByMapKey[mapKey]
        const regionId = regionIdsByMapKey[mapKey] ?? null
        const regionName = regionNamesByMapKey[mapKey] || country?.name || territory?.name || properties.mapName
        const countryId = countryIdsByMapKey[mapKey] ?? country?.id ?? null
        const countrySlug = countrySlugsByMapKey[mapKey] ?? country?.slug ?? null
        const coatOfArmsUrl = regionCoatUrlsByMapKey[mapKey] ?? null
        const countryImageUrl = countryImageUrlsByMapKey[mapKey] ?? null
        const nextSelection: MapSelection = {
          mapKey,
          regionName,
          countryName: country?.name || territory?.name || properties.mapName,
          regionId,
          countryId,
          countrySlug,
          coatOfArmsUrl,
          countryImageUrl,
          regionHref: regionId ? `/game/regiao/${regionId}` : null,
          countryHref: countrySlug ? `/game/pais/${countrySlug}` : countryId ? `/game/pais/${countryId}` : null,
        }

        setSelectedMapKey(mapKey)
        onRegionClick?.(
          regionName,
          nextSelection.countryName,
          coatOfArmsUrl,
          regionId,
          nextSelection,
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
      <div className="absolute left-[120px] right-3 top-4 z-[1000] flex max-w-md flex-wrap items-center gap-2 rounded-lg border border-white/15 bg-[#07131dcc] p-2 shadow-lg backdrop-blur">
        <div className="flex min-w-[120px] flex-1 items-center gap-2 rounded-md border border-white/10 bg-black/20 px-2">
          <span className="text-white/40">⌕</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filtrar por país ou código..."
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
        <span className="border-l border-white/15 pl-2 text-[10px] text-white/50">
          {filterActive ? `${filteredCodes.length}/${centralFeatures.length}` : centralFeatures.length} entidades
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
          key={`${mapData.features.length}-${normalizedSearch}-${Object.keys(countryVisuals).length}-${Object.keys(regionNamesByMapKey).length}`}
          data={mapData}
          onEachFeature={onEachFeature}
          style={(feature) => {
            const properties = (feature?.properties ?? {}) as NormalizedProperties
            const mapKey = makeMapKey(properties)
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
