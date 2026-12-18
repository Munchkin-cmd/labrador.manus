'use client'

import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { GeoJSON, MapContainer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'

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

export type DynamicMapCountry = {
  id: number
  name: string
  slug: string | null
  color: string | null
}

export type DynamicMapRegion = {
  id: string
  country_id: number | null
  iso3: string | null
  name: string | null
  coat_of_arms_source_url: string | null
}

export type MapSelection = {
  iso3: string
  regionName: string
  countryName: string
  regionId: string | null
  countryId: number | null
  countrySlug: string | null
  coatOfArmsUrl: string | null
  regionHref: string | null
  countryHref: string | null
}

interface DynamicMapProps {
  countries: DynamicMapCountry[]
  regions: DynamicMapRegion[]
  onRegionClick?: (
    regionName: string,
    countryName: string,
    coatOfArmsUrl?: string | null,
    regionId?: string | null,
    selection?: MapSelection,
  ) => void
  filteredCountryNames?: string[]
  isFilterActive?: boolean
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
  const pickIso3 = () => {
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
      'shapeName', 'NAME_LONG', 'NAME_EN', 'NAME', 'ADMIN',
      'name', 'country', 'COUNTRY', 'parent_name',
    ]) || 'País sem nome'
  const mapId =
    firstText(properties, [
      'shapeID', 'GID_0', 'ADM0_A3', 'ISO_A3', 'id', 'ID',
    ]) || iso3 || mapName

  return { ...properties, iso3, mapName, mapId }
}

function isPosition(value: CoordinateTree): value is number[] {
  return Array.isArray(value) && (value.length === 0 || typeof value[0] === 'number')
}

function shiftCoordinatesWithOffset(coordinates: CoordinateTree, offset: number): CoordinateTree {
  if (isPosition(coordinates)) {
    if (coordinates.length === 0) return coordinates
    return [coordinates[0] + offset, ...coordinates.slice(1)]
  }
  return coordinates.map((child) => shiftCoordinatesWithOffset(child, offset))
}

function shiftFeatureLongitude(feature: MapFeature, offset: number): MapFeature {
  const geometry = feature.geometry
  const shifted = shiftCoordinatesWithOffset(geometry.coordinates as CoordinateTree, offset)
  const properties = { ...(feature.properties ?? {}), copy_offset: offset }

  if (geometry.type === 'Polygon') {
    return {
      ...feature,
      properties,
      geometry: { ...geometry, coordinates: shifted as Polygon['coordinates'] },
    }
  }
  return {
    ...feature,
    properties,
    geometry: { ...geometry, coordinates: shifted as MultiPolygon['coordinates'] },
  }
}

function FitData({ features }: { features: MapFeature[] }) {
  const map = useMap()
  useEffect(() => {
    const collection: FeatureCollection<Polygon | MultiPolygon> = { type: 'FeatureCollection', features }
    const bounds = L.geoJSON(collection).getBounds()
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: features.length === 1 ? 8 : 3 })
    } else {
      map.fitBounds([[-60, -180], [85, 180]], { padding: [12, 12] })
    }
  }, [features, map])
  return null
}

// Extrai o ISO3 do slug do país (formato "country-XXX")
function iso3FromSlug(slug: string | null): string | null {
  if (!slug) return null
  const tail = slug.split('-').pop()
  if (!tail) return null
  const upper = tail.toUpperCase()
  return /^[A-Z]{3}$/.test(upper) ? upper : null
}

