'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { formatNumber, formatPopulation } from '@/utils/format'
import type { Database } from '@/lib/database'
import {
  ArrowLeft, MapPin, Landmark, Users, Building2,
  Activity, ShieldAlert, Zap, TrendingUp, Mountain, TreePine,
  Droplets, Swords, Plane, Target, Rocket, Anchor, Shield, Crosshair
} from 'lucide-react'

type RegionRow = Database['public']['Tables']['regions']['Row']
type CountryEmbed = Pick<
  Database['public']['Tables']['countries']['Row'],
  'name' | 'slug' | 'regime'
>
type RegionData = RegionRow & { countries: CountryEmbed | null }

type BorderRow = Pick<
  Database['public']['Tables']['region_borders']['Row'],
  'id' | 'region_id' | 'neighboring_region_id' | 'border_type' | 'is_active'
>
type NeighborRegionData = Pick<
  RegionRow,
  'id' | 'name' | 'biome' | 'relief' | 'is_coast' | 'coat_of_arms_source_url'
>
type BorderData = {
  id: string
  neighboring_region_id: string
  border_type: 'land'
  neighboring_region: NeighborRegionData | null
}

type ProductionTax = {
  resource: string
  multiplier: number
  allowed: boolean
}

type TerrainRuleRow = {
  allowed: boolean
  multiplier: number
  building: { type: string; produces: string | null } | null
}

type CombatRuleRow = {
  unit_type: string
  relief: string
  atk_multiplier: number
  def_multiplier: number
}

type CombatRule = {
  unit_type: string
  atk_multiplier: number
  def_multiplier: number
}

type CombatUnitDef = {
  key: string
  label: string
  icon: ReactNode
}

const BIOME_STYLES: Record<string, string> = {
  deserto: 'text-yellow-500 bg-yellow-500/10 border-yellow-500/30',
  pradarias: 'text-lime-500 bg-lime-500/10 border-lime-500/30',
  pradaria: 'text-lime-500 bg-lime-500/10 border-lime-500/30',
  floresta: 'text-green-500 bg-green-500/10 border-green-500/30',
  taiga: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/30',
}

const RELIEF_STYLES: Record<string, string> = {
  planicie: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
  planície: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
  planalto: 'text-orange-400 bg-orange-500/10 border-orange-500/30',
  montanha: 'text-stone-400 bg-stone-500/10 border-stone-500/30',
  montanhas: 'text-stone-400 bg-stone-500/10 border-stone-500/30',
  colina: 'text-amber-500 bg-amber-500/10 border-amber-500/30',
  colinas: 'text-amber-500 bg-amber-500/10 border-amber-500/30',
}

const COMBAT_UNITS: CombatUnitDef[] = [
  { key: 'infantry',        label: 'Soldados',      icon: <Users size={14} /> },
  { key: 'tank',            label: 'Tanques',       icon: <Shield size={14} /> },
  { key: 'artillery',       label: 'Artilharia',    icon: <Crosshair size={14} /> },
  { key: 'helicopter',      label: 'Helicópteros',  icon: <Plane size={14} className="rotate-45" /> },
  { key: 'aircraft',        label: 'Aviões',        icon: <Plane size={14} /> },
  { key: 'drone',           label: 'Drones',        icon: <Target size={14} /> },
  { key: 'missile',         label: 'Mísseis',       icon: <Rocket size={14} /> },
  { key: 'destroyer',       label: 'Navios',        icon: <Anchor size={14} /> },
  { key: 'submarine',       label: 'Submarinos',    icon: <Anchor size={14} className="rotate-180" /> },
  { key: 'nuclear_warhead', label: 'Ogivas',        icon: <Zap size={14} /> },
]

