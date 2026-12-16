'use client'

import { useEffect, useMemo, useState } from 'react'
import { GeoJSON, MapContainer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import type {
  Feature,
  FeatureCollection,
  MultiPolygon,
  Polygon,
} from 'geojson'
import { supabase } from '@/lib/supabase/client'

type MapFeature = Feature<Polygon | MultiPolygon>
type MapData = FeatureCollection<Polygon | MultiPolygon>
type RawProperties = Record<string, unknown>
type CoordinateTree = number[] | CoordinateTree[]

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
  countryId?: string | null
  countrySlug?: string | null
}

type CountryColorRow = {
  id: number
  name: string
  slug: string | null
  color: string | null
}

type MapTerritoryRow = {
  map_key: string | null
  owner_country_id: number | null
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
  onRegionClick?: (
    regionName: string,
    countryName: string,
    regionImageUrl?: string | null,
    regionId?: string | null,
    selection?: MapSelection,
  ) => void
  filteredCountryNames?: string[]
  isFilterActive?: boolean
  countryVisuals?: Record<string, CountryVisual>
  regionIdsByMapKey?: Record<string, string>
  regionNamesByMapKey?: Record<string, string>
  regionCoatUrlsByMapKey?: Record<string, string | null>
  regionCountryIdsByMapKey?: Record<string, string | null>
  countryImageUrlsByMapKey?: Record<string, string | null>
  countryIdsByMapKey?: Record<string, string | null>
  countrySlugsByMapKey?: Record<string, string | null>
  territoryVisualsByMapKey?: Record<
    string,
    { name: string; color: string | null; countryId?: string | null; countrySlug?: string | null }
  >
}

const MAP_PATH =
  '/natural-earth/ne_50m_admin_0_countries_lakes.geojson'

function firstText(properties: RawProperties, keys: string[]) {
  for (const key of keys) {
    const value = properties[key]
    if (
      value !== undefined &&
      value !== null &&
      String(value).trim()
    ) {
      return String(value).trim()
    }
  }
  return ''
}

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
}

function normalizeProperties(
  properties: RawProperties = {},
): NormalizedProperties {
  const mapCode = firstText(properties, [
    'shapeGroup',
    'ISO_A3',
    'ADM0_A3',
    'SOV_A3',
    'SU_A3',
    'GID_0',
    'GID_0_code',
    'iso_3166_1_alpha_3',
    'ISO3',
    'country_code',
  ]).toUpperCase()

  const mapName =
    firstText(properties, [
      'shapeName',
      'NAME_LONG',
      'NAME_EN',
      'NAME',
      'ADMIN',
      'name',
      'country',
      'COUNTRY',
      'parent_name',
    ]) || 'País sem nome'

  const mapId =
    firstText(properties, [
      'shapeID',
      'GID_0',
      'ADM0_A3',
      'ISO_A3',
      'id',
      'ID',
    ]) || mapCode || mapName

  const naturalEarthAdminCode = firstText(properties, [
    'ADM0_A3',
    'ISO_A3',
    'SOV_A3',
    'shapeGroup',
  ]).toUpperCase()

  const naturalEarthCountryCode = firstText(properties, [
    'ISO_A2',
    'ISO_A3',
    'ADM0_A3',
  ]).toUpperCase()

  return {
    ...properties,
    mapCode,
    mapName,
    mapId,
    naturalEarthKey: `natural-earth:${
      naturalEarthAdminCode || mapId
    }:${naturalEarthCountryCode || mapCode}`,
  }
}

function findCountryVisual(
  properties: NormalizedProperties,
  countryVisuals: Record<string, CountryVisual>,
) {
  const codes = [
    properties.mapCode,
    firstText(properties, [
      'ISO_A3',
      'ADM0_A3',
      'SOV_A3',
      'SU_A3',
      'GID_0',
      'shapeGroup',
    ]),
  ]
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean)

  for (const code of codes) {
    const visual = countryVisuals[code]
    if (visual) return visual
  }

  const normalizedMapName = normalizeText(properties.mapName)
  for (const [key, visual] of Object.entries(countryVisuals)) {
    if (normalizeText(key) === normalizedMapName) return visual
    if (normalizeText(visual.name) === normalizedMapName) return visual
  }

  return undefined
}