export default function DynamicMap({
  countries,
  regions,
  onRegionClick,
  filteredCountryNames = [],
  isFilterActive = false,
}: DynamicMapProps) {
  const [mapData, setMapData] = useState<MapData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [selectedIso3, setSelectedIso3] = useState<string | null>(null)

  // ─── ÍNDICES (fonte de verdade: regions) ────────────────
  const countryById = useMemo(() => {
    const m = new Map<number, DynamicMapCountry>()
    for (const c of countries) m.set(c.id, c)
    return m
  }, [countries])

  const countryByIso3 = useMemo(() => {
    const m = new Map<string, DynamicMapCountry>()
    for (const c of countries) {
      const iso = iso3FromSlug(c.slug)
      if (iso) m.set(iso, c)
    }
    return m
  }, [countries])

  const countryByName = useMemo(() => {
    const m = new Map<string, DynamicMapCountry>()
    for (const c of countries) m.set(normalizeText(c.name), c)
    return m
  }, [countries])

  // regions.iso3 → region (preferindo uma que tenha brasão)
  const regionByIso3 = useMemo(() => {
    const m = new Map<string, DynamicMapRegion>()
    for (const r of regions) {
      if (!r.iso3) continue
      const key = r.iso3.trim().toUpperCase()
      const existing = m.get(key)
      if (!existing) {
        m.set(key, r)
      } else if (!existing.coat_of_arms_source_url && r.coat_of_arms_source_url) {
        m.set(key, r)
      }
    }
    return m
  }, [regions])

  // country_id → region (para quando regions.iso3 estiver nulo)
  const regionByCountryId = useMemo(() => {
    const m = new Map<number, DynamicMapRegion>()
    for (const r of regions) {
      if (r.country_id == null) continue
      if (!m.has(r.country_id)) m.set(r.country_id, r)
    }
    return m
  }, [regions])

  // ─── REFS para o click handler sempre ler dados frescos ─
  const dataRef = useRef({
    countryById,
    countryByIso3,
    countryByName,
    regionByIso3,
    regionByCountryId,
  })

  useEffect(() => {
    dataRef.current = { countryById, countryByIso3, countryByName, regionByIso3, regionByCountryId }
  }, [countryById, countryByIso3, countryByName, regionByIso3, regionByCountryId])

  // ─── CARREGAR GEOJSON ────────────────────────────────────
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

        const wrapped = central.flatMap((f) => [
          { ...f, properties: { ...(f.properties ?? {}), copy_offset: 0 } },
          shiftFeatureLongitude(f, 360),
          shiftFeatureLongitude(f, -360),
        ])

        if (!cancelled) setMapData({ ...parsed, features: wrapped })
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

  const centralFeatures = useMemo(
    () => (mapData?.features ?? []).filter(
      (f) => Number((f.properties as NormalizedProperties | null)?.copy_offset ?? 0) === 0,
    ),
    [mapData],
  )

  const normalizedSearch = search.trim().toUpperCase()

  const filteredCodes = useMemo(() => {
    if (!normalizedSearch) return null
    return new Set(
      centralFeatures
        .map((f) => (f.properties ?? {}) as NormalizedProperties)
        .filter((p) => p.iso3.includes(normalizedSearch) || normalizeText(p.mapName).includes(normalizedSearch))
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
      const country =
        dataRef.current.regionByIso3.get(p.iso3)?.country_id != null
          ? dataRef.current.countryById.get(dataRef.current.regionByIso3.get(p.iso3)!.country_id!)
          : dataRef.current.countryByIso3.get(p.iso3)
      const match = country ? filteredNamesNormalized.has(normalizeText(country.name)) : false
      if (match || filteredNamesNormalized.has(normalizeText(p.mapName))) s.add(p.iso3)
    }
    return s
  }, [centralFeatures, filteredNamesNormalized, externalFilterActive])

  // ─── LOOKUPS ──────────────────────────────────────────────
  const resolveCountryAndRegion = useCallback((properties: NormalizedProperties) => {
    const data = dataRef.current
    const iso3 = properties.iso3

    // 1) Região por ISO3 (fonte de verdade)
    let region = iso3 ? data.regionByIso3.get(iso3) ?? null : null

    // 2) País via region.country_id
    let country = region?.country_id != null
      ? data.countryById.get(region.country_id) ?? null
      : null

    // 3) País via slug-iso3 (fallback)
    if (!country && iso3) {
      country = data.countryByIso3.get(iso3) ?? null
    }

    // 4) País via nome (último fallback)
    if (!country) {
      country = data.countryByName.get(normalizeText(properties.mapName)) ?? null
    }

    // 5) Região via country_id (se iso3 da region estava nulo)
    if (!region && country) {
      region = data.regionByCountryId.get(country.id) ?? null
    }

    return { country, region }
  }, [])

  // ─── CLICK HANDLER ────────────────────────────────────────
  const onEachFeature = useCallback((feature: MapFeature, layer: L.Layer) => {
    const properties = (feature.properties ?? {}) as NormalizedProperties
    const iso3 = properties.iso3

    layer.on({
      click: () => {
        const { country, region } = resolveCountryAndRegion(properties)

        const regionId = region?.id ?? null
        const regionName = region
          ? (region.name?.trim() || 'Região sem nome')
          : 'Sem região cadastrada'
        const coatOfArmsUrl = region?.coat_of_arms_source_url ?? null
        const countryName = country?.name || properties.mapName
        const countryId = country?.id ?? (region?.country_id ?? null)
        const countrySlug = country?.slug ?? null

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
  }, [onRegionClick, resolveCountryAndRegion])

  // ─── COR DO PAÍS ─────────────────────────────────────────
  const findCountryForStyle = useCallback((p: NormalizedProperties): DynamicMapCountry | null => {
    const { country } = resolveCountryAndRegion(p)
    return country
  }, [resolveCountryAndRegion])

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

  // Chave do GeoJSON muda quando as cores mudam → força reestilo
  const colorSignature = countries.map((c) => c.color ?? '').join('')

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
          key={`map-${mapData.features.length}-${colorSignature}`}
          data={mapData}
          onEachFeature={onEachFeature}
          style={(feature) => {
            const p = (feature?.properties ?? {}) as NormalizedProperties
            const iso3 = p.iso3
            const country = findCountryForStyle(p)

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