function normalizeKey(v: string) {
  return v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

const getBiomeColor = (biome: string) => {
  const b = normalizeKey(biome)
  for (const key of Object.keys(BIOME_STYLES)) {
    if (b.includes(normalizeKey(key))) return BIOME_STYLES[key]
  }
  return 'text-gray-400 bg-gray-500/10 border-gray-500/30'
}

const getReliefColor = (relief: string) => {
  const r = normalizeKey(relief)
  for (const key of Object.keys(RELIEF_STYLES)) {
    if (r.includes(normalizeKey(key))) return RELIEF_STYLES[key]
  }
  return 'text-gray-400 bg-gray-500/10 border-gray-500/30'
}

function resourceLabel(resource: string) {
  const map: Record<string, string> = {
    food: 'Comida', water: 'Água', wood: 'Madeira', oil: 'Petróleo',
    iron: 'Ferro', coal: 'Carvão', gold: 'Ouro', uranium: 'Urânio',
    steel: 'Aço', concrete: 'Concreto', energy: 'Energia',
  }
  return map[resource] ?? resource
}

function pctFromMult(mult: number): number {
  return Math.round((mult - 1) * 100)
}

function formatPct(pct: number): string {
  return `${pct > 0 ? '+' : ''}${pct}%`
}

export default function RegionPage() {
  const params = useParams()
  const router = useRouter()
  const regionId = (params?.id ?? params?.slug) as string | undefined

  const [loading, setLoading] = useState(true)
  const [region, setRegion] = useState<RegionData | null>(null)
  const [borders, setBorders] = useState<BorderData[]>([])
  const [factoriesCount, setFactoriesCount] = useState(0)
  const [productionTaxes, setProductionTaxes] = useState<ProductionTax[]>([])
  const [combatRules, setCombatRules] = useState<CombatRule[]>([])
  const [combatLoaded, setCombatLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function fetchRegionData() {
      if (!regionId) { setLoading(false); return }
      setLoading(true)

      try {
        const { data: regionData, error: regionError } = await supabase
          .from('regions')
          .select('*, countries (name, slug, regime)')
          .eq('id', regionId)
          .maybeSingle()

        if (regionError) throw regionError
        if (!regionData) {
          if (!cancelled) {
            setRegion(null); setBorders([]); setProductionTaxes([]); setCombatRules([]); setCombatLoaded(true)
          }
          return
        }

        const typedRegion = regionData as RegionData
        if (!cancelled) setRegion(typedRegion)

        const { count: bldCount } = await supabase
          .from('buildings').select('*', { count: 'exact', head: true }).eq('region_id', regionId)
        if (!cancelled) setFactoriesCount(bldCount || 0)

        // Fronteiras
        const { data: bordersRaw, error: bordersError } = await supabase
          .from('region_borders')
          .select('id, region_id, neighboring_region_id, border_type, is_active')
          .or(`region_id.eq.${regionId},neighboring_region_id.eq.${regionId}`)
          .eq('border_type', 'land').eq('is_active', true)

        if (!bordersError && bordersRaw && bordersRaw.length > 0) {
          const neighborIds = (bordersRaw as BorderRow[]).map(b =>
            b.region_id === regionId ? b.neighboring_region_id : b.region_id
          )
          const { data: neighborsData } = await supabase
            .from('regions').select('id, name, biome, relief, is_coast, coat_of_arms_source_url').in('id', neighborIds)
          const formatted: BorderData[] = (bordersRaw as BorderRow[]).map(border => {
            const nid = border.region_id === regionId ? border.neighboring_region_id : border.region_id
            const neighbor = (neighborsData as NeighborRegionData[] | null)?.find(r => r.id === nid) ?? null
            return { id: border.id, neighboring_region_id: nid, border_type: 'land', neighboring_region: neighbor }
          })
          if (!cancelled) setBorders(formatted)
        } else if (!cancelled) setBorders([])

        // Taxas de produção
        if (typedRegion.terrain_id) {
          const { data: rulesData } = await supabase
            .from('terrain_building_rules')
            .select('allowed, multiplier, building:building_catalog (type, produces)')
            .eq('terrain_id', typedRegion.terrain_id)
          if (rulesData) {
            const map = new Map<string, ProductionTax>()
            for (const rule of rulesData as unknown as TerrainRuleRow[]) {
              const resource = rule.building?.produces?.toLowerCase()
              if (!resource) continue
              const mult = Number(rule.multiplier ?? 1)
              const allowed = Boolean(rule.allowed)
              const existing = map.get(resource)
              if (!existing || (allowed && mult > existing.multiplier)) {
                map.set(resource, { resource, multiplier: mult, allowed })
              }
            }
            if (!cancelled) setProductionTaxes(Array.from(map.values()).sort((a, b) => a.resource.localeCompare(b.resource)))
          }
        } else if (!cancelled) setProductionTaxes([])

        // Modificadores de combate — busca TUDO e filtra por relevo normalizado
        setCombatLoaded(false)
        if (typedRegion.relief) {
          const { data: combatData, error: combatError } = await supabase
            .from('terrain_combat_rules')
            .select('unit_type, relief, atk_multiplier, def_multiplier')

          if (combatError) {
            console.error('[regiao] terrain_combat_rules error:', combatError)
            if (!cancelled) { setCombatRules([]); setCombatLoaded(true) }
          } else if (combatData) {
            const target = normalizeKey(typedRegion.relief)
            const all = combatData as CombatRuleRow[]
            const matched = all.filter(r => r.relief && normalizeKey(r.relief) === target)
            if (process.env.NODE_ENV !== 'production') {
              console.debug('[regiao] terrain_combat_rules', {
                targetRelief: typedRegion.relief,
                targetNormalized: target,
                total: all.length,
                matched: matched.length,
                distinctReliefs: Array.from(new Set(all.map(r => r.relief))),
              })
            }
            if (!cancelled) {
              setCombatRules(matched.map(r => ({
                unit_type: r.unit_type,
                atk_multiplier: Number(r.atk_multiplier),
                def_multiplier: Number(r.def_multiplier),
              })))
              setCombatLoaded(true)
            }
          } else if (!cancelled) {
            setCombatRules([]); setCombatLoaded(true)
          }
        } else {
          if (!cancelled) { setCombatRules([]); setCombatLoaded(true) }
        }
      } catch (err) {
        console.error('Erro ao carregar região:', err)
        if (!cancelled) setRegion(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchRegionData()
    return () => { cancelled = true }
  }, [regionId])

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!region) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-white">
        <h1 className="text-3xl font-black font-mono">404</h1>
        <p className="text-white/50 text-xs font-mono uppercase tracking-widest">Região não encontrada.</p>
        <button onClick={() => router.back()} className="btn-primary text-xs py-2 px-4">Voltar</button>
      </div>
    )
  }

  const combatByUnit = new Map<string, CombatRule>()
  for (const r of combatRules) combatByUnit.set(r.unit_type, r)

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* BANNER */}
        <div className="relative w-full h-48 md:h-64 rounded-sm overflow-hidden border border-[#1B2A44] shadow-lg bg-[#0B1220]">
          {region.image_url ? (
            <img src={region.image_url} alt={region.name} className="w-full h-full object-cover opacity-80" />
          ) : (
            <div className="w-full h-full flex items-center justify-center"><MapPin size={48} className="text-white/10" /></div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#05070D] via-[#05070D]/60 to-transparent" />
          <div className="absolute top-2.5 left-2.5 z-20">
            <button onClick={() => router.back()} className="bg-black/60 hover:bg-black/90 text-white p-2 rounded-sm backdrop-blur-md border border-[#1B2A44] transition-all" aria-label="Voltar">
              <ArrowLeft size={16} />
            </button>
          </div>
          <div className="absolute bottom-0 inset-x-0 p-3 md:p-4 flex items-end gap-3 z-10">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-sm border-2 border-[#1B2A44] bg-[#0B1220] overflow-hidden shadow-2xl shrink-0 flex items-center justify-center p-1">
              {region.coat_of_arms_source_url ? (
                <img src={region.coat_of_arms_source_url} alt="Brasão" className="w-full h-full object-contain drop-shadow-md" />
              ) : (
                <Shield size={32} className="text-white/20" />
              )}
            </div>
            <div className="flex flex-col mb-1 min-w-0">
              <h1 className="text-2xl md:text-4xl font-black text-white uppercase tracking-wider leading-none drop-shadow-xl truncate">
                {region.name}
              </h1>
            </div>
          </div>
        </div>

        {/* MINI CARDS DE TERRENO */}
        <div className="flex justify-end gap-1.5 flex-wrap mt-1">
          {region.biome && (
            <div className={`border rounded-sm px-2 py-1 flex flex-col items-center justify-center min-w-[64px] shadow-sm ${getBiomeColor(region.biome)}`}>
              <TreePine size={12} className="mb-0.5" />
              <span className="text-[9px] font-black uppercase tracking-wider">{region.biome}</span>
            </div>
          )}
          {region.relief && (
            <div className={`border rounded-sm px-2 py-1 flex flex-col items-center justify-center min-w-[64px] shadow-sm ${getReliefColor(region.relief)}`}>
              <Mountain size={12} className="mb-0.5" />
              <span className="text-[9px] font-black uppercase tracking-wider">{region.relief}</span>
            </div>
          )}
          {region.is_coast && (
            <div className="border rounded-sm px-2 py-1 flex flex-col items-center justify-center min-w-[64px] shadow-sm text-cyan-400 bg-cyan-500/10 border-cyan-500/30">
              <Droplets size={12} className="mb-0.5" />
              <span className="text-[9px] font-black uppercase tracking-wider">Anfíbio</span>
            </div>
          )}
        </div>

        {/* ATIVIDADE */}
        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm overflow-hidden shadow-lg">
          <div className="bg-[#101A2E] border-b border-[#1B2A44] px-3 py-1.5 flex items-center gap-2">
            <Activity size={13} className="text-primary" />
            <h2 className="text-white font-bold text-[11px] uppercase tracking-widest">Atividade da Região</h2>
          </div>
          <div className="flex flex-col p-1.5">
            {region.countries?.slug ? (
              <Link href={`/game/pais/${encodeURIComponent(region.countries.slug)}`} className="flex items-center justify-between p-2 border-b border-[#1B2A44] hover:bg-white/5 transition-colors">
                <div className="flex items-center gap-2">
                  <Landmark className="text-blue-400" size={16} />
                  <div className="flex flex-col">
                    <span className="text-white font-bold uppercase tracking-wider text-[11px]">{region.countries.name}</span>
                    <span className="text-primary text-[9px] font-mono">{region.countries.regime || 'Não definido'}</span>
                  </div>
                </div>
                <ArrowLeft size={14} className="text-white/30 rotate-180" />
              </Link>
            ) : (
              <div className="flex items-center justify-between p-2 border-b border-[#1B2A44]">
                <div className="flex items-center gap-2">
                  <Landmark className="text-blue-400" size={16} />
                  <div className="flex flex-col">
                    <span className="text-white font-bold uppercase tracking-wider text-[11px]">{region.countries?.name || 'Independente'}</span>
                    <span className="text-primary text-[9px] font-mono">{region.countries?.regime || 'Não definido'}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between p-2 border-b border-[#1B2A44]">
              <div className="flex items-center gap-2">
                <Users className="text-green-400" size={16} />
                <div className="flex flex-col">
                  <span className="text-white font-bold uppercase tracking-wider text-[11px]">Habitantes</span>
                  <span className="text-white/40 text-[9px] font-mono">População total na região</span>
                </div>
              </div>
              <span className="text-green-400 font-black font-mono text-sm">{formatPopulation(region.population || 0)}</span>
            </div>

            <div className="flex items-center justify-between p-2 border-b border-[#1B2A44]">
              <div className="flex items-center gap-2">
                <Building2 className="text-emerald-400" size={16} />
                <div className="flex flex-col">
                  <span className="text-white font-bold uppercase tracking-wider text-[11px]">Edifícios</span>
                  <span className="text-white/40 text-[9px] font-mono">Instalações de produção</span>
                </div>
              </div>
              <span className="text-emerald-400 font-black font-mono text-sm">{factoriesCount}</span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 p-2">
              <div className="bg-[#101A2E] rounded-sm border border-[#1B2A44] p-1.5 flex flex-col items-center">
                <ShieldAlert size={13} className="text-red-400 mb-1" />
                <span className="text-[9px] font-bold text-white/50 uppercase tracking-wider">Doenças</span>
                <span className="text-[11px] font-black text-white font-mono">{formatNumber(region.diseases || 0)}</span>
              </div>
              <div className="bg-[#101A2E] rounded-sm border border-[#1B2A44] p-1.5 flex flex-col items-center">
                <Zap size={13} className="text-orange-400 mb-1" />
                <span className="text-[9px] font-bold text-white/50 uppercase tracking-wider">Poluição</span>
                <span className="text-[11px] font-black text-white font-mono">{formatNumber(region.pollution || 0)}</span>
              </div>
              <div className="bg-[#101A2E] rounded-sm border border-[#1B2A44] p-1.5 flex flex-col items-center">
                <TrendingUp size={13} className="text-green-400 mb-1" />
                <span className="text-[9px] font-bold text-white/50 uppercase tracking-wider">Cresc. Pop.</span>
                <span className="text-[11px] font-black text-white font-mono">+{Number(region.population_growth || 0).toFixed(1)}%</span>
              </div>
              <div className="bg-[#101A2E] rounded-sm border border-[#1B2A44] p-1.5 flex flex-col items-center">
                <TrendingUp size={13} className="text-blue-400 mb-1" />
                <span className="text-[9px] font-bold text-white/50 uppercase tracking-wider">HDI</span>
                <span className="text-[11px] font-black text-white font-mono">{Number(region.idh || 0).toFixed(3)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* FRONTEIRAS — cores dinâmicas */}
        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm overflow-hidden shadow-lg">
          <div className="bg-[#101A2E] border-b border-[#1B2A44] px-3 py-1.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin size={13} className="text-primary" />
              <h2 className="text-white font-bold text-[11px] uppercase tracking-widest">Fronteiras ({borders.length})</h2>
            </div>
          </div>
          <div className="flex flex-col p-1.5">
            {borders.length === 0 ? (
              <p className="text-white/40 text-[10px] text-center py-3 font-mono uppercase">Nenhuma fronteira registrada</p>
            ) : (
              borders.map(border => {
                const nbBiome = border.neighboring_region?.biome
                const nbRelief = border.neighboring_region?.relief
                return (
                  <Link key={border.id} href={`/game/regiao/${border.neighboring_region_id}`}
                    className="flex items-center justify-between p-2 border-b border-[#1B2A44] last:border-0 hover:bg-white/5 transition-colors group">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-black/50 border border-[#1B2A44] flex items-center justify-center">
                        {border.neighboring_region?.coat_of_arms_source_url ? (
                          <img src={border.neighboring_region.coat_of_arms_source_url} alt={`Brasão de ${border.neighboring_region.name}`} className="w-full h-full object-contain p-0.5" />
                        ) : (
                          <MapPin size={12} className="text-white/40" />
                        )}
                      </div>
                      <span className="text-white font-bold text-[11px] group-hover:text-primary transition-colors">
                        {border.neighboring_region?.name || 'Desconhecido'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {nbBiome ? (
                        <span className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-sm border ${getBiomeColor(nbBiome)}`}>
                          {nbBiome}
                        </span>
                      ) : (
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-sm border text-gray-400 bg-gray-500/10 border-gray-500/30">N/A</span>
                      )}
                      {nbRelief ? (
                        <span className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-sm border ${getReliefColor(nbRelief)}`}>
                          {nbRelief}
                        </span>
                      ) : (
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-sm border text-gray-400 bg-gray-500/10 border-gray-500/30">N/A</span>
                      )}
                      <ArrowLeft size={12} className="text-white/30 rotate-180 ml-0.5" />
                    </div>
                  </Link>
                )
              })
            )}
          </div>
        </div>

        {/* MODIFICADORES DE COMBATE */}
        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm overflow-hidden shadow-lg">
          <div className="bg-[#101A2E] border-b border-[#1B2A44] px-3 py-1.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Swords size={13} className="text-primary" />
              <h2 className="text-white font-bold text-[11px] uppercase tracking-widest">
                Modificadores de Combate{region.relief ? ` · ${region.relief}` : ''}
              </h2>
            </div>
            <span className="text-[9px] font-mono text-white/40 uppercase tracking-wider">
              Vale na região onde a batalha ocorre
            </span>
          </div>

          <div className="p-2">
            {!combatLoaded ? (
              <div className="space-y-1.5">
                {[1, 2, 3, 4, 5].map(i => (
                  <div key={i} className="h-7 bg-[#101A2E] rounded-sm animate-pulse" />
                ))}
              </div>
            ) : combatRules.length === 0 ? (
              <p className="text-white/40 text-[10px] text-center py-3 font-mono uppercase">
                Sem modificadores cadastrados para este terreno
              </p>
            ) : (
              <>
                <div className="grid grid-cols-[1fr_56px_56px] gap-2 px-2 pb-1.5 border-b border-[#1B2A44] text-[9px] font-bold text-white/40 uppercase tracking-wider">
                  <span>Unidade</span>
                  <span className="text-right">Atq</span>
                  <span className="text-right">Def</span>
                </div>
                <div className="flex flex-col">
                  {COMBAT_UNITS.map(unit => {
                    const rule = combatByUnit.get(unit.key)
                    const atkPct = rule ? pctFromMult(rule.atk_multiplier) : 0
                    const defPct = rule ? pctFromMult(rule.def_multiplier) : 0
                    const hasRule = Boolean(rule)
                    return (
                      <div key={unit.key} className="grid grid-cols-[1fr_56px_56px] items-center gap-2 px-2 py-1.5 hover:bg-white/5 rounded-sm transition-colors border-b border-[#1B2A44] last:border-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-white/40 shrink-0">{unit.icon}</span>
                          <span className="text-white font-bold text-[11px] truncate">{unit.label}</span>
                        </div>
                        <span className={`text-[11px] font-mono font-bold text-right ${
                          !hasRule || atkPct === 0 ? 'text-white/40' : atkPct > 0 ? 'text-green-400' : 'text-red-400'
                        }`}>
                          {hasRule ? formatPct(atkPct) : '—'}
                        </span>
                        <span className={`text-[11px] font-mono font-bold text-right ${
                          !hasRule || defPct === 0 ? 'text-white/40' : defPct > 0 ? 'text-green-400' : 'text-red-400'
                        }`}>
                          {hasRule ? formatPct(defPct) : '—'}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* TAXAS DE PRODUÇÃO */}
        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm overflow-hidden shadow-lg">
          <div className="bg-[#101A2E] border-b border-[#1B2A44] px-3 py-1.5 flex items-center gap-2">
            <Activity size={13} className="text-primary" />
            <h2 className="text-white font-bold text-[11px] uppercase tracking-widest">Taxas de Produção</h2>
          </div>
          <div className="p-3 flex flex-col gap-1">
            <div className="grid grid-cols-2 text-[9px] font-bold text-white/40 uppercase tracking-wider px-1.5 pb-1.5 border-b border-[#1B2A44]">
              <span>Recurso</span>
              <span className="text-right">Multiplicador</span>
            </div>
            {productionTaxes.length === 0 ? (
              <p className="text-white/40 text-[10px] text-center py-3 font-mono uppercase">Nenhum recurso permitido neste terreno</p>
            ) : (
              productionTaxes.map(tax => (
                <div key={tax.resource} className="grid grid-cols-2 items-center text-[11px] font-mono px-1.5 py-1 hover:bg-white/5 rounded-sm transition-colors">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${tax.allowed ? 'bg-blue-400' : 'bg-red-400'}`} />
                    <span className="text-white capitalize">{resourceLabel(tax.resource)}</span>
                  </div>
                  <span className={`text-right font-bold ${tax.allowed ? 'text-green-400' : 'text-red-400'}`}>
                    {tax.allowed ? `x${tax.multiplier.toFixed(2).replace('.', ',')}` : 'PROIBIDO'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  )
}