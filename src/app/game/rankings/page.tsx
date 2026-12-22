'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import {
  ArrowLeft, Activity, Building2, RefreshCw, Trophy, Flag, MapPin,
  Coins, Shield, TrendingUp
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
  taxes: Row[]
  terrainRules: Row[]
  terrains: Row[]
  combatXp: Row[]
}

const GROUP_COLORS: Record<string, string> = {
  Economia: 'border-green-500/30 bg-green-500/10 text-green-400',
  Estoque: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-400',
  Produção: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
  Consumo: 'border-amber-500/30 bg-amber-500/10 text-amber-400',
  Taxas: 'border-purple-500/30 bg-purple-500/10 text-purple-400',
  Militar: 'border-red-500/30 bg-red-500/10 text-red-400',
  'Edifícios e Regiões': 'border-orange-500/30 bg-orange-500/10 text-orange-400',
}

const resources = [
  { key: 'food', label: 'Comida' }, { key: 'gold', label: 'Ouro' },
  { key: 'iron', label: 'Ferro' }, { key: 'oil', label: 'Petróleo' },
  { key: 'wood', label: 'Madeira' }, { key: 'uranium', label: 'Urânio' },
  { key: 'coal', label: 'Carvão' }, { key: 'steel', label: 'Aço' },
  { key: 'energy', label: 'Energia' }, { key: 'water', label: 'Água' },
  { key: 'concrete', label: 'Concreto' },
]

const metrics: Metric[] = [
  // ─── Economia (país) ───
  { group: 'Economia', label: 'Receitas',     value: 'revenue',     scope: 'country', format: 'number' },
  { group: 'Economia', label: 'Despesas',     value: 'expenses',    scope: 'country', format: 'number' },
  { group: 'Economia', label: 'Balanço',      value: 'balance',     scope: 'country', format: 'number' },
  { group: 'Economia', label: 'Exportação',   value: 'exports',     scope: 'country', format: 'number' },
  { group: 'Economia', label: 'Importação',   value: 'imports',     scope: 'country', format: 'number' },
  { group: 'Economia', label: 'Dinheiro',     value: 'money',       scope: 'country', format: 'number' },
  { group: 'Economia', label: 'Inflação',     value: 'inflation',   scope: 'country', format: 'percent' },
  { group: 'Economia', label: 'População',    value: 'population',  scope: 'country', format: 'number' },

  // ─── Taxas (país) ───
  { group: 'Taxas', label: 'Imposto de renda',      value: 'income_tax',        scope: 'country', format: 'percent' },
  { group: 'Taxas', label: 'Imposto de propriedade', value: 'property_tax',      scope: 'country', format: 'percent' },
  { group: 'Taxas', label: 'Imposto de manufatura',  value: 'manufacturing_tax', scope: 'country', format: 'percent' },

  // ─── Militar (país) ───
  { group: 'Militar', label: 'Soldados',      value: 'soldiers',        scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Tanques',       value: 'tanks',           scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Aeronaves',     value: 'aircraft',        scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Navios',        value: 'ships',           scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Submarinos',    value: 'submarines',      scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Drones',        value: 'drones',          scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Mísseis',       value: 'missiles',        scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Ogivas',        value: 'warheads',        scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Helicópteros',  value: 'helicopters',     scope: 'country', format: 'number' },
  { group: 'Militar', label: 'Artilharia',    value: 'artillery',       scope: 'country', format: 'number' },
  { group: 'Militar', label: 'XP Militar',    value: 'combat_xp',       scope: 'country', format: 'number' },

  // ─── Edifícios e Regiões ───
  { group: 'Edifícios e Regiões', label: 'Total de edifícios por país', value: 'total_buildings', scope: 'country', format: 'number' },
  { group: 'Edifícios e Regiões', label: 'Total de regiões por país',   value: 'total_regions',   scope: 'country', format: 'number' },
  { group: 'Edifícios e Regiões', label: 'Edifícios por região',        value: 'region_buildings', scope: 'region', format: 'number' },
  { group: 'Edifícios e Regiões', label: 'Poluição por região',         value: 'region_pollution', scope: 'region', format: 'number' },
  { group: 'Edifícios e Regiões', label: 'Doença por região',           value: 'region_disease',   scope: 'region', format: 'decimal' },
  { group: 'Edifícios e Regiões', label: 'População por região',        value: 'region_population', scope: 'region', format: 'number' },
  { group: 'Edifícios e Regiões', label: 'IDH por região',              value: 'region_idh',       scope: 'region', format: 'decimal' },
]

