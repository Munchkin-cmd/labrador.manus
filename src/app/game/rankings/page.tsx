'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { 
  Trophy, ArrowLeft, RefreshCw, 
  Activity, Coins, Building2, Percent, Swords, 
  Newspaper, Package, Factory, TrendingDown
} from 'lucide-react'

type RankingType = {
  country_id: number
  name: string
  flag_emoji: string
  flagUrl: string | null
  slug: string | null
  value: number
  formattedValue: string
}

type SelectOption = {
  group: string
  label: string
  value: string
}

const GROUP_COLORS: Record<string, string> = {
  'Indicadores': 'border-blue-500/30 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20',
  'Economia': 'border-green-500/30 bg-green-500/10 text-green-400 hover:bg-green-500/20',
  'Edifícios e Regiões': 'border-orange-500/30 bg-orange-500/10 text-orange-400 hover:bg-orange-500/20',
  'Taxas': 'border-purple-500/30 bg-purple-500/10 text-purple-400 hover:bg-purple-500/20',
  'Militar': 'border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20',
  'Artigos': 'border-yellow-500/30 bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20',
  'Estoque de Recursos': 'border-cyan-500/30 bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20',
  'Produção de Recursos': 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20',
  'Consumo de Recursos': 'border-pink-500/30 bg-pink-500/10 text-pink-400 hover:bg-pink-500/20',
}

const GROUP_ICONS: Record<string, any> = {
  'Indicadores': Activity, 'Economia': Coins, 'Edifícios e Regiões': Building2,
  'Taxas': Percent, 'Militar': Swords, 'Artigos': Newspaper,
  'Estoque de Recursos': Package, 'Produção de Recursos': Factory, 'Consumo de Recursos': TrendingDown,
}

const formatRankingValue = (value: number, isMoney: boolean = false) => {
  const suffixes = [
    { value: 1e33, symbol: 'D' }, { value: 1e30, symbol: 'N' }, { value: 1e27, symbol: 'O' },
    { value: 1e24, symbol: 'Sp' }, { value: 1e21, symbol: 'Sx' }, { value: 1e18, symbol: 'Qi' },
    { value: 1e15, symbol: 'Q' }, { value: 1e12, symbol: 'T' }, { value: 1e9, symbol: 'B' },
    { value: 1e6, symbol: 'M' }, { value: 1e3, symbol: 'K' }
  ]
  const tier = suffixes.find(t => Math.abs(value) >= t.value)
  const prefix = isMoney ? '$' : ''
  if (tier) return `${prefix}${(value / tier.value).toFixed(2)}${tier.symbol}`
  return `${prefix}${value.toFixed(0)}`
}

