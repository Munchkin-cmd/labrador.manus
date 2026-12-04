'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { GeoJSON, MapContainer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'

type MapFeature = Feature<Polygon | MultiPolygon>
type MapData = FeatureCollection<Polygon | MultiPolygon>

interface DynamicMapProps {
  onRegionClick?: (regionName: string, countryName: string, regionImageUrl?: string | null, regionId?: string | null) => void
  filteredCountryNames?: string[]
  isFilterActive?: boolean
  countryVisuals?: Record<string, { name: string; color: string | null }>
  regionIdsByMapKey?: Record<string, string>
  territoryVisualsByMapKey?: Record<string, { name: string; color: string | null }>
}

type GeoProperties = {
  shapeGroup?: string | null
  shapeID?: string | null
  shapeName?: string | null
  shapeType?: string | null
  copy_offset?: number
}

const COUNTRY_PALETTE = [
  '#2dd4bf', '#60a5fa', '#f59e0b', '#f472b6', '#a78bfa', '#34d399',
  '#fb7185', '#22d3ee', '#facc15', '#c084fc', '#4ade80', '#38bdf8',
  '#fb923c', '#e879f9', '#2dd4bf', '#818cf8', '#84cc16', '#f97316',
]

function colorForCountry(code: string) {
  let hash = 0
  for (let index = 0; index < code.length; index += 1) {
    hash = (hash * 31 + code.charCodeAt(index)) | 0
  }
  return COUNTRY_PALETTE[Math.abs(hash) % COUNTRY_PALETTE.length]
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

function FitWorld() {
  const map = useMap()

  useEffect(() => {
    map.fitBounds([[-60, -180], [85, 180]], { padding: [12, 12] })
  }, [map])

  return null
}

function isAntarctica(properties: GeoProperties) {
  const code = String(properties.shapeGroup ?? '').toUpperCase()
  const name = String(properties.shapeName ?? '').toLowerCase()
  return code === 'ATA' || name.includes('antarctica') || name.includes('antártica')
}

export default function DynamicMap({ onRegionClick, filteredCountryNames = [], isFilterActive = false, countryVisuals = {}, regionIdsByMapKey = {}, territoryVisualsByMapKey = {} }: DynamicMapProps) {
  const [mapData, setMapData] = useState<MapData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const geoJsonRef = useRef<L.GeoJSON | null>(null)
  const selectedLayerRef = useRef<L.Layer | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const candidatePaths = [
          '/geoboundaries/geoboundaries-cgaz-adm1-simplified.geojson',
        ]
        let response: Response | null = null

        for (const candidatePath of candidatePaths) {
          const candidateResponse = await fetch(candidatePath, { cache: 'no-store' })
          if (candidateResponse.ok) {
            response = candidateResponse
            break
          }
        }

        if (!response) {
          throw new Error('Não foi possível carregar o GeoData. Verifique se o arquivo está em public/geoboundaries/geoboundaries-cgaz-adm1-simplified.geojson.')
        }

        const parsed = await response.json() as MapData
        if (parsed.type !== 'FeatureCollection' || !Array.isArray(parsed.features)) {
          throw new Error('O GeoJSON do GeoData não é uma FeatureCollection válida.')
        }

        const central = parsed.features.filter((feature) => Boolean(feature.geometry)) as MapFeature[]
        const wrappedFeatures = central.flatMap((feature) => [
          { ...feature, properties: { ...(feature.properties ?? {}), copy_offset: 0 } },
          shiftFeatureLongitude(feature, 360),
          shiftFeatureLongitude(feature, -360),
        ])

        if (!cancelled) setMapData({ ...parsed, features: wrappedFeatures })
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Erro ao carregar o GeoData.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [])

  const centralFeatures = useMemo(
    () => (mapData?.features ?? []).filter((feature) => Number((feature.properties as GeoProperties | null)?.copy_offset ?? 0) === 0),
    [mapData],
  )

  const countryCodes = useMemo(() => {
    const values = new Set<string>()
    centralFeatures.forEach((feature) => {
      const code = String((feature.properties as GeoProperties | null)?.shapeGroup ?? '').trim().toUpperCase()
      if (code) values.add(code)
    })
    return Array.from(values).sort()
  }, [centralFeatures])

  const normalizedSearch = search.trim().toUpperCase()
  const filteredCodes = useMemo(
    () => normalizedSearch ? countryCodes.filter((code) => code.includes(normalizedSearch)) : countryCodes,
    [countryCodes, normalizedSearch],
  )
  const filterActive = normalizedSearch.length > 0

  // Os filtros de país da página oficial usam nomes do banco. Enquanto o
  // novo SQL ainda não relaciona shapeGroup a countries.id, não aplicamos
  // nomes incompatíveis ao mapa e evitamos apagar todas as cores.
  const externalFilterActive = isFilterActive && filteredCountryNames.length > 0
  const externalFilterCodes = useMemo(() => new Set(
    Object.entries(countryVisuals)
      .filter(([, country]) => filteredCountryNames.includes(country.name))
      .map(([code]) => code),
  ), [countryVisuals, filteredCountryNames])

  if (loading) {
    return <div className="flex h-full items-center justify-center bg-[#080b12] text-xs uppercase tracking-widest text-white/50">Carregando mapa ADM1...</div>
  }

  if (error || !mapData) {
    return <div className="flex h-full items-center justify-center bg-[#080b12] p-6 text-center text-sm text-red-300">{error || 'GeoData indisponível.'}</div>
  }

  const onEachFeature = (feature: MapFeature, layer: L.Layer) => {
    const properties = (feature.properties ?? {}) as GeoProperties

      layer.on({
        click: () => {
        const shapeGroup = String(properties.shapeGroup ?? '').toUpperCase()
        const country = countryVisuals[shapeGroup]
        const databaseMapKey = properties.shapeID
          ? `ADM1:${properties.shapeID}`
          : `DISPUTED:${String(properties.shapeName ?? 'sem-nome').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
        const territory = territoryVisualsByMapKey[databaseMapKey]
        const regionId = regionIdsByMapKey[databaseMapKey] ?? null
        if (selectedLayerRef.current && geoJsonRef.current) {
          geoJsonRef.current.resetStyle(selectedLayerRef.current)
        }
        if (layer instanceof L.Path) {
          layer.setStyle({
            color: '#f8fafc',
            weight: 2.2,
            opacity: 1,
            fillColor: '#ffffff',
            fillOpacity: 1,
          })
          selectedLayerRef.current = layer
        }
        onRegionClick?.(
          properties.shapeName || 'Região sem nome',
          country?.name || territory?.name || 'Território disputado',
          null,
          regionId,
        )
      },
    })
  }

  return (
    <div className="relative h-full w-full bg-[#0b4f71]">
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
          ref={geoJsonRef}
          key={`${mapData.features.length}-${normalizedSearch}-${Object.keys(countryVisuals).length}-${Object.keys(territoryVisualsByMapKey).length}`}
          data={mapData}
          onEachFeature={onEachFeature}
          style={(feature) => {
            const properties = (feature?.properties ?? {}) as GeoProperties
            const code = String(properties.shapeGroup ?? '').toUpperCase()
            const databaseMapKey = properties.shapeID
              ? `ADM1:${properties.shapeID}`
              : `DISPUTED:${String(properties.shapeName ?? 'sem-nome').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
            const country = countryVisuals[code] || territoryVisualsByMapKey[databaseMapKey]
            const isPermanentWhite = isAntarctica(properties)
            const isVisible = (!filterActive || filteredCodes.includes(code))
              && (!externalFilterActive || externalFilterCodes.has(code))

            if (isPermanentWhite) {
              return {
                color: '#cbd5e1',
                weight: 1,
                opacity: 1,
                fillColor: '#ffffff',
                fillOpacity: 1,
              }
            }

            if (!isVisible) {
              return {
                color: '#17415a',
                weight: 0.45,
                opacity: 0.55,
                fillColor: '#12364b',
                fillOpacity: 0.28,
              }
            }

            return {
              color: '#203746',
              weight: 0.9,
              opacity: 0.95,
              fillColor: country?.color || (code ? colorForCountry(code) : '#64748b'),
              fillOpacity: 0.72,
            }
          }}
        />
        <FitWorld />
      </MapContainer>

    </div>
  )
}
