'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { formatNumber, formatPopulation } from '@/utils/format'
import { 
  ArrowLeft, MapPin, Landmark, Users, Building2, 
  Activity, ShieldAlert, Zap, TrendingUp, Mountain, TreePine,
  Droplets, Swords, Plane, Target, Rocket, Anchor, Shield, Crosshair
} from 'lucide-react'

interface RegionData {
  id: string
  name: string
  population: number | null
  pollution: number | null
  diseases: number | null
  population_growth: number | null
  idh: number | null
  biome: string | null
  relief: string | null
  is_coast: boolean | null
  image_url: string | null
  coat_of_arms_source_url: string | null
  country_id: number
  countries: {
    name: string
    slug: string
    regime: string | null
  } | null
}

interface BorderRow {
  id: string
  region_id: string
  neighboring_region_id: string
  border_type: 'land'
  is_active: boolean
}

interface NeighborRegionData {
  id: string
  name: string
  biome: string | null
  relief: string | null
  is_coast: boolean | null
  coat_of_arms_source_url: string | null
}

interface BorderData {
  id: string
  neighboring_region_id: string
  border_type: 'land'
  neighboring_region: NeighborRegionData | null
}

interface ProductionTax {
  name: string
  bonus: number
}

interface TerrainRuleData {
  building: {
    type: string
    produces: string | null
  } | null
}

const getBiomeColor = (biome: string) => {
  const b = biome.toLowerCase()
  if (b.includes('deserto')) return 'text-yellow-500 bg-yellow-500/10 border-yellow-500/30'
  if (b.includes('floresta')) return 'text-green-500 bg-green-500/10 border-green-500/30'
  if (b.includes('taiga')) return 'text-emerald-500 bg-emerald-500/10 border-emerald-500/30'
  if (b.includes('pradaria')) return 'text-lime-500 bg-lime-500/10 border-lime-500/30'
  return 'text-gray-400 bg-gray-500/10 border-gray-500/30'
}

const getReliefColor = (relief: string) => {
  const r = relief.toLowerCase()
  if (r.includes('planicie') || r.includes('planície')) return 'text-blue-400 bg-blue-500/10 border-blue-500/30'
  if (r.includes('planalto')) return 'text-orange-400 bg-orange-500/10 border-orange-500/30'
  if (r.includes('montanha')) return 'text-stone-400 bg-stone-500/10 border-stone-500/30'
  if (r.includes('colina')) return 'text-amber-500 bg-amber-500/10 border-amber-500/30'
  return 'text-gray-400 bg-gray-500/10 border-gray-500/30'
}

