'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import {
  ArrowLeft, Activity, Building2, RefreshCw, Trophy, Flag, MapPin
} from 'lucide-react'

type Scope = 'country' | 'region'

type Metric = {
  group: string
  label: string
  value: string
  scope: Scope
  format: 'number' | 'percent' | 'decimal'
}

type RankingRow = {
  id: string
  scope: Scope
  name: string
  countryId: number | null
  countryName: string | null
  countrySlug: string | null
  flagEmoji: string | null
  flagUrl: string | null
  coatUrl: string | null
  value: number
  formattedValue: string
}

type Row = Record<string, unknown>

type DataState = {
  countries: Row[]
  economies: Row[]
  militaries: Row[]
  regions: Row[]
  buildings: Row[]
  catalog: Row[]
  articles: Row[]
  taxes: Row[]
}

const GROUP_COLORS: Record<string, string> = {
  Economia: 'border-green-500/30 bg-green-500/10 text-green-400',
  'Edifícios e Regiões': 'border-orange-500/30 bg-orange-500/10 text-orange-400',
  Taxas: 'border-purple-500/30 bg-purple-500/10 text-purple-400',
  Militar: 'border-red-500/30 bg-red-500/10 text-red-400',
  Artigos: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-400',
  'Estoque de Recursos': 'border-cyan-500/30 bg-cyan-500/10 text-cyan-400',
  'Produção de Recursos': 'border-green-500/30 bg-green-500/10 text-green-400',
  'Consumo de Recursos': 'border-pink-500/30 bg-pink-500/10 text-pink-400',
}

const metrics: Metric[] = [
  { group: 'Economia', label: 'Inflação', value: 'inflation', scope: 'country', format: 'percent' },
  { group: 'Economia', label: 'População', value: 'population', scope: 'country', format: 'number' },
  { group: 'Economia', label: 'Dinheiro', value: 'money', scope: 'country', format: 'number' },
  { group: 'Economia', label: 'Despesas', value: 'expenses', scope: 'country', format: 'number' },
  { group: 'Economia', label: 'Exportações', value: 'exports', scope: 'country', format: 'number' },
  { group: 'Economia', label: 'Importações', value: 'imports', scope: 'country', format: 'number' },
  { group: 'Taxas', label: 'Imposto de renda', value: 'income_tax', scope: 'country', format: 'percent' },
  { group: 'Taxas', label: 'Imposto de propriedade', value: 'property_tax', scope: 'country', format: 'percent' },
  { group: 'Taxas', label: 'Imposto de manufatura', value: 'manufacturing_tax', scope: 'country', format: 'percent' },
  { group: 'Militar', label: 'Soldados', value: 'soldiers', scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Tanques', value: 'tanks', scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Aeronaves', value: 'aircraft', scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Navios', value: 'ships', scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Submarinos', value: 'submarines', scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Drones', value: 'drones', scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Mísseis', value: 'missiles', scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Ogivas', value: 'warheads', scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Helicópteros', value: 'helicopters', scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Artilharia', value: 'artillery', scope: 'country', format: 'number' },
  { group: 'Artigos', label: 'Total de artigos', value: 'total_articles', scope: 'country', format: 'number' },
  { group: 'Artigos', label: 'Total de likes', value: 'total_likes', scope: 'country', format: 'number' },
  { group: 'Edifícios e Regiões', label: 'IDH por região', value: 'region_idh', scope: 'region', format: 'decimal' },
  { group: 'Edifícios e Regiões', label: 'Poluição por região', value: 'region_pollution', scope: 'region', format: 'percent' },
  { group: 'Edifícios e Regiões', label: 'Doença por região', value: 'region_disease', scope: 'region', format: 'decimal' },
  { group: 'Edifícios e Regiões', label: 'Edifícios por região', value: 'region_buildings', scope: 'region', format: 'number' },
  { group: 'Edifícios e Regiões', label: 'Total de edifícios', value: 'total_buildings', scope: 'country', format: 'number' },
  { group: 'Edifícios e Regiões', label: 'Total de regiões', value: 'total_regions', scope: 'country', format: 'number' },
]

const resources = [
  { key: 'food', label: 'Comida' }, { key: 'gold', label: 'Ouro' },
  { key: 'iron', label: 'Ferro' }, { key: 'oil', label: 'Petróleo' },
  { key: 'wood', label: 'Madeira' }, { key: 'uranium', label: 'Urânio' },
  { key: 'coal', label: 'Carvão' }, { key: 'steel', label: 'Aço' },
  { key: 'energy', label: 'Energia' }, { key: 'water', label: 'Água' },
  { key: 'concrete', label: 'Concreto' },
]

for (const resource of resources) {
  metrics.push({ group: 'Estoque de Recursos', label: `Estoque de ${resource.label}`, value: `stock_${resource.key}`, scope: 'country', format: 'number' })
  metrics.push({ group: 'Produção de Recursos', label: `Produção de ${resource.label}`, value: `prod_${resource.key}`, scope: 'country', format: 'number' })
  metrics.push({ group: 'Consumo de Recursos', label: `Consumo de ${resource.label}`, value: `cons_${resource.key}`, scope: 'country', format: 'number' })
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null
}

function rows(value: unknown): Row[] {
  if (!Array.isArray(value)) return []
  return value.filter(isRow)
}

function numberValue(row: Row, key: string): number {
  const value = Number(row[key] ?? 0)
  return Number.isFinite(value) ? value : 0
}

function numberFromKeys(row: Row, keys: string[]): number {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) return numberValue(row, key)
  }
  return 0
}

