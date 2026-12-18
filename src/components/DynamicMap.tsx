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
  iso3: string
  mapName: string
  mapId: string
  copy_offset?: number
}

type CountryVisual = {
  name: string
  color: string | null
  id?: string | null
  slug?: string | null
}

type CountryColorRow = {
  id: number
  name: string
  slug: string | null
  color: string | null
}

type RegionRow = {
  id: string
  country_id: number | null
  iso3: string | null
  name: string | null
  coat_of_arms_source_url: string | null
}

type MapSelection = {
  iso3: string
  regionName: string
  countryName: string
  regionId: string | null
  countryId: string | null
  countrySlug: string | null
  coatOfArmsUrl: string | null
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

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
}

function normalizeProperties(properties: RawProperties = {}): NormalizedProperties {
  function pickIso3(): string {
    const candidates = [
      properties.ISO_A3,
      properties.ADM0_A3,
      properties.SOV_A3,
      properties.SU_A3,
      properties.GID_0,
      properties.shapeGroup,
      properties.iso_3166_1_alpha_3,
      properties.ISO3,
    ]
    for (const c of candidates) {
      const v = c !== undefined && c !== null ? String(c).trim().toUpperCase() : ''
      if (/^[A-Z]{3}$/.test(v) && v !== '-99') return v
    }
    return ''
  }

  const iso3 = pickIso3()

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
    ]) || iso3 || mapName

  return { ...properties, iso3, mapName, mapId }
}