function isPosition(value: CoordinateTree): value is number[] {
  return (
    Array.isArray(value) &&
    (value.length === 0 || typeof value[0] === 'number')
  )
}

function shiftFeatureLongitude(
  feature: MapFeature,
  offset: number,
): MapFeature {
  const geometry = feature.geometry
  const coordinates = geometry.coordinates as CoordinateTree
  const shiftedCoordinates = shiftCoordinatesWithOffset(coordinates, offset)

  const properties = {
    ...(feature.properties ?? {}),
    copy_offset: offset,
  }

  if (geometry.type === 'Polygon') {
    return {
      ...feature,
      properties,
      geometry: {
        ...geometry,
        coordinates: shiftedCoordinates as Polygon['coordinates'],
      },
    }
  }

  return {
    ...feature,
    properties,
    geometry: {
      ...geometry,
      coordinates: shiftedCoordinates as MultiPolygon['coordinates'],
    },
  }
}

function shiftCoordinatesWithOffset(
  coordinates: CoordinateTree,
  offset: number,
): CoordinateTree {
  if (isPosition(coordinates)) {
    if (coordinates.length === 0) return coordinates
    return [coordinates[0] + offset, ...coordinates.slice(1)]
  }
  return coordinates.map((child) =>
    shiftCoordinatesWithOffset(child, offset),
  )
}