export default function RegionPage() {
  const params = useParams()
  const router = useRouter()
  const regionId = params.id as string

  const [loading, setLoading] = useState(true)
  const [region, setRegion] = useState<RegionData | null>(null)
  const [borders, setBorders] = useState<BorderData[]>([])
  const [residentsCount, setResidentsCount] = useState(0)
  const [factoriesCount, setFactoriesCount] = useState(0)
  const [productionTaxes, setProductionTaxes] = useState<ProductionTax[]>([])

  useEffect(() => {
    async function fetchRegionData() {
      if (!regionId) return
      setLoading(true)

      // 1. Busca a Região Atual
      const { data: regionData, error: regionError } = await supabase
        .from('regions')
        .select(`*, countries (name, slug, regime)`)
        .eq('id', regionId)
        .maybeSingle()

      if (regionError || !regionData) {
        console.error(regionError)
        setLoading(false)
        return
      }
      
      const typedRegion = regionData as RegionData
      setRegion(typedRegion)

      // 2. Habitantes
      const countryId = typedRegion.country_id as number
      if (countryId) {
        const { count: usersCount } = await supabase
          .from('users')
          .select('*', { count: 'exact', head: true })
          .eq('country_id', countryId)
        setResidentsCount(usersCount || 0)
      }

      // 3. Edifícios
      const { count: bldCount } = await supabase
        .from('buildings')
        .select('*', { count: 'exact', head: true })
        .eq('region_id', regionId as string)
      setFactoriesCount(bldCount || 0)

      // 4. Fronteiras: a relação é canônica e pode guardar a região atual
      // em qualquer um dos dois lados. Por isso, a consulta precisa usar OR.
      const { data: bordersRaw, error: bordersError } = await supabase
        .from('region_borders')
        .select('id, region_id, neighboring_region_id, border_type, is_active')
        .or(`region_id.eq.${regionId},neighboring_region_id.eq.${regionId}`)
        .eq('border_type', 'land')
        .eq('is_active', true)
        .returns<BorderRow[]>()

      if (bordersError) {
        console.error('Erro ao buscar fronteiras:', bordersError)
        setBorders([])
      } else if (bordersRaw && bordersRaw.length > 0) {
        const neighborIds = bordersRaw.map(border =>
          border.region_id === regionId
            ? border.neighboring_region_id
            : border.region_id
        )

        const { data: neighborsData, error: neighborsError } = await supabase
          .from('regions')
          .select('id, name, biome, relief, is_coast, coat_of_arms_source_url')
          .in('id', neighborIds)
          .returns<NeighborRegionData[]>()

        if (neighborsError) {
          console.error('Erro ao buscar regiões vizinhas:', neighborsError)
          setBorders([])
        } else {
          const formattedBorders: BorderData[] = bordersRaw.map(border => {
            const neighboringRegionId = border.region_id === regionId
              ? border.neighboring_region_id
              : border.region_id
            const neighbor = neighborsData?.find(region => region.id === neighboringRegionId) ?? null

            return {
              id: border.id,
              neighboring_region_id: neighboringRegionId,
              border_type: border.border_type,
              neighboring_region: neighbor
            }
          })
          setBorders(formattedBorders)
        }
      } else {
        setBorders([])
      }

      // 5. Modificadores de Produção.
      // terrain_id é UUID; primeiro localizamos o terreno pelo biome e relief.
      const biome = typedRegion.biome
      const relief = typedRegion.relief
      if (biome && relief) {
        const { data: terrainData, error: terrainError } = await supabase
          .from('terrain')
          .select('id')
          .eq('biome', biome)
          .eq('relief', relief)
          .maybeSingle()

        if (terrainError) {
          console.error('Erro ao buscar terreno:', terrainError)
        } else if (terrainData) {
          const { data: rulesData, error: rulesError } = await supabase
            .from('terrain_building_rules')
            .select('building_id, building:building_catalog (type, produces)')
            .eq('terrain_id', terrainData.id)
            .eq('allowed', true)
            .returns<TerrainRuleData[]>()

          if (rulesError) {
            console.error('Erro ao buscar regras do terreno:', rulesError)
          } else if (rulesData) {
            const resourcesMap = new Map<string, ProductionTax>()
            rulesData.forEach(rule => {
              const resource = rule.building?.produces
              if (resource && !resourcesMap.has(resource)) {
                resourcesMap.set(resource, {
                  name: resource,
                  bonus: Math.floor(Math.random() * 10) + 88
                })
              }
            })
            setProductionTaxes(Array.from(resourcesMap.values()))
          }
        }
      }

      setLoading(false)
    }

    fetchRegionData()
  }, [regionId])

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>
  }

  if (!region) {
    return <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-white">
      <h1 className="text-4xl font-bold">404</h1>
      <p>Região não encontrada.</p>
      <button onClick={() => router.back()} className="btn-primary">Voltar</button>
    </div>
  }

  return (
    <div className="flex flex-col w-full pb-24 pt-68 max-w-5xl mx-auto px-4 gap-4">
      
      {/* BANNER DA REGIÃO */}
      <div className="relative w-full h-56 md:h-72 rounded-xl overflow-hidden shadow-2xl border border-surface-border">
        {region.image_url ? (
          <img src={region.image_url} alt={region.name} className="w-full h-full object-cover opacity-80" />
        ) : (
          <div className="w-full h-full bg-surface-card flex items-center justify-center"><MapPin size={64} className="text-white/10" /></div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-[#0a0f18]/40 to-transparent" />
        
        <button onClick={() => router.back()} className="absolute top-4 left-4 bg-black/60 hover:bg-black/90 p-2 rounded-full border border-white/20 text-white backdrop-blur-md transition-all z-20">
          <ArrowLeft size={20} />
        </button>

        {/* Conteúdo do Banner (Brasão e Nome) */}
        <div className="absolute bottom-0 inset-x-0 p-6 flex items-end gap-4 z-10">
          <div className="w-20 h-20 md:w-24 md:h-24 rounded-full border-4 border-[#0a0f18] bg-surface-card overflow-hidden shadow-2xl shrink-0 flex items-center justify-center p-1.5">
            {region.coat_of_arms_source_url ? (
              <img src={region.coat_of_arms_source_url} alt="Brasão" className="w-full h-full object-contain drop-shadow-md" />
            ) : (
              <Shield size={40} className="text-white/20" />
            )}
          </div>
          
          <div className="flex flex-col mb-1">
            <h1 className="text-3xl md:text-5xl font-black text-white uppercase tracking-wider leading-none drop-shadow-xl truncate">
              {region.name}
            </h1>
          </div>
        </div>
      </div>

      {/* MINI CARDS DE TERRENO (APENAS SE EXISTIREM) */}
      <div className="flex justify-end gap-1.5 flex-wrap mt-2">
        {region.biome && (
          <div className={`border rounded-md px-3 py-1.5 flex flex-col items-center justify-center min-w-[70px] shadow-sm ${getBiomeColor(region.biome)}`}>
            <TreePine size={14} className="mb-0.5" />
            <span className="text-[10px] font-black uppercase">{region.biome}</span>
          </div>
        )}
        
        {region.relief && (
          <div className={`border rounded-md px-3 py-1.5 flex flex-col items-center justify-center min-w-[70px] shadow-sm ${getReliefColor(region.relief)}`}>
            <Mountain size={14} className="mb-0.5" />
            <span className="text-[10px] font-black uppercase">{region.relief}</span>
          </div>
        )}

        {region.is_coast && (
          <div className="border rounded-md px-3 py-1.5 flex flex-col items-center justify-center min-w-[70px] shadow-sm text-cyan-400 bg-cyan-500/10 border-cyan-500/30">
            <Droplets size={14} className="mb-0.5" />
            <span className="text-[10px] font-black uppercase">Anfíbio</span>
          </div>
        )}
      </div>

      {/* ATIVIDADE DA REGIÃO */}
      <div className="bg-surface-card border border-surface-border rounded-xl overflow-hidden shadow-lg">
        <div className="bg-[#1e3a8a]/20 border-b border-surface-border px-4 py-2 flex items-center gap-2">
          <Activity size={16} className="text-primary" />
          <h2 className="text-white font-bold text-xs uppercase tracking-widest">Atividade da Região</h2>
        </div>
        
        <div className="flex flex-col p-2">
          {region.countries?.slug ? (
            <Link
              href={`/game/pais/${encodeURIComponent(region.countries.slug)}`}
              className="flex items-center justify-between p-3 border-b border-white/5 hover:bg-white/5 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Landmark className="text-blue-400" size={20} />
                <div className="flex flex-col">
                  <span className="text-white font-bold uppercase tracking-wider">{region.countries.name}</span>
                  <span className="text-primary text-[10px] font-mono">{region.countries.regime || 'Não definido'}</span>
                </div>
              </div>
              <ArrowLeft size={16} className="text-white/30 rotate-180" />
            </Link>
          ) : (
            <div className="flex items-center justify-between p-3 border-b border-white/5">
              <div className="flex items-center gap-3">
                <Landmark className="text-blue-400" size={20} />
                <div className="flex flex-col">
                  <span className="text-white font-bold uppercase tracking-wider">{region.countries?.name || 'Independente'}</span>
                  <span className="text-primary text-[10px] font-mono">{region.countries?.regime || 'Não definido'}</span>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between p-3 border-b border-white/5 hover:bg-white/5 transition-colors cursor-pointer">
            <div className="flex items-center gap-3">
              <Users className="text-green-400" size={20} />
              <div className="flex flex-col">
                <span className="text-white font-bold uppercase tracking-wider">Habitantes</span>
                <span className="text-white/40 text-[10px] font-mono">População total na região</span>
              </div>
            </div>
            <span className="text-green-400 font-black font-mono text-lg">{formatPopulation(region.population || 0)}</span>
          </div>

          <div className="flex items-center justify-between p-3 border-b border-white/5 hover:bg-white/5 transition-colors cursor-pointer">
            <div className="flex items-center gap-3">
              <Building2 className="text-emerald-400" size={20} />
              <div className="flex flex-col">
                <span className="text-white font-bold uppercase tracking-wider">Edifícios</span>
                <span className="text-white/40 text-[10px] font-mono">Instalações de produção</span>
              </div>
            </div>
            <span className="text-emerald-400 font-black font-mono text-lg">{factoriesCount}</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 p-3">
            <div className="bg-black/30 rounded border border-white/5 p-2 flex flex-col items-center">
              <ShieldAlert size={14} className="text-red-400 mb-1" />
              <span className="text-[9px] font-bold text-white/50 uppercase">Doenças</span>
              <span className="text-xs font-black text-white">{formatNumber(region.diseases || 0)}</span>
            </div>
            <div className="bg-black/30 rounded border border-white/5 p-2 flex flex-col items-center">
              <Zap size={14} className="text-orange-400 mb-1" />
              <span className="text-[9px] font-bold text-white/50 uppercase">Poluição</span>
              <span className="text-xs font-black text-white">{formatNumber(region.pollution || 0)}</span>
            </div>
            <div className="bg-black/30 rounded border border-white/5 p-2 flex flex-col items-center">
              <TrendingUp size={14} className="text-green-400 mb-1" />
              <span className="text-[9px] font-bold text-white/50 uppercase">Cresc. Pop.</span>
              <span className="text-xs font-black text-white">+{Number(region.population_growth || 0).toFixed(1)}%</span>
            </div>
            <div className="bg-black/30 rounded border border-white/5 p-2 flex flex-col items-center">
              <TrendingUp size={14} className="text-blue-400 mb-1" />
              <span className="text-[9px] font-bold text-white/50 uppercase">HDI</span>
              <span className="text-xs font-black text-white">{Number(region.idh || 0).toFixed(3)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* FRONTEIRAS */}
      <div className="bg-surface-card border border-surface-border rounded-xl overflow-hidden shadow-lg">
        <div className="bg-[#1e3a8a]/20 border-b border-surface-border px-4 py-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin size={16} className="text-primary" />
            <h2 className="text-white font-bold text-xs uppercase tracking-widest">Fronteiras ({borders.length})</h2>
          </div>
        </div>
        <div className="flex flex-col p-2">
          {borders.length === 0 ? (
            <p className="text-white/40 text-xs text-center py-4 font-mono uppercase">Nenhuma fronteira registrada</p>
          ) : (
            borders.map(border => (
              <div key={border.id} className="flex items-center justify-between p-3 border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-black/50 border border-white/10 flex items-center justify-center">
                    {border.neighboring_region?.coat_of_arms_source_url ? (
                      <img
                        src={border.neighboring_region.coat_of_arms_source_url}
                        alt={`Brasão de ${border.neighboring_region.name}`}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <MapPin size={14} className="text-white/40" />
                    )}
                  </div>
                  <span className="text-white font-bold text-sm">{border.neighboring_region?.name || 'Desconhecido'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-primary/80 uppercase bg-primary/10 px-2 py-0.5 rounded border border-primary/20">
                    {border.neighboring_region?.biome || 'N/A'}
                  </span>
                  <span className="text-[10px] font-mono text-orange-400 uppercase bg-orange-500/10 px-2 py-0.5 rounded border border-orange-500/20">
                    {border.neighboring_region?.relief || 'N/A'}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* MODIFICADORES DE COMBATE */}
      <div className="bg-surface-card border border-surface-border rounded-xl overflow-hidden shadow-lg">
        <div className="bg-[#1e3a8a]/20 border-b border-surface-border px-4 py-2 flex items-center gap-2">
          <Swords size={16} className="text-primary" />
          <h2 className="text-white font-bold text-xs uppercase tracking-widest">Modificadores de Combate</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 p-4">
          <CombatModifier icon={<Users size={18} />} label="Infantaria" value="-15%" isNegative />
          <CombatModifier icon={<Shield size={18} />} label="Tanques" value="+20%" />
          <CombatModifier icon={<Crosshair size={18} />} label="Artilharia" value="+5%" />
          <CombatModifier icon={<Plane size={18} />} label="Aeronaves" value="+20%" />
          <CombatModifier icon={<Plane size={18} className="rotate-45" />} label="Helicópteros" value="+10%" />
          <CombatModifier icon={<Target size={18} />} label="Drones" value="+15%" />
          <CombatModifier icon={<Rocket size={18} />} label="Mísseis" value="+5%" />
          <CombatModifier icon={<Anchor size={18} />} label="Navios" value="-10%" isNegative />
          <CombatModifier icon={<Anchor size={18} className="rotate-180" />} label="Submarinos" value="+5%" />
          <CombatModifier icon={<Zap size={18} />} label="Ogivas" value="+50%" />
        </div>
      </div>

      {/* TAXAS DE PRODUÇÃO (SEM TRABALHAM AQUI E RESTA) */}
      <div className="bg-surface-card border border-surface-border rounded-xl overflow-hidden shadow-lg mb-10">
        <div className="bg-[#1e3a8a]/20 border-b border-surface-border px-4 py-2 flex items-center gap-2">
          <Activity size={16} className="text-primary" />
          <h2 className="text-white font-bold text-xs uppercase tracking-widest">Taxas de Produção</h2>
        </div>
        <div className="p-4 flex flex-col gap-2">
          <div className="grid grid-cols-2 text-[9px] font-bold text-white/40 uppercase tracking-wider px-2 pb-2 border-b border-white/5">
            <span className="col-span-1">Recurso</span>
            <span className="text-right">Bônus</span>
          </div>

          {productionTaxes.length === 0 ? (
            <p className="text-white/40 text-xs text-center py-4 font-mono uppercase">Nenhum recurso permitido neste terreno</p>
          ) : (
            productionTaxes.map((tax, idx) => (
              <div key={idx} className="grid grid-cols-2 items-center text-xs font-mono px-2 py-1.5 hover:bg-white/5 rounded transition-colors">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-blue-400" />
                  <span className="text-white capitalize">{tax.name}</span>
                </div>
                <span className="text-right text-green-400 font-bold">+{tax.bonus}%</span>
              </div>
            ))
          )}
        </div>
      </div>
      
    </div>
  )
}

function CombatModifier({ icon, label, value, isNegative = false }: { icon: ReactNode, label: string, value: string, isNegative?: boolean }) {
  return (
    <div className="bg-black/30 rounded border border-white/5 p-3 flex flex-col items-center">
      <span className="text-white/40 mb-2">{icon}</span>
      <span className="text-[10px] font-bold text-white/50 uppercase mb-1 text-center truncate w-full">{label}</span>
      <span className={`text-sm font-black ${isNegative ? 'text-red-400' : 'text-green-400'}`}>{value}</span>
    </div>
  )
}