function stringValue(row: Row, key: string): string | null {
  return typeof row[key] === 'string' ? row[key] as string : null
}

function countryId(row: Row): number | null {
  const value = Number(row.id ?? row.country_id)
  return Number.isFinite(value) ? value : null
}

function formatValue(value: number, format: Metric['format']): string {
  if (format === 'percent') return `${value.toFixed(1)}%`
  if (format === 'decimal') return value.toFixed(3)
  return value.toLocaleString('pt-BR')
}

function aggregateBuildings(buildings: Row[], regionId: string): number {
  return buildings
    .filter((building) => String(building.region_id ?? '') === regionId)
    .reduce((total, building) => total + numberValue(building, 'quantity'), 0)
}

function isValidEmoji(value?: string | null): boolean {
  if (!value) return false
  return /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(value)
}

export default function RankingsPage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<DataState>({ countries: [], economies: [], militaries: [], regions: [], buildings: [], catalog: [], articles: [], taxes: [] })
  const [activeGroup, setActiveGroup] = useState('Economia')
  const [selectedMetric, setSelectedMetric] = useState('inflation')

  const fetchAllData = useCallback(async () => {
    setLoading(true)
    setError(null)

    const [countriesResponse, economiesResponse, militaryResponse, regionsResponse, buildingsResponse, catalogResponse, articlesResponse, taxesResponse] = await Promise.all([
      supabase.from('countries').select('id, name, flag_emoji, flag_url, slug, total_regions'),
      supabase.from('economy').select('country_id, inflation, money, expenses, exports, imports'),
      supabase.from('military').select('*'),
      supabase.from('regions').select('id, country_id, name, image_url, coat_of_arms_source_url, population, idh, pollution, diseases'),
      supabase.from('buildings').select('region_id, building_type, quantity'),
      supabase.from('building_catalog').select('type, produces, produces_qty, maint_food, maint_gold, maint_iron, maint_oil, maint_wood, maint_uranium, maint_coal, maint_steel, maint_energy, maint_water, maint_concrete'),
      supabase.from('articles').select('country_id, likes'),
      supabase.from('taxes').select('country_id, income_tax, property_tax, manufacturing_tax'),
    ])

    const responseError = countriesResponse.error ?? economiesResponse.error ?? militaryResponse.error ?? regionsResponse.error ?? buildingsResponse.error ?? catalogResponse.error ?? articlesResponse.error ?? taxesResponse.error
    if (responseError) {
      setError(responseError.message)
      setLoading(false)
      return
    }

    setData({
      countries: rows(countriesResponse.data),
      economies: rows(economiesResponse.data),
      militaries: rows(militaryResponse.data),
      regions: rows(regionsResponse.data),
      buildings: rows(buildingsResponse.data),
      catalog: rows(catalogResponse.data),
      articles: rows(articlesResponse.data),
      taxes: rows(taxesResponse.data),
    })
    setLoading(false)
  }, [])

  useEffect(() => {
    void fetchAllData()
  }, [fetchAllData])

  const activeMetrics = useMemo(
    () => metrics.filter((metric) => metric.group === activeGroup),
    [activeGroup],
  )

  const selected = metrics.find((metric) => metric.value === selectedMetric) ?? metrics[0]

  const rankings = useMemo<RankingRow[]>(() => {
    const economyByCountry = new Map<number, Row>()
    data.economies.forEach((economy) => {
      const id = numberValue(economy, 'country_id')
      economyByCountry.set(id, economy)
    })

    const countryById = new Map<number, Row>()
    data.countries.forEach((country) => {
      const id = countryId(country)
      if (id !== null) countryById.set(id, country)
    })

    const militaryByCountry = new Map<number, Row>()
    data.militaries.forEach((military) => {
      militaryByCountry.set(numberValue(military, 'country_id'), military)
    })

    const taxesByCountry = new Map<number, Row>()
    data.taxes.forEach((tax) => {
      taxesByCountry.set(numberValue(tax, 'country_id'), tax)
    })

    if (selected.scope === 'region') {
      const regionRows = data.regions.map((region) => {
        const regionId = String(region.id ?? '')
        const ownerId = numberValue(region, 'country_id')
        const owner = countryById.get(ownerId)
        const value = selected.value === 'region_idh'
          ? numberValue(region, 'idh')
          : selected.value === 'region_pollution'
            ? numberValue(region, 'pollution')
            : selected.value === 'region_disease'
              ? numberValue(region, 'diseases')
              : aggregateBuildings(data.buildings, regionId)

        return {
          id: regionId,
          scope: 'region' as const,
          name: stringValue(region, 'name') ?? 'Região sem nome',
          countryId: ownerId || null,
          countryName: owner ? stringValue(owner, 'name') : null,
          countrySlug: owner ? stringValue(owner, 'slug') : null,
          flagEmoji: owner ? stringValue(owner, 'flag_emoji') : null,
          flagUrl: owner ? stringValue(owner, 'flag_url') : null,
          coatUrl: stringValue(region, 'coat_of_arms_source_url') ?? stringValue(region, 'image_url'),
          value,
          formattedValue: formatValue(value, selected.format),
        }
      })

      return regionRows.sort((a, b) => b.value - a.value)
    }

    const countryRows = data.countries.map((country) => {
      const id = countryId(country) ?? 0
      const economy = economyByCountry.get(id)
      const military = militaryByCountry.get(id) ?? {}
      const taxes = taxesByCountry.get(id) ?? {}
      const ownedRegions = data.regions.filter((region) => numberValue(region, 'country_id') === id)
      const ownedBuildings = data.buildings.filter((building) => {
        const regionId = String(building.region_id ?? '')
        return ownedRegions.some((region) => String(region.id ?? '') === regionId)
      })
      const ownedArticles = data.articles.filter((article) => numberValue(article, 'country_id') === id)
      const population = ownedRegions.reduce((total, region) => total + numberValue(region, 'population'), 0)
      const production: Record<string, number> = {}
      const consumption: Record<string, number> = {}
      const catalogByType = new Map<string, Row>()
      data.catalog.forEach((item) => {
        const type = stringValue(item, 'type')
        if (type !== null) catalogByType.set(type, item)
      })

      ownedBuildings.forEach((building) => {
        const type = stringValue(building, 'building_type')
        const catalogItem = type === null ? null : catalogByType.get(type)
        if (!catalogItem) return

        const quantity = numberValue(building, 'quantity')
        const producedResource = stringValue(catalogItem, 'produces')?.toLowerCase()
        if (producedResource) {
          production[producedResource] = (production[producedResource] ?? 0) + numberValue(catalogItem, 'produces_qty') * quantity
        }

        for (const resource of resources) {
          const maintenance = numberValue(catalogItem, `maint_${resource.key}`)
          consumption[resource.key] = (consumption[resource.key] ?? 0) + maintenance * quantity
        }
      })

      const values: Record<string, number> = {
        inflation: numberValue(economy ?? {}, 'inflation'),
        population,
        money: numberValue(economy ?? {}, 'money'),
        expenses: numberValue(economy ?? {}, 'expenses'),
        exports: numberValue(economy ?? {}, 'exports'),
        imports: numberValue(economy ?? {}, 'imports'),
        income_tax: numberValue(taxes, 'income_tax'),
        property_tax: numberValue(taxes, 'property_tax'),
        manufacturing_tax: numberValue(taxes, 'manufacturing_tax'),
        soldiers: numberFromKeys(military, ['soldiers', 'infantry']),
        tanks: numberFromKeys(military, ['tanks', 'tank']),
        aircraft: numberFromKeys(military, ['aircraft', 'airplanes']),
        ships: numberFromKeys(military, ['ships', 'destroyer']),
        submarines: numberFromKeys(military, ['submarines', 'submarine']),
        drones: numberFromKeys(military, ['drones', 'drone']),
        missiles: numberFromKeys(military, ['missiles', 'missile']),
        warheads: numberFromKeys(military, ['warheads', 'nuclear_warhead']),
        helicopters: numberFromKeys(military, ['helicopters', 'helicopter']),
        artillery: numberValue(military, 'artillery'),
        total_articles: ownedArticles.length,
        total_likes: ownedArticles.reduce((total, article) => total + numberValue(article, 'likes'), 0),
        total_buildings: ownedBuildings.reduce((total, building) => total + numberValue(building, 'quantity'), 0),
        total_regions: ownedRegions.length,
      }

      for (const resource of resources) {
        values[`stock_${resource.key}`] = numberValue(economy ?? {}, resource.key)
        values[`prod_${resource.key}`] = production[resource.key] ?? 0
        values[`cons_${resource.key}`] = consumption[resource.key] ?? 0
      }

      const value = values[selected.value] ?? 0

      return {
        id: String(id),
        scope: 'country' as const,
        name: stringValue(country, 'name') ?? 'País sem nome',
        countryId: id || null,
        countryName: null,
        countrySlug: stringValue(country, 'slug'),
        flagEmoji: stringValue(country, 'flag_emoji'),
        flagUrl: stringValue(country, 'flag_url'),
        coatUrl: null,
        value,
        formattedValue: formatValue(value, selected.format),
      }
    })

    return countryRows.sort((a, b) => b.value - a.value)
  }, [data, selected])

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* HEADER */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
            <h1 className="text-[11px] font-bold text-white uppercase tracking-widest flex items-center gap-1.5">
              <Trophy size={13} className="text-yellow-400" /> RANKINGS
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void fetchAllData()}
            className="flex items-center gap-1.5 bg-[#0B1220] border border-[#1B2A44] hover:border-primary/50 hover:text-white px-2.5 py-1.5 rounded-sm text-[10px] font-bold text-white/70 transition-colors uppercase tracking-wider"
          >
            <RefreshCw size={12} className={`text-primary ${loading ? 'animate-spin' : ''}`} /> Atualizar
          </button>
        </div>

        <Link
          href="/game/home"
          className="inline-flex w-fit items-center gap-1.5 rounded-sm border border-[#1B2A44] bg-[#0B1220] px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/60 hover:text-white hover:border-primary/50 transition-colors"
        >
          <ArrowLeft size={12} className="text-primary" /> Voltar
        </Link>

        {error && (
          <div className="rounded-sm border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-400">
            {error}
          </div>
        )}

        {/* GRUPOS */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {Array.from(new Set(metrics.map((metric) => metric.group))).map((group) => {
            const isActive = activeGroup === group
            const colorClass = GROUP_COLORS[group] ?? 'border-[#1B2A44] bg-[#0B1220] text-white'
            return (
              <button
                key={group}
                type="button"
                onClick={() => {
                  setActiveGroup(group)
                  setSelectedMetric(metrics.find((metric) => metric.group === group)?.value ?? selectedMetric)
                }}
                className={`rounded-sm border px-2.5 py-2 text-[10px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${colorClass} ${isActive ? 'ring-1 ring-primary' : 'opacity-70 hover:opacity-100'}`}
              >
                {group === 'Economia' ? <Activity size={12} /> : <Building2 size={12} />}
                <span className="truncate">{group}</span>
              </button>
            )
          })}
        </div>

        {/* MÉTRICAS */}
        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 shadow-lg">
          <p className="text-[10px] uppercase tracking-widest text-white/50 font-mono mb-2">
            Selecione a métrica
          </p>
          <div className="flex flex-wrap gap-1.5">
            {activeMetrics.map((metric) => (
              <button
                key={metric.value}
                type="button"
                onClick={() => setSelectedMetric(metric.value)}
                className={`rounded-sm border px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  selectedMetric === metric.value
                    ? 'border-primary bg-primary text-[#05202E]'
                    : 'border-[#1B2A44] bg-[#101A2E] text-white/60 hover:text-white hover:border-primary/40'
                }`}
              >
                {metric.label}
              </button>
            ))}
          </div>
        </div>

        {/* TABELA */}
        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm shadow-lg overflow-hidden">
          <div className="grid grid-cols-[44px_1fr_110px] sm:grid-cols-[56px_1fr_150px] gap-2 border-b border-[#1B2A44] bg-[#101A2E] px-3 py-2 text-[9px] font-bold uppercase tracking-widest text-white/50 font-mono">
            <div className="text-center">Pos</div>
            <div>{selected.scope === 'region' ? 'Região' : 'País'}</div>
            <div className="text-right">Valor</div>
          </div>

          <div className="max-h-[600px] overflow-y-auto">
            {rankings.map((ranking, index) => {
              const medalColor =
                index === 0 ? 'text-yellow-400'
                : index === 1 ? 'text-slate-300'
                : index === 2 ? 'text-orange-400'
                : 'text-white/50'

              return (
                <div
                  key={`${ranking.scope}-${ranking.id}`}
                  className="grid grid-cols-[44px_1fr_110px] sm:grid-cols-[56px_1fr_150px] items-center gap-2 border-b border-[#1B2A44] last:border-0 px-3 py-2 hover:bg-white/5 transition-colors"
                >
                  <div className={`text-center text-[11px] font-mono font-bold ${medalColor}`}>
                    {index < 3 ? (
                      <span className="inline-flex items-center justify-center gap-1">
                        <Trophy size={11} /> {index + 1}
                      </span>
                    ) : (
                      `${index + 1}º`
                    )}
                  </div>

                  <div className="flex min-w-0 items-center gap-2.5">
                    {ranking.scope === 'region' ? (
                      ranking.coatUrl ? (
                        <img
                          src={ranking.coatUrl}
                          alt={`Brasão de ${ranking.name}`}
                          className="h-8 w-8 shrink-0 rounded-full border border-[#1B2A44] object-cover bg-black/50"
                        />
                      ) : (
                        <div className="h-8 w-8 shrink-0 rounded-full border border-[#1B2A44] bg-black/50 flex items-center justify-center">
                          <MapPin size={13} className="text-primary/70" />
                        </div>
                      )
                    ) : ranking.flagUrl ? (
                      <img
                        src={ranking.flagUrl}
                        alt={`Bandeira de ${ranking.name}`}
                        className="h-4 w-7 shrink-0 rounded-sm border border-[#1B2A44] object-cover"
                      />
                    ) : isValidEmoji(ranking.flagEmoji) ? (
                      <span className="shrink-0 text-base leading-none">{ranking.flagEmoji}</span>
                    ) : (
                      <div className="h-4 w-7 shrink-0 rounded-sm border border-[#1B2A44] bg-black/50 flex items-center justify-center">
                        <Flag size={11} className="text-white/40" />
                      </div>
                    )}

                    <div className="min-w-0">
                      {ranking.scope === 'region' ? (
                        <Link
                          href={`/game/regiao/${ranking.id}`}
                          className="block truncate text-[11px] font-bold uppercase tracking-wider text-white hover:text-primary transition-colors"
                        >
                          {ranking.name}
                        </Link>
                      ) : (
                        <Link
                          href={`/game/pais/${ranking.countrySlug ?? ranking.countryId ?? ranking.id}`}
                          className="block truncate text-[11px] font-bold uppercase tracking-wider text-white hover:text-primary transition-colors"
                        >
                          {ranking.name}
                        </Link>
                      )}
                      {ranking.scope === 'region' && ranking.countryName && (
                        <p className="truncate text-[9px] text-white/40 font-mono uppercase tracking-wider">
                          {ranking.countryName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="text-right font-mono text-[11px] font-bold text-primary">
                    {ranking.formattedValue}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

      </div>
    </div>
  )
}