function FitData({ features }: { features: MapFeature[] }) {
  const map = useMap()

  useEffect(() => {
    const collection: FeatureCollection<Polygon | MultiPolygon> = {
      type: 'FeatureCollection',
      features,
    }
    const bounds = L.geoJSON(collection).getBounds()

    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: [24, 24],
        maxZoom: features.length === 1 ? 8 : 3,
      })
    } else {
      map.fitBounds(
        [
          [-60, -180],
          [85, 180],
        ],
        { padding: [12, 12] },
      )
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
  regionCountryIdsByMapKey = {},
  countryImageUrlsByMapKey = {},
  countryIdsByMapKey = {},
  countrySlugsByMapKey = {},
  territoryVisualsByMapKey = {},
}: DynamicMapProps) {
  const [mapData, setMapData] = useState<MapData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [selectedMapKey, setSelectedMapKey] = useState<string | null>(null)
  const [databaseCountryVisuals, setDatabaseCountryVisuals] = useState<
    Record<string, CountryVisual>
  >({})
  const [databaseTerritoryVisuals, setDatabaseTerritoryVisuals] = useState<
    Record<string, CountryVisual>
  >({})

  useEffect(() => {
    let cancelled = false

    async function loadCountryVisuals() {
      const [countriesResult, territoriesResult] = await Promise.all([
        supabase.from('countries').select('id, name, slug, color'),
        supabase
          .from('map_territories')
          .select('map_key, owner_country_id'),
      ])

      if (countriesResult.error) {
        console.error(
          'Erro ao carregar cores dos países:',
          countriesResult.error,
        )
      }
      if (territoriesResult.error) {
        console.error(
          'Erro ao carregar vínculos dos territórios:',
          territoriesResult.error,
        )
      }

      if (cancelled) return

      const countries: CountryColorRow[] = countriesResult.data ?? []
      const territories: MapTerritoryRow[] = territoriesResult.data ?? []
      const countriesById = new Map<number, CountryVisual>()

      for (const country of countries) {
        countriesById.set(country.id, {
          name: country.name,
          color: country.color,
          id: String(country.id),
          slug: country.slug,
          countryId: String(country.id),
          countrySlug: country.slug,
        })
      }

      const visualsByMapKey: Record<string, CountryVisual> = {}
      for (const territory of territories) {
        if (
          territory.map_key === null ||
          territory.owner_country_id === null
        ) {
          continue
        }
        const country = countriesById.get(territory.owner_country_id)
        if (!country) continue
        visualsByMapKey[territory.map_key] = country
      }

      const visualsByCode: Record<string, CountryVisual> = {}
      for (const country of countries) {
        const visual: CountryVisual = {
          name: country.name,
          color: country.color,
          id: String(country.id),
          slug: country.slug,
          countryId: String(country.id),
          countrySlug: country.slug,
        }
        if (country.slug) {
          visualsByCode[country.slug.trim().toUpperCase()] = visual
        }
        visualsByCode[normalizeText(country.name)] = visual
      }

      setDatabaseCountryVisuals(visualsByCode)
      setDatabaseTerritoryVisuals(visualsByMapKey)
    }

    void loadCountryVisuals()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setSelectedMapKey(null)

    async function loadMap() {
      try {
        const response = await fetch(MAP_PATH, { cache: 'no-store' })
        if (!response.ok) {
          throw new Error('Não foi possível carregar o mapa Natural Earth.')
        }
        const parsed = (await response.json()) as MapData
        if (
          parsed.type !== 'FeatureCollection' ||
          !Array.isArray(parsed.features)
        ) {
          throw new Error(
            'O arquivo não é uma FeatureCollection GeoJSON válida.',
          )
        }

        const central = parsed.features
          .filter((feature) => Boolean(feature.geometry))
          .map((feature) => ({
            ...feature,
            properties: normalizeProperties(
              (feature.properties ?? {}) as RawProperties,
            ),
          })) as MapFeature[]

        const wrappedFeatures = central.flatMap((feature) => [
          {
            ...feature,
            properties: {
              ...(feature.properties ?? {}),
              copy_offset: 0,
            },
          },
          shiftFeatureLongitude(feature, 360),
          shiftFeatureLongitude(feature, -360),
        ])

        if (!cancelled) {
          setMapData({ ...parsed, features: wrappedFeatures })
        }
      } catch (reason: unknown) {
        if (!cancelled) {
          setMapData(null)
          setError(
            reason instanceof Error
              ? reason.message
              : 'Erro ao carregar o mapa.',
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadMap()
    return () => {
      cancelled = true
    }
  }, [])

  const effectiveCountryVisuals = useMemo(
    () => ({
      ...databaseCountryVisuals,
      ...countryVisuals,
    }),
    [databaseCountryVisuals, countryVisuals],
  )

  const effectiveTerritoryVisuals = useMemo(
    () => ({
      ...databaseTerritoryVisuals,
      ...territoryVisualsByMapKey,
    }),
    [databaseTerritoryVisuals, territoryVisualsByMapKey],
  )

  const centralFeatures = useMemo(
    () =>
      (mapData?.features ?? []).filter(
        (feature) =>
          Number(
            (feature.properties as NormalizedProperties | null)
              ?.copy_offset ?? 0,
          ) === 0,
      ),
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
      .filter(
        (properties) =>
          properties.mapCode.includes(normalizedSearch) ||
          normalizeText(properties.mapName).includes(normalizedSearch),
      )
      .map((properties) => properties.mapCode)
      .filter(Boolean)
  }, [centralFeatures, countryCodes, normalizedSearch])

  const filterActive = normalizedSearch.length > 0
  const externalFilterActive =
    isFilterActive && filteredCountryNames.length > 0

  const filteredNamesNormalized = useMemo(
    () => new Set(filteredCountryNames.map(normalizeText)),
    [filteredCountryNames],
  )

  const externalFilterMapKeys = useMemo(() => {
    const keys = new Set<string>()
    if (!externalFilterActive) return keys

    for (const feature of centralFeatures) {
      const properties = (feature.properties ?? {}) as NormalizedProperties
      const visual = findCountryVisual(properties, effectiveCountryVisuals)
      const visualNameMatch = visual
        ? filteredNamesNormalized.has(normalizeText(visual.name))
        : false
      const mapNameMatch = filteredNamesNormalized.has(
        normalizeText(properties.mapName),
      )
      const territory = effectiveTerritoryVisuals[properties.naturalEarthKey]
      const territoryMatch = territory
        ? filteredNamesNormalized.has(normalizeText(territory.name))
        : false

      if (visualNameMatch || mapNameMatch || territoryMatch) {
        keys.add(properties.naturalEarthKey)
      }
    }
    return keys
  }, [
    centralFeatures,
    effectiveCountryVisuals,
    effectiveTerritoryVisuals,
    filteredNamesNormalized,
    externalFilterActive,
  ])

  const onEachFeature = (feature: MapFeature, layer: L.Layer) => {
    const properties = (feature.properties ?? {}) as NormalizedProperties
    const mapKey = makeMapKey(properties)

    layer.on({
      click: () => {
        const country = findCountryVisual(
          properties,
          effectiveCountryVisuals,
        )
        const territory = effectiveTerritoryVisuals[mapKey]
        const regionId = regionIdsByMapKey[mapKey] ?? null
        const regionCountryId = regionCountryIdsByMapKey[mapKey] ?? null

        const countryId =
          regionCountryId ??
          countryIdsByMapKey[mapKey] ??
          country?.countryId ??
          country?.id ??
          territory?.countryId ??
          null

        const countrySlug =
          countrySlugsByMapKey[mapKey] ??
          country?.countrySlug ??
          country?.slug ??
          territory?.countrySlug ??
          null

        const regionName =
          regionNamesByMapKey[mapKey] ||
          country?.name ||
          territory?.name ||
          properties.mapName

        const countryName =
          country?.name || territory?.name || properties.mapName

        const coatOfArmsUrl = regionCoatUrlsByMapKey[mapKey] ?? null
        const countryImageUrl = countryImageUrlsByMapKey[mapKey] ?? null

        const nextSelection: MapSelection = {
          mapKey,
          regionName,
          countryName,
          regionId,
          countryId,
          countrySlug,
          coatOfArmsUrl,
          countryImageUrl,
          regionHref: regionId ? `/game/regiao/${regionId}` : null,
          countryHref: countrySlug
            ? `/game/pais/${countrySlug}`
            : countryId
              ? `/game/pais/${countryId}`
              : null,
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
    return (
      <div className="flex h-full items-center justify-center bg-[#080b12] text-xs uppercase tracking-widest text-white/50">
        Carregando Natural Earth...
      </div>
    )
  }

  if (error || !mapData) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080b12] p-6 text-center text-sm text-red-300">
        {error || 'Mapa indisponível.'}
      </div>
    )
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
          {filterActive
            ? `${filteredCodes.length}/${centralFeatures.length}`
            : centralFeatures.length}{' '}
          entidades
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
          key={`map-${mapData.features.length}`}
          data={mapData}
          onEachFeature={onEachFeature}
          style={(feature) => {
            const properties = (feature?.properties ?? {}) as NormalizedProperties
            const mapKey = makeMapKey(properties)
            const country =
              findCountryVisual(properties, effectiveCountryVisuals) ??
              effectiveTerritoryVisuals[mapKey]

            const visibleBySearch =
              !filterActive || filteredCodes.includes(properties.mapCode)
            const visibleByExternal =
              !externalFilterActive || externalFilterMapKeys.has(mapKey)
            const isVisible = visibleBySearch && visibleByExternal

            if (selectedMapKey === mapKey) {
              return {
                color: '#f8fafc',
                weight: 2.2,
                opacity: 1,
                fillColor: '#ffffff',
                fillOpacity: 1,
              }
            }

            if (!isVisible) {
              return {
                color: '#0f2b3d',
                weight: 0.5,
                opacity: 0.35,
                fillColor: country?.color || '#475569',
                fillOpacity: 0.28,
              }
            }

            return {
              color: externalFilterActive || filterActive ? '#f1f5f9' : '#203746',
              weight: externalFilterActive || filterActive ? 1.4 : 0.9,
              opacity: 0.95,
              fillColor: country?.color || '#64748b',
              fillOpacity: externalFilterActive || filterActive ? 0.88 : 0.72,
            }
          }}
        />
        <FitData features={centralFeatures} />
      </MapContainer>
    </div>
  )
}