for (const resource of resources) {
  metrics.push({ group: 'Estoque',  label: resource.label, value: `stock_${resource.key}`, scope: 'country', format: 'number' })
  metrics.push({ group: 'Produção', label: resource.label, value: `prod_${resource.key}`,  scope: 'country', format: 'number' })
  metrics.push({ group: 'Consumo',  label: resource.label, value: `cons_${resource.key}`,  scope: 'country', format: 'number' })
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null
}
function rows(value: unknown): Row[] {
  if (!Array.isArray(value)) return []
  return value.filter(isRow)
}
function numberValue(row: Row, key: string): number {
  const v = Number(row[key] ?? 0)
  return Number.isFinite(v) ? v : 0
}
function stringValue(row: Row, key: string): string | null {
  return typeof row[key] === 'string' ? (row[key] as string) : null
}
function countryId(row: Row): number | null {
  const v = Number(row.id ?? row.country_id)
  return Number.isFinite(v) ? v : null
}
function formatValue(value: number, format: Metric['format']): string {
  if (format === 'percent') return `${value.toFixed(1)}%`
  if (format === 'decimal') return value.toFixed(3)
  return Math.round(value).toLocaleString('pt-BR')
}
function isValidEmoji(value?: string | null): boolean {
  if (!value) return false
  return /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(value)
}

/** Soma quantity dos prédios PRONTOS (is_built = true) de uma região. */
function regionBuildingsReady(buildings: Row[], regionId: string): number {
  return buildings
    .filter(b =>
      String(b.region_id ?? '') === regionId &&
      b.is_built === true
    )
    .reduce((total, b) => total + numberValue(b, 'quantity'), 0)
}