export default function RankingsPage() {
  const [loading, setLoading] = useState(true)
  const [rawData, setRawData] = useState<any>({
    countries: [], economies: [], militaries: [], buildings: [], catalog: [], equipmentCatalog: [],
    regions: [], articles: [], taxes: []
  })
  
  const [activeGroup, setActiveGroup] = useState<string>('Indicadores')
  const [selectedMetric, setSelectedMetric] = useState<string>('idh')
  const [rankings, setRankings] = useState<RankingType[]>([])

  const options: SelectOption[] = [
    { group: 'Indicadores', label: 'IDH', value: 'idh' },
    { group: 'Indicadores', label: 'Cresc. Populacional', value: 'population_growth' },
    { group: 'Indicadores', label: 'Inflação', value: 'inflation' },
    { group: 'Indicadores', label: 'Poluição', value: 'pollution' },
    { group: 'Indicadores', label: 'População', value: 'population' },
    { group: 'Economia', label: 'Dinheiro', value: 'money' },
    { group: 'Economia', label: 'Receitas', value: 'revenue' },
    { group: 'Economia', label: 'Despesas Totais', value: 'expenses' },
    { group: 'Economia', label: 'Exportação', value: 'exports' },
    { group: 'Economia', label: 'Importação', value: 'imports' },
    { group: 'Economia', label: 'Manut. de Infraestrutura', value: 'infra_maintenance' },
    { group: 'Economia', label: 'Manut. Militar (Est.)', value: 'military_maintenance' },
    { group: 'Edifícios e Regiões', label: 'Total de Edifícios', value: 'total_buildings' },
    { group: 'Edifícios e Regiões', label: 'Total de Regiões', value: 'total_regions' },
    { group: 'Taxas', label: 'Imposto de Renda (%)', value: 'income_tax' },
    { group: 'Taxas', label: 'Imposto Propriedade (%)', value: 'property_tax' },
    { group: 'Taxas', label: 'Imposto Manufatura (%)', value: 'manufacturing_tax' },
    { group: 'Militar', label: 'Soldados', value: 'soldiers' },
    { group: 'Militar', label: 'Tanques', value: 'tanks' },
    { group: 'Militar', label: 'Aeronaves', value: 'aircraft' },
    { group: 'Militar', label: 'Navios', value: 'ships' },
    { group: 'Militar', label: 'Submarinos', value: 'submarines' },
    { group: 'Militar', label: 'Drones', value: 'drones' },
    { group: 'Militar', label: 'Mísseis', value: 'missiles' },
    { group: 'Militar', label: 'Ogivas', value: 'warheads' },
    { group: 'Militar', label: 'Helicópteros', value: 'helicopters' },
    { group: 'Militar', label: 'Artilharia', value: 'artillery' },
    { group: 'Artigos', label: 'Total de Artigos', value: 'total_articles' },
    { group: 'Artigos', label: 'Mais Votos (Likes)', value: 'total_likes' },
  ]

  // ✅ Adicionando Água e Concreto
  const resources = [
    { key: 'food', label: 'Comida' }, { key: 'gold', label: 'Ouro' }, { key: 'iron', label: 'Ferro' },
    { key: 'oil', label: 'Petróleo' }, { key: 'wood', label: 'Madeira' }, { key: 'uranium', label: 'Urânio' },
    { key: 'coal', label: 'Carvão' }, { key: 'steel', label: 'Aço' }, { key: 'energy', label: 'Energia' },
    { key: 'water', label: 'Água' }, { key: 'concrete', label: 'Concreto' },
  ]

  resources.forEach(res => {
    options.push({ group: `Estoque de Recursos`, label: `Estoque de ${res.label}`, value: `stock_${res.key}` })
    options.push({ group: `Produção de Recursos`, label: `Produção de ${res.label}`, value: `prod_${res.key}` })
    options.push({ group: `Consumo de Recursos`, label: `Consumo de ${res.label}`, value: `cons_${res.key}` })
  })

  const groupedOptions = options.reduce((acc, opt) => {
    if (!acc[opt.group]) acc[opt.group] = []
    acc[opt.group].push(opt)
    return acc
  }, {} as Record<string, SelectOption[]>)

  const fetchAllData = useCallback(async () => {
    setLoading(true)
    const [
      { data: countries }, { data: economies }, { data: militaries },
      { data: buildings }, { data: catalog }, { data: equipmentCatalog }, { data: regions },
      { data: articles }, { data: taxes }
    ] = await Promise.all([
      supabase.from('countries').select('id, name, flag_emoji, slug, total_regions, users(flag_url)'),
      supabase.from('economy').select('*'),
      supabase.from('military').select('*'),
      supabase.from('buildings').select('country_id, building_type, quantity'),
      // ✅ Adicionado maint_water e maint_concrete no select
      supabase.from('building_catalog').select('type, profit_money, produces, produces_qty, maint_food, maint_gold, maint_iron, maint_oil, maint_wood, maint_uranium, maint_coal, maint_steel, maint_money, energy_cost, maint_water, maint_concrete'),
      supabase.from('equipment_catalog').select('type, maint_money'),
      supabase.from('regions').select('country_id, population, pollution').limit(10000),
      supabase.from('articles').select('country_id, likes'),
      supabase.from('taxes').select('country_id, income_tax, property_tax, manufacturing_tax')
    ])

    setRawData({
      countries: countries || [], economies: economies || [], militaries: militaries || [],
      buildings: buildings || [], catalog: catalog || [], equipmentCatalog: equipmentCatalog || [],
      regions: regions || [], articles: articles || [], taxes: taxes || []
    })
    setLoading(false)
  }, [])

  useEffect(() => { fetchAllData() }, [fetchAllData])

  useEffect(() => {
    if (loading || rawData.countries.length === 0) return

    const { countries, economies, militaries, buildings, catalog, equipmentCatalog, regions, articles, taxes } = rawData

    const calculated = countries.map((c: any) => {
      const eco = economies.find((e: any) => Number(e.country_id) === Number(c.id)) || {}
      const mil = militaries.find((m: any) => Number(m.country_id) === Number(c.id)) || {}
      const tax = taxes.find((t: any) => Number(t.country_id) === Number(c.id)) || {}
      
      const cBuildings = buildings.filter((b: any) => Number(b.country_id) === Number(c.id))
      const cRegions = regions.filter((r: any) => Number(r.country_id) === Number(c.id))
      const cArticles = articles.filter((a: any) => Number(a.country_id) === Number(c.id))
      
      const total_pop = cRegions.reduce((acc: number, r: any) => acc + (r.population || 0), 0)
      const total_pol = cRegions.reduce((acc: number, r: any) => acc + (r.pollution || 0), 0)
      const total_articles = cArticles.length
      const total_likes = cArticles.reduce((acc: number, a: any) => acc + (a.likes || 0), 0)

      // ✅ Inicializando water e concrete
      let prod: any = { food: 0, gold: 0, iron: 0, oil: 0, wood: 0, uranium: 0, coal: 0, steel: 0, energy: 0, water: 0, concrete: 0 }
      let cons: any = { food: 0, gold: 0, iron: 0, oil: 0, wood: 0, uranium: 0, coal: 0, steel: 0, energy: 0, water: 0, concrete: 0 }
      let total_buildings = 0
      let infra_maintenance = 0

      const inflation = Number(eco.inflation || 0)
      const inflationMultiplier = 1 + (inflation / 10)

      cBuildings.forEach((b: any) => {
        const cat = catalog.find((k: any) => k.type === b.building_type)
        if (!cat) return
        const qty = Number(b.quantity || 1)
        total_buildings += qty
        infra_maintenance += (cat.maint_money || 0) * qty * inflationMultiplier

        if (cat.produces && cat.produces_qty > 0) {
          const resKey = cat.produces.toLowerCase()
          if (prod[resKey] !== undefined) prod[resKey] += cat.produces_qty * qty
        }
        if (cat.energy_cost > 0) {
          cons.energy += cat.energy_cost * qty
          cons.oil += cat.energy_cost * qty * 0.5
          cons.coal += cat.energy_cost * qty * 0.5
        }
        
        // ✅ Adicionando water e concrete no loop de manutenção
        ;['food','gold','iron','oil','wood','uranium','coal','steel','water','concrete'].forEach(res => {
          if (cat[`maint_${res}`] > 0) cons[res] += cat[`maint_${res}`] * qty * inflationMultiplier
        })
      })

      let military_maintenance = 0
      equipmentCatalog.forEach((eq: any) => {
        const qty = Number(mil[eq.type] || 0)
        if (qty > 0) military_maintenance += qty * Number(eq.maint_money || 0)
      })

      const userData = Array.isArray(c.users) ? c.users[0] : c.users
      const flagUrl = userData?.flag_url || null

      const finalPopulation = Number(eco.population) || total_pop

      const merged: any = { 
        ...c, ...eco, ...mil, ...tax,
        population: finalPopulation, 
        pollution: total_pol,
        total_articles, total_likes, total_buildings, total_regions: Number(c.total_regions || 0),
        infra_maintenance, military_maintenance, flagUrl
      }

      resources.forEach(r => {
        merged[`stock_${r.key}`] = Number(eco[r.key] || 0)
        merged[`prod_${r.key}`] = prod[r.key] || 0
        merged[`cons_${r.key}`] = cons[r.key] || 0
      })
      return merged
    })

    const sorted: RankingType[] = calculated.map((c: any) => {
      let val = Number(c[selectedMetric] || 0)
      let formatted = formatRankingValue(val)

      if (['money', 'revenue', 'expenses', 'exports', 'imports', 'infra_maintenance', 'military_maintenance'].includes(selectedMetric)) {
        formatted = formatRankingValue(val, true)
      } else if (selectedMetric === 'population') {
        formatted = `${formatRankingValue(val)} hab`
      } else if (['idh'].includes(selectedMetric)) {
        formatted = val.toFixed(3)
      } else if (['inflation', 'population_growth', 'pollution', 'income_tax', 'property_tax', 'manufacturing_tax'].includes(selectedMetric)) {
        formatted = `${val.toFixed(1)}%`
      }

      return {
        country_id: c.id, name: c.name, flag_emoji: c.flag_emoji, flagUrl: c.flagUrl, slug: c.slug,
        value: val, formattedValue: formatted
      }
    })
    
    sorted.sort((a: RankingType, b: RankingType) => b.value - a.value)
    setRankings(sorted)
  }, [selectedMetric, rawData, loading])

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>

  return (
    <div className="max-w-5xl mx-auto pb-24 px-4 sm:px-6 pt-68">
      
      {/* Título e Botão de Atualizar */}
      <div className="flex items-center justify-between gap-2 mb-6">
        <div className="flex items-center gap-2">
          <div className="w-1 h-4 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)] shrink-0" />
          <h1 className="text-xl font-bold tracking-widest text-white uppercase font-mono flex items-center gap-2">
            <Trophy className="text-yellow-400" size={20} /> Rankings
          </h1>
        </div>
        
        <button 
          onClick={fetchAllData} 
          className="px-4 py-2 flex items-center gap-2 bg-surface-card border border-surface-border hover:bg-surface-input rounded-lg text-xs font-bold text-white/70 hover:text-white transition-colors shadow-lg"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> 
          <span className="hidden sm:inline">Atualizar</span>
        </button>
      </div>

      <Link href="/game/home" className="text-white/50 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-lg transition-colors inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest mb-6">
        <ArrowLeft size={14} /> Voltar
      </Link>

      {/* Filtros de Grupos */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 mb-4">
        {Object.keys(groupedOptions).map(group => {
          const Icon = GROUP_ICONS[group] || Activity
          return (
            <button
              key={group}
              onClick={() => setActiveGroup(group)}
              className={`flex items-center justify-center gap-2 border rounded-xl p-3 text-[10px] font-bold font-mono uppercase tracking-widest transition-all ${activeGroup === group ? 'ring-2 ring-primary shadow-[0_0_15px_rgba(59,130,246,0.3)] opacity-100' : 'opacity-60 hover:opacity-100'} ${GROUP_COLORS[group] || 'bg-surface-card border-surface-border text-white'}`}
            >
              <Icon size={14} /> {group}
            </button>
          )
        })}
      </div>

      {/* Seleção da Métrica */}
      {activeGroup && (
        <div className="bg-surface-card border border-surface-border rounded-xl p-4 mb-6 shadow-lg">
          <p className="text-[10px] text-white/40 font-mono uppercase tracking-widest mb-3">Selecione a métrica</p>
          <div className="flex flex-wrap gap-2">
            {groupedOptions[activeGroup].map(opt => (
              <button
                key={opt.value}
                onClick={() => setSelectedMetric(opt.value)}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors border ${selectedMetric === opt.value ? 'bg-primary border-primary text-white shadow-md' : 'bg-black/30 border-white/10 text-white/60 hover:bg-white/5 hover:text-white'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Lista */}
      <div className="bg-surface-card border border-surface-border rounded-xl overflow-hidden shadow-2xl animate-in fade-in">
        <div className="grid grid-cols-[50px_1fr_100px] sm:grid-cols-[60px_1fr_150px] gap-2 px-4 py-3 bg-surface-input border-b border-surface-border font-bold text-[10px] text-white/50 uppercase tracking-widest">
          <div className="text-center">Pos</div>
          <div>País</div>
          <div className="text-right">Valor</div>
        </div>
        <div className="max-h-[600px] overflow-y-auto custom-scrollbar">
          {rankings.map((r, idx) => {
            let medal = null;
            if (idx === 0) medal = <span className="text-xl">🥇</span>;
            else if (idx === 1) medal = <span className="text-xl">🥈</span>;
            else if (idx === 2) medal = <span className="text-xl">🥉</span>;
            else medal = <span className="text-white/40 font-mono text-sm">{idx + 1}º</span>;

            return (
              <div key={r.country_id} className="grid grid-cols-[50px_1fr_100px] sm:grid-cols-[60px_1fr_150px] gap-2 px-4 py-3 items-center border-b border-surface-border last:border-0 hover:bg-white/5 transition-colors group">
                <div className="flex justify-center">{medal}</div>
                <div className="flex items-center gap-3 truncate">
                  {r.flagUrl ? (
                    <img src={r.flagUrl} alt={r.name} className="w-7 h-4 object-cover rounded shadow-sm border border-white/10 shrink-0" />
                  ) : (
                    <span className="text-xl shrink-0">{r.flag_emoji}</span>
                  )}
                  <Link href={`/game/pais/${r.slug || r.country_id}`} className="text-white font-semibold text-sm truncate hover:text-primary transition-colors">
                    {r.name}
                  </Link>
                </div>
                <div className="text-right font-bold font-mono text-sm text-primary">
                  {r.formattedValue}
                </div>
              </div>
            )
          })}
        </div>
      </div>

    </div>
  )
}