function findCountryVisual(
  properties: NormalizedProperties,
  countryVisuals: Record<string, CountryVisual>,
) {
  const codes = [
    properties.iso3,
    firstText(properties, [
      'ISO_A3',
      'ADM0_A3',
      'SOV_A3',
      'SU_A3',
      'GID_0',
      'shapeGroup',
    ]),
  ]
    .map((c) => c.trim().toUpperCase())
    .filter((c) => c && c !== '-99')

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

function shiftFeatureLongitude(feature: MapFeature, offset: number): MapFeature {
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
  return coordinates.map((child) => shiftCoordinatesWithOffset(child, offset))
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

export default function DynamicMap({
  onRegionClick,
  filteredCountryNames = [],
  isFilterActive = false,
  countryVisuals = {},
}: DynamicMapProps) {
  const [mapData, setMapData] = useState<MapData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [selectedIso3, setSelectedIso3] = useState<string | null>(null)

  const [databaseCountryVisuals, setDatabaseCountryVisuals] = useState<
    Record<string, CountryVisual>
  >({})

  // ✅ REGIÕES por country_id (fonte confiável) e por iso3 (fallback)
  const [regionsByCountryId, setRegionsByCountryId] = useState<Record<string, RegionRow[]>>({})
  const [regionsByIso3, setRegionsByIso3] = useState<Record<string, RegionRow[]>>({})

  useEffect(() => {
    let cancelled = false

    async function loadData() {
      const [countriesResult, regionsResult] = await Promise.all([
        supabase.from('countries').select('id, name, slug, color'),
        supabase.from('regions').select('id, country_id, iso3, name, coat_of_arms_source_url'),
      ])

      if (countriesResult.error) console.error('Erro ao carregar cores dos países:', countriesResult.error)
      if (regionsResult.error) console.error('Erro ao carregar regiões:', regionsResult.error)
      if (cancelled) return

      const countries: CountryColorRow[] = countriesResult.data ?? []
      const regions: RegionRow[] = regionsResult.data ?? []

      const countryById = new Map<number, CountryColorRow>()
      for (const c of countries) countryById.set(c.id, c)

      const visualsByCode: Record<string, CountryVisual> = {}
      for (const country of countries) {
        const visual: CountryVisual = {
          name: country.name,
          color: country.color,
          id: String(country.id),
          slug: country.slug,
        }
        if (country.slug) {
          const iso = country.slug.split('-').pop()
          if (iso && /^[A-Za-z]{3}$/.test(iso)) visualsByCode[iso.toUpperCase()] = visual
        }
        visualsByCode[normalizeText(country.name)] = visual
      }

      // ✅ Também indexa pelo iso3 das regiões → país
      for (const r of regions) {
        if (!r.iso3 || r.country_id == null) continue
        const c = countryById.get(r.country_id)
        if (!c) continue
        const key = r.iso3.toUpperCase()
        if (!visualsByCode[key]) {
          visualsByCode[key] = {
            name: c.name,
            color: c.color,
            id: String(c.id),
            slug: c.slug,
          }
        }
      }

      const byCountryId: Record<string, RegionRow[]> = {}
      const byIso3: Record<string, RegionRow[]> = {}
      for (const r of regions) {
        if (r.country_id != null) {
          const k = String(r.country_id)
          if (!byCountryId[k]) byCountryId[k] = []
          byCountryId[k].push(r)
        }
        if (r.iso3) {
          const k = r.iso3.toUpperCase()
          if (!byIso3[k]) byIso3[k] = []
          byIso3[k].push(r)
        }
      }

      setDatabaseCountryVisuals(visualsByCode)
      setRegionsByCountryId(byCountryId)
      setRegionsByIso3(byIso3)
    }

    void loadData()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setSelectedIso3(null)

    async function loadMap() {
      try {
        const response = await fetch(MAP_PATH, { cache: 'no-store' })
        if (!response.ok) throw new Error('Não foi possível carregar o mapa Natural Earth.')
        const parsed = (await response.json()) as MapData
        if (parsed.type !== 'FeatureCollection' || !Array.isArray(parsed.features)) {
          throw new Error('O arquivo não é uma FeatureCollection GeoJSON válida.')
        }

        const central = parsed.features
          .filter((f) => Boolean(f.geometry))
          .map((f) => ({
            ...f,
            properties: normalizeProperties((f.properties ?? {}) as RawProperties),
          })) as MapFeature[]

        const wrappedFeatures = central.flatMap((f) => [
          { ...f, properties: { ...(f.properties ?? {}), copy_offset: 0 } },
          shiftFeatureLongitude(f, 360),
          shiftFeatureLongitude(f, -360),
        ])

        if (!cancelled) setMapData({ ...parsed, features: wrappedFeatures })
      } catch (reason: unknown) {
        if (!cancelled) {
          setMapData(null)
          setError(reason instanceof Error ? reason.message : 'Erro ao carregar o mapa.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadMap()
    return () => { cancelled = true }
  }, [])

  const effectiveCountryVisuals = useMemo(() => {
    const merged: Record<string, CountryVisual> = { ...databaseCountryVisuals }
    for (const [key, visual] of Object.entries(countryVisuals)) {
      const existing = merged[key]
      if (!existing || visual.color) merged[key] = visual
    }
    return merged
  }, [databaseCountryVisuals, countryVisuals])

  const centralFeatures = useMemo(
    () =>
      (mapData?.features ?? []).filter(
        (f) =>
          Number((f.properties as NormalizedProperties | null)?.copy_offset ?? 0) === 0,
      ),
    [mapData],
  )

  const normalizedSearch = search.trim().toUpperCase()

  const filteredCodes = useMemo(() => {
    if (!normalizedSearch) return null
    return new Set(
      centralFeatures
        .map((f) => (f.properties ?? {}) as NormalizedProperties)
        .filter(
          (p) =>
            p.iso3.includes(normalizedSearch) ||
            normalizeText(p.mapName).includes(normalizedSearch),
        )
        .map((p) => p.iso3)
        .filter(Boolean),
    )
  }, [centralFeatures, normalizedSearch])

  const filterActive = normalizedSearch.length > 0
  const externalFilterActive = isFilterActive && filteredCountryNames.length > 0

  const filteredNamesNormalized = useMemo(
    () => new Set(filteredCountryNames.map(normalizeText)),
    [filteredCountryNames],
  )

  const externalFilterIso3 = useMemo(() => {
    const s = new Set<string>()
    if (!externalFilterActive) return s
    for (const f of centralFeatures) {
      const p = (f.properties ?? {}) as NormalizedProperties
      const visual = findCountryVisual(p, effectiveCountryVisuals)
      const match = visual ? filteredNamesNormalized.has(normalizeText(visual.name)) : false
      if (match || filteredNamesNormalized.has(normalizeText(p.mapName))) {
        s.add(p.iso3)
      }
    }
    return s
  }, [centralFeatures, effectiveCountryVisuals, filteredNamesNormalized, externalFilterActive])

  const onEachFeature = (feature: MapFeature, layer: L.Layer) => {
    const properties = (feature.properties ?? {}) as NormalizedProperties
    const iso3 = properties.iso3

    layer.on({
      click: () => {
        const country = findCountryVisual(properties, effectiveCountryVisuals)

        // ✅ 1) Busca região pelo country_id (fonte confiável)
        let regionsForCountry: RegionRow[] = []
        if (country?.id) {
          regionsForCountry = regionsByCountryId[String(country.id)] ?? []
        }
        // ✅ 2) Fallback: pelo iso3
        if (regionsForCountry.length === 0 && iso3) {
          regionsForCountry = regionsByIso3[iso3.toUpperCase()] ?? []
        }

        const region = regionsForCountry[0] ?? null

        const countryId = country?.id ?? (region?.country_id != null ? String(region.country_id) : null)
        const countrySlug = country?.slug ?? null
        const regionId = region?.id ?? null
        const regionName = region?.name && region.name.trim().length > 0
          ? region.name
          : 'Sem região cadastrada'
        const countryName = country?.name || properties.mapName
        const coatOfArmsUrl = region?.coat_of_arms_source_url ?? null

        const selection: MapSelection = {
          iso3,
          regionName,
          countryName,
          regionId,
          countryId,
          countrySlug,
          coatOfArmsUrl,
          regionHref: regionId ? `/game/regiao/${regionId}` : null,
          countryHref: countrySlug
            ? `/game/pais/${countrySlug}`
            : countryId
              ? `/game/pais/${countryId}`
              : null,
        }

        setSelectedIso3(iso3)
        onRegionClick?.(regionName, countryName, coatOfArmsUrl, regionId, selection)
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
            onChange={(e) => setSearch(e.target.value)}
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
          {filterActive && filteredCodes
            ? `${filteredCodes.size}/${centralFeatures.length}`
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
            const p = (feature?.properties ?? {}) as NormalizedProperties
            const iso3 = p.iso3
            const country = findCountryVisual(p, effectiveCountryVisuals)

            const visibleBySearch = !filterActive || (filteredCodes?.has(iso3) ?? true)
            const visibleByExternal = !externalFilterActive || externalFilterIso3.has(iso3)
            const isVisible = visibleBySearch && visibleByExternal

            if (selectedIso3 === iso3) {
              return { color: '#f8fafc', weight: 2.2, opacity: 1, fillColor: '#ffffff', fillOpacity: 1 }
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