export default function RankingsPage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<DataState>({
    countries: [], economies: [], militaries: [], regions: [], buildings: [],
    catalog: [], taxes: [], terrainRules: [], terrains: [], combatXp: [],
  })
  const [activeGroup, setActiveGroup] = useState('Economia')
  const [selectedMetric, setSelectedMetric] = useState('revenue')

  const fetchAllData = useCallback(async () => {
    setLoading(true)
    setError(null)

    const [countriesRes, economiesRes, militaryRes, regionsRes, buildingsRes, catalogRes, taxesRes, terrainRulesRes, terrainsRes, combatXpRes] = await Promise.all([
      supabase.from('countries').select('id, name, flag_emoji, flag_url, slug, total_regions').limit(50000),
      supabase.from('economy').select(
        'country_id, inflation, money, revenue, expenses, exports, imports, ' +
        'food, gold, iron, oil, wood, uranium, coal, steel, energy, water, concrete'
      ).limit(50000),
      supabase.from('military').select('*').limit(50000),
      supabase.from('regions').select('id, country_id, name, image_url, coat_of_arms_source_url, population, idh, pollution, diseases, terrain_id').limit(50000),
      supabase.from('buildings').select('country_id, region_id, building_type, quantity, is_built, is_active, is_paralyzed').limit(50000),
      supabase.from('building_catalog').select(
        'id, type, produces, produces_qty, maint_food, maint_gold, maint_iron, maint_oil, maint_wood, maint_uranium, maint_coal, maint_steel, maint_energy, maint_water, maint_concrete'
      ).limit(50000),
      supabase.from('taxes').select('country_id, income_tax, property_tax, manufacturing_tax').limit(50000),
      supabase.from('terrain_building_rules').select('terrain_id, building_id, multiplier, allowed').limit(50000),
      supabase.from('terrain').select('id, biome, relief').limit(50000),
      supabase.from('combat_xp').select('country_id, experience').limit(50000),
    ])

    const responseError =
      countriesRes.error ?? economiesRes.error ?? militaryRes.error ??
      regionsRes.error ?? buildingsRes.error ?? catalogRes.error ??
      taxesRes.error ?? terrainRulesRes.error ?? terrainsRes.error ?? combatXpRes.error

    if (responseError) {
      setError(responseError.message)
      setLoading(false)
      return
    }

    setData({
      countries: rows(countriesRes.data),
      economies: rows(economiesRes.data),
      militaries: rows(militaryRes.data),
      regions: rows(regionsRes.data),
      buildings: rows(buildingsRes.data),
      catalog: rows(catalogRes.data),
      taxes: rows(taxesRes.data),
      terrainRules: rows(terrainRulesRes.data),
      terrains: rows(terrainsRes.data),
      combatXp: rows(combatXpRes.data),
    })
    setLoading(false)
  }, [])

  useEffect(() => { void fetchAllData() }, [fetchAllData])

  const activeMetrics = useMemo(
    () => metrics.filter(m => m.group === activeGroup),
    [activeGroup],
  )

  const selected = metrics.find(m => m.value === selectedMetric) ?? metrics[0]

  const rankings = useMemo<RankingRow[]>(() => {
    const economyByCountry = new Map<number, Row>()
    data.economies.forEach(e => economyByCountry.set(numberValue(e, 'country_id'), e))

    const countryById = new Map<number, Row>()
    data.countries.forEach(c => { const id = countryId(c); if (id !== null) countryById.set(id, c) })

    const militaryByCountry = new Map<number, Row>()
    data.militaries.forEach(m => militaryByCountry.set(numberValue(m, 'country_id'), m))

    const taxesByCountry = new Map<number, Row>()
    data.taxes.forEach(t => taxesByCountry.set(numberValue(t, 'country_id'), t))

    // Soma experience por país (combat_xp pode ter várias linhas por war_id)
    const combatXpByCountry = new Map<number, number>()
    data.combatXp.forEach(x => {
      const cid = numberValue(x, 'country_id')
      const exp = numberValue(x, 'experience')
      combatXpByCountry.set(cid, (combatXpByCountry.get(cid) ?? 0) + exp)
    })

    const catalogByType = new Map<string, Row>()
    data.catalog.forEach(c => {
      const type = stringValue(c, 'type')
      if (type) catalogByType.set(type, c)
    })

    const ruleKey = (buildingId: string, terrainId: string) => `${buildingId}::${terrainId}`
    const rulesByKey = new Map<string, number>()
    data.terrainRules.forEach(r => {
      const buildingId = stringValue(r, 'building_id') ?? ''
      const terrainId = stringValue(r, 'terrain_id') ?? ''
      const allowed = r.allowed === true
      const mult = Number(r.multiplier ?? 1)
      if (buildingId && terrainId) {
        rulesByKey.set(ruleKey(buildingId, terrainId), allowed ? (Number.isFinite(mult) ? mult : 1) : 0)
      }
    })

    if (selected.scope === 'region') {
      const regionRows = data.regions.map(region => {
        const regionId = String(region.id ?? '')
        const ownerId = numberValue(region, 'country_id')
        const owner = countryById.get(ownerId)

        let value = 0
        if (selected.value === 'region_buildings') value = regionBuildingsReady(data.buildings, regionId)
        else if (selected.value === 'region_pollution') value = numberValue(region, 'pollution')
        else if (selected.value === 'region_disease') value = numberValue(region, 'diseases')
        else if (selected.value === 'region_population') value = numberValue(region, 'population')
        else if (selected.value === 'region_idh') value = numberValue(region, 'idh')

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

    // ─── Escopo país ───
    const countryRows = data.countries.map(country => {
      const id = countryId(country) ?? 0
      const economy = economyByCountry.get(id)
      const military = militaryByCountry.get(id) ?? {}
      const taxes = taxesByCountry.get(id) ?? {}
      const xpTotal = combatXpByCountry.get(id) ?? 0

      const ownedRegions = data.regions.filter(r => numberValue(r, 'country_id') === id)
      const ownedRegionIds = new Set(ownedRegions.map(r => String(r.id ?? '')))

      const ownedBuildings = data.buildings.filter(b => {
        if (b.is_built !== true) return false
        const bCountry = numberValue(b, 'country_id')
        if (bCountry && bCountry === id) return true
        return ownedRegionIds.has(String(b.region_id ?? ''))
      })

      const population = ownedRegions.reduce((sum, r) => sum + numberValue(r, 'population'), 0)

      const production: Record<string, number> = {}
      const consumption: Record<string, number> = {}

      const inflationPct = numberValue(economy ?? {}, 'inflation')
      const inflationFactor = 1 + inflationPct / 100
      const progressiveFactor = (qty: number) => 1 + (qty * 0.10)

      const regionPollution = new Map<string, number>()
      ownedRegions.forEach(r => {
        regionPollution.set(String(r.id ?? ''), numberValue(r, 'pollution'))
      })

      const multByRegionAndType = new Map<string, number>()
      ownedRegions.forEach(r => {
        const rid = String(r.id ?? '')
        const terrainId = stringValue(r, 'terrain_id')
        if (!terrainId) return
        data.catalog.forEach(c => {
          const catId = stringValue(c, 'id') ?? ''
          const catType = stringValue(c, 'type') ?? ''
          if (!catId || !catType) return
          const key = ruleKey(catId, terrainId)
          const mult = rulesByKey.has(key) ? (rulesByKey.get(key) ?? 1) : 1
          multByRegionAndType.set(`${rid}::${catType}`, mult)
        })
      })

      const prodRawByRegion: Record<string, Record<string, number>> = {}
      ownedBuildings.forEach(b => {
        const regionId = String(b.region_id ?? '')
        const type = stringValue(b, 'building_type')
        if (!type) return
        const cat = catalogByType.get(type)
        if (!cat) return

        const qty = numberValue(b, 'quantity')
        const terrainMult = multByRegionAndType.get(`${regionId}::${type}`) ?? 1
        if (terrainMult <= 0) return

        const produced = stringValue(cat, 'produces')?.trim().toLowerCase()
        const producesQty = numberValue(cat, 'produces_qty')

        if (produced && producesQty > 0) {
          if (!prodRawByRegion[regionId]) prodRawByRegion[regionId] = {}
          prodRawByRegion[regionId][produced] =
            (prodRawByRegion[regionId][produced] ?? 0) + (producesQty * qty * terrainMult)
        }

        for (const res of resources) {
          const maint = numberValue(cat, `maint_${res.key}`)
          if (maint > 0) {
            const unit = Math.round(maint * qty * inflationFactor * progressiveFactor(qty))
            consumption[res.key] = (consumption[res.key] ?? 0) + unit
          }
        }
      })

      Object.entries(prodRawByRegion).forEach(([regionId, resourcesMap]) => {
        const poll = regionPollution.get(regionId) ?? 0
        const cut = Math.min(0.90, Math.max(0, poll) / 10000)
        Object.entries(resourcesMap).forEach(([res, value]) => {
          production[res] = (production[res] ?? 0) + Math.round(value * (1 - cut))
        })
      })

      const revenue = numberValue(economy ?? {}, 'revenue')
      const expenses = numberValue(economy ?? {}, 'expenses')
      const balance = revenue - expenses

      const values: Record<string, number> = {
        revenue,
        expenses,
        balance,
        exports: numberValue(economy ?? {}, 'exports'),
        imports: numberValue(economy ?? {}, 'imports'),
        money: numberValue(economy ?? {}, 'money'),
        inflation: numberValue(economy ?? {}, 'inflation'),
        population,

        income_tax: numberValue(taxes, 'income_tax'),
        property_tax: numberValue(taxes, 'property_tax'),
        manufacturing_tax: numberValue(taxes, 'manufacturing_tax'),

        soldiers: numberValue(military, 'infantry'),
        tanks: numberValue(military, 'tank'),
        aircraft: numberValue(military, 'aircraft'),
        ships: numberValue(military, 'destroyer'),
        submarines: numberValue(military, 'submarine'),
        drones: numberValue(military, 'drone'),
        missiles: numberValue(military, 'missile'),
        warheads: numberValue(military, 'nuclear_warhead'),
        helicopters: numberValue(military, 'helicopter'),
        artillery: numberValue(military, 'artillery'),
        combat_xp: xpTotal,

        total_buildings: ownedBuildings.reduce((sum, b) => sum + numberValue(b, 'quantity'), 0),
        total_regions: ownedRegions.length,
      }

      for (const res of resources) {
        values[`stock_${res.key}`] = numberValue(economy ?? {}, res.key)
        values[`prod_${res.key}`] = production[res.key] ?? 0
        values[`cons_${res.key}`] = consumption[res.key] ?? 0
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
          {Array.from(new Set(metrics.map(m => m.group))).map(group => {
            const isActive = activeGroup === group
            const colorClass = GROUP_COLORS[group] ?? 'border-[#1B2A44] bg-[#0B1220] text-white'
            return (
              <button
                key={group}
                type="button"
                onClick={() => {
                  setActiveGroup(group)
                  const first = metrics.find(m => m.group === group)
                  if (first) setSelectedMetric(first.value)
                }}
                className={`rounded-sm border px-2.5 py-2 text-[10px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${colorClass} ${isActive ? 'ring-1 ring-primary' : 'opacity-70 hover:opacity-100'}`}
              >
                {group === 'Economia' ? <Activity size={12} />
                  : group === 'Estoque' ? <Coins size={12} />
                  : group === 'Produção' ? <TrendingUp size={12} />
                  : group === 'Consumo' ? <TrendingUp size={12} />
                  : group === 'Militar' ? <Shield size={12} />
                  : group === 'Taxas' ? <TrendingUp size={12} />
                  : <Building2 size={12} />}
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
            {activeMetrics.map(metric => (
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

                  <div className="text-right">
                    <span className="text-[11px] font-mono font-bold text-white">
                      {ranking.formattedValue}
                    </span>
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