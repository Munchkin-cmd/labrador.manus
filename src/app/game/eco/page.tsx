'use client'

import { useState, useEffect } from 'react'
import { useEco } from '@/hooks/useEco'
import { supabase } from '@/lib/supabase/client'
import { formatNumber, formatMoney } from '@/utils/format'
import NpcAdminPanel from '@/components/NpcAdminPanel'
import {
  Banknote, Coins, Pickaxe, Factory, Droplet, Flame, Trees, Atom,
  Wheat, Zap, Droplets, Box, Shield, Plane, Bot, Rocket, Radiation,
  Anchor, Ship, User, Clock, AlertTriangle, BarChart3, Mountain, TreePine,
  X, Loader2, Info, Hammer, Trash2
} from 'lucide-react'

const getBiomeColor = (biome: string) => {
  const b = biome.toLowerCase()
  if (b.includes('deserto')) return 'text-yellow-500 bg-yellow-500/10 border-yellow-500/30'
  if (b.includes('floresta')) return 'text-green-500 bg-green-500/10 border-green-500/30'
  if (b.includes('taiga')) return 'text-green-500 bg-green-500/10 border-green-500/30'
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

function fmtPct(n: number) {
  const p = Math.round((n - 1) * 100)
  return `${p >= 0 ? '+' : ''}${p}%`
}

function fmtMul(n: number) {
  return `x${n.toFixed(2).replace('.', ',')}`
}

function different(base: number, final: number) {
  return Math.floor(Number(final ?? 0)) !== Math.floor(Number(base ?? 0))
}

export default function ControlePage() {
  const { economy, buildings, countryData, economyRpc, regions, catalog, loading, error, getBuildingPreview, buildBuilding, demolishBuilding } = useEco()
  const [military, setMilitary] = useState<any>(null)
  const [timeLeft, setTimeLeft] = useState('15:00')

  const [showBuildModal, setShowBuildModal] = useState(false)
  const [selectedRegionId, setSelectedRegionId] = useState('')
  const [selectedBuildingType, setSelectedBuildingType] = useState('')
  const [buildingQuantity, setBuildingQuantity] = useState<string | number>(1)
  const [buildingPreview, setBuildingPreview] = useState<any>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [isBuilding, setIsBuilding] = useState(false)

  const [showDemolishModal, setShowDemolishModal] = useState(false)
  const [demolishRegionId, setDemolishRegionId] = useState('')
  const [demolishBuildingType, setDemolishBuildingType] = useState('')
  const [demolishQuantity, setDemolishQuantity] = useState<string | number>(1)
  const [isDemolishing, setIsDemolishing] = useState(false)

  useEffect(() => {
    async function fetchData() {
      if (!countryData?.id) return
      const { data: milData } = await supabase.from('military').select('*').eq('country_id', countryData.id).maybeSingle()
      setMilitary(milData)
    }
    fetchData()
  }, [countryData?.id])

  useEffect(() => {
    const updateTimer = () => {
      const now = new Date()
      const secondsIntoHour = now.getMinutes() * 60 + now.getSeconds()
      const cycleDuration = 15 * 60
      const secondsLeft = cycleDuration - (secondsIntoHour % cycleDuration)
      const mins = Math.floor(secondsLeft / 60)
      const secs = secondsLeft % 60
      setTimeLeft(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`)
    }
    updateTimer()
    const interval = setInterval(updateTimer, 1000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    async function fetchPreview() {
      if (!showBuildModal || !selectedRegionId || !selectedBuildingType) {
        setBuildingPreview(null)
        return
      }
      setLoadingPreview(true)
      const qty = Number(buildingQuantity) || 1
      const result = await getBuildingPreview(selectedRegionId, selectedBuildingType, qty)
      if (result && result.success) setBuildingPreview(result)
      else setBuildingPreview(null)
      setLoadingPreview(false)
    }
    const timeoutId = setTimeout(() => { fetchPreview() }, 300)
    return () => clearTimeout(timeoutId)
  }, [showBuildModal, selectedRegionId, selectedBuildingType, buildingQuantity, getBuildingPreview])

  async function handleBuild() {
    if (!selectedRegionId || !selectedBuildingType) return
    const qty = Number(buildingQuantity) || 1
    if (qty < 1) return
    setIsBuilding(true)
    const res = await buildBuilding(selectedRegionId, selectedBuildingType, qty)
    setIsBuilding(false)
    if (res.success) {
      setShowBuildModal(false)
      setSelectedRegionId('')
      setSelectedBuildingType('')
      setBuildingQuantity(1)
      alert('✅ Construção iniciada com sucesso!')
    } else {
      alert(`❌ ${res.error}`)
    }
  }

  async function handleDemolish() {
    if (!demolishRegionId || !demolishBuildingType) return
    const qty = Number(demolishQuantity) || 1
    if (qty < 1) return
    setIsDemolishing(true)
    const res = await demolishBuilding(demolishRegionId, demolishBuildingType, qty)
    setIsDemolishing(false)
    if (res.success) {
      setShowDemolishModal(false)
      setDemolishRegionId('')
      setDemolishBuildingType('')
      setDemolishQuantity(1)
      alert('✅ Edifício demolido com sucesso!')
    } else {
      alert(`❌ ${res.error}`)
    }
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <AlertTriangle size={40} className="text-red-400 mb-3" />
        <p className="text-white/80 font-bold mb-1 text-[11px] uppercase tracking-widest">Erro no Banco de Dados</p>
        <p className="text-red-400 font-mono text-[11px] max-w-lg mb-3">{error}</p>
        <button onClick={() => window.location.reload()} className="px-4 py-2 bg-primary hover:bg-primary-dark rounded-sm text-[#05202E] font-black text-[11px] uppercase tracking-wider transition-colors shadow-[0_0_10px_rgba(56,189,248,0.25)]">
          Recarregar Página
        </button>
      </div>
    )
  }

  if (loading || !economyRpc || !economy || !countryData) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  const paralyzedBuildings = buildings.filter((b: any) => b.is_paralyzed === true)
  const hasParalyzedBuildings = paralyzedBuildings.length > 0
  const hasParalyzedPowerPlants = paralyzedBuildings.some((b: any) => b.building_catalog?.produces === 'energy')

  const globalPollution = Number((economy as any).pollution || 0)
  const pollutionPenalty = Math.max(0.1, 1 - (globalPollution * 0.001))

  const uniqueBiomes = Array.from(new Set(regions.map(r => r.biome).filter(Boolean)))
  const uniqueReliefs = Array.from(new Set(regions.map(r => r.relief).filter(Boolean)))
  const hasCoast = regions.some(r => r.is_coast === true)

  const warehouseResources = [
    { icon: <Wheat size={14} />, label: 'Comida', value: (economy as any).food },
    { icon: <Banknote size={14} />, label: 'Dinheiro', value: economy.money, isMoney: true },
    { icon: <Coins size={14} />, label: 'Ouro', value: economy.gold },
    { icon: <Pickaxe size={14} />, label: 'Ferro', value: economy.iron },
    { icon: <Factory size={14} />, label: 'Aço', value: economy.steel },
    { icon: <Droplet size={14} />, label: 'Petróleo', value: economy.oil },
    { icon: <Flame size={14} />, label: 'Carvão', value: economy.coal },
    { icon: <Trees size={14} />, label: 'Madeira', value: economy.wood },
    { icon: <Atom size={14} />, label: 'Urânio', value: economy.uranium },
    { icon: <Zap size={14} />, label: 'Energia', value: economy.energy },
    { icon: <Droplets size={14} />, label: 'Água', value: (economy as any).water },
    { icon: <Box size={14} />, label: 'Concreto', value: (economy as any).concrete },
  ]

  const militaryItems = [
    { icon: <User size={14} />, label: 'Soldados', value: military?.infantry },
    { icon: <Shield size={14} />, label: 'Tanques', value: military?.tank },
    { icon: <Plane size={14} />, label: 'Aeronaves', value: military?.aircraft },
    { icon: <Flame size={14} />, label: 'Artilharia', value: military?.artillery },
    { icon: <Plane size={14} />, label: 'Helicópteros', value: military?.helicopter },
    { icon: <Bot size={14} />, label: 'Drones', value: military?.drone },
    { icon: <Rocket size={14} />, label: 'Mísseis', value: military?.missile },
    { icon: <Radiation size={14} />, label: 'Ogivas', value: military?.nuclear_warhead },
    { icon: <Ship size={14} />, label: 'Navios', value: military?.destroyer },
    { icon: <Anchor size={14} />, label: 'Submarinos', value: military?.submarine },
  ]

  // Agrupa edifícios por building_type na região selecionada (soma as quantidades de lotes diferentes)
  const groupedDemolishBuildings = (() => {
    const map = new Map<string, { building_type: string; name: string; quantity: number }>()
    for (const b of buildings) {
      if (b.region_id !== demolishRegionId) continue
      const existing = map.get(b.building_type)
      const qty = Number(b.quantity ?? 0)
      const name = b.building_catalog?.name || b.building_type
      if (existing) {
        existing.quantity += qty
      } else {
        map.set(b.building_type, { building_type: b.building_type, name, quantity: qty })
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
  })()

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* HEADER */}
        <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
          <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
          <div className="text-[11px] font-bold text-white uppercase tracking-widest flex items-center gap-1.5">
            <BarChart3 size={13} className="text-primary" /> CONTROLE DE RECURSOS
          </div>
        </div>

        {/* AÇÕES */}
        <div className="flex flex-col sm:flex-row gap-1.5">
          <button
            onClick={() => setShowBuildModal(true)}
            className="w-full sm:flex-1 bg-primary hover:bg-primary-dark text-[#05202E] font-black py-2.5 rounded-sm transition-colors flex items-center justify-center gap-1.5 shadow-[0_0_10px_rgba(56,189,248,0.25)] text-[11px] uppercase tracking-wider"
          >
            <Hammer size={14} /> CONSTRUIR EDIFÍCIO
          </button>
          <button
            onClick={() => setShowDemolishModal(true)}
            className="w-full sm:flex-1 bg-red-600 hover:bg-red-500 text-white font-black py-2.5 rounded-sm transition-colors flex items-center justify-center gap-1.5 shadow-lg text-[11px] uppercase tracking-wider"
          >
            <Trash2 size={14} /> DEMOLIR EDIFÍCIOS
          </button>
        </div>

        {/* PAINEL NPC (só admin) */}
        <NpcAdminPanel />

        {/* TERRENO (esquerda) + ANFÍBIO/TIMER (direita) */}
        <div className="flex justify-between items-start gap-2">

          {/* Esquerda: biomas + relevos lado a lado */}
          <div className="flex gap-1.5 flex-wrap flex-1">
            {uniqueBiomes.map((b, i) => (
              <div key={`b-${i}`} className={`border rounded-sm px-2.5 py-1.5 flex flex-col items-center justify-center shadow-sm ${getBiomeColor(b as string)}`}>
                <TreePine size={13} className="mb-0.5" />
                <span className="text-[10px] font-black uppercase tracking-wider">{b}</span>
              </div>
            ))}
            {uniqueReliefs.map((r, i) => (
              <div key={`r-${i}`} className={`border rounded-sm px-2.5 py-1.5 flex flex-col items-center justify-center shadow-sm ${getReliefColor(r as string)}`}>
                <Mountain size={13} className="mb-0.5" />
                <span className="text-[10px] font-black uppercase tracking-wider">{r}</span>
              </div>
            ))}
          </div>

          {/* Direita: Anfíbio em cima, Timer embaixo */}
          <div className="flex flex-col gap-1.5 items-end shrink-0">
            {hasCoast && (
              <div className="border rounded-sm px-2.5 py-1.5 flex items-center gap-1.5 shadow-sm text-cyan-400 bg-cyan-500/10 border-cyan-500/30">
                <Droplets size={13} />
                <span className="text-[10px] font-black uppercase tracking-wider">Anfíbio</span>
              </div>
            )}
            <div className="flex items-center gap-1 bg-[#101A2E] border border-[#1B2A44] px-2.5 py-1.5 rounded-sm text-primary font-mono text-[10px] font-bold">
              <Clock size={11} /> <span>{timeLeft}</span>
            </div>
          </div>

        </div>

        {/* ALERTAS */}
        {hasParalyzedBuildings && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-2.5 py-2 rounded-sm text-[10px] font-mono font-bold uppercase tracking-wider text-center flex items-center justify-center gap-2 shadow-[0_0_10px_rgba(239,68,68,0.15)] animate-pulse">
            <AlertTriangle size={14} /> ALERTA: VOCÊ TEM {paralyzedBuildings.length} EDIFÍCIOS PARALISADOS!
          </div>
        )}
        {hasParalyzedPowerPlants && (
          <div className="bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 px-2.5 py-2 rounded-sm text-[10px] font-mono font-bold uppercase tracking-wider text-center flex items-center justify-center gap-2">
            <Zap size={14} /> AVISO: USINAS PARALISADAS NÃO ESTÃO GERANDO ENERGIA!
          </div>
        )}
        {globalPollution > 0 && (
          <div className={`px-2.5 py-2 rounded-sm text-[10px] font-mono font-bold uppercase tracking-wider text-center flex items-center justify-center gap-2 border ${globalPollution > 50 ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-orange-500/10 border-orange-500/30 text-orange-400'}`}>
            <AlertTriangle size={14} /> A poluição está reduzindo sua produção e lucro em {(100 - (pollutionPenalty * 100)).toFixed(1)}%.
          </div>
        )}

        {/* ARMAZÉM */}
        <div>
          <div className="flex items-center gap-1.5 mb-1 pl-0.5">
            <div className="w-1 h-3 bg-primary/60 rounded-sm shrink-0" />
            <p className="text-[10px] font-bold text-white/60 uppercase tracking-widest font-mono">Armazém de Recursos</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {warehouseResources.map((item) => (
              <ItemCard key={item.label} icon={item.icon} label={item.label} value={Number(item.value ?? 0)} isMoney={item.isMoney} />
            ))}
          </div>
        </div>

        {/* MILITAR */}
        <div>
          <div className="flex items-center gap-1.5 mb-1 pl-0.5">
            <div className="w-1 h-3 bg-primary/60 rounded-sm shrink-0" />
            <p className="text-[10px] font-bold text-white/60 uppercase tracking-widest font-mono">Equipamentos Militares</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {militaryItems.map((item) => (
              <ItemCard key={item.label} {...item} />
            ))}
          </div>
        </div>

      </div>

      {/* MODAL DE CONSTRUÇÃO */}
      {showBuildModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-sm border border-[#1B2A44] bg-[#0B1220] shadow-2xl">

            <div className="flex items-center justify-between border-b border-[#1B2A44] p-3">
              <div className="flex items-center gap-1.5">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-white flex items-center gap-1.5">
                  <Hammer size={13} className="text-primary" /> Construir Edifício
                </h3>
              </div>
              <button onClick={() => setShowBuildModal(false)} className="rounded-sm bg-[#101A2E] border border-[#1B2A44] p-1.5 text-white/60 hover:text-white transition-colors" aria-label="Fechar">
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-3">
                  <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Região de Construção</label>
                  <select
                    className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-[11px] text-white focus:border-primary focus:outline-none transition-colors"
                    value={selectedRegionId}
                    onChange={e => {
                      setSelectedRegionId(e.target.value)
                      setSelectedBuildingType('')
                    }}
                  >
                    <option value="">Selecione a região...</option>
                    {regions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Edifício</label>
                  <select
                    disabled={!selectedRegionId}
                    className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-[11px] text-white focus:border-primary focus:outline-none transition-colors disabled:opacity-50"
                    value={selectedBuildingType}
                    onChange={e => setSelectedBuildingType(e.target.value)}
                  >
                    <option value="">Selecione o edifício...</option>
                    {catalog.map(b => (
                      <option key={b.type} value={b.type}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Qtd.</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="1"
                    value={buildingQuantity}
                    onChange={e => setBuildingQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-[11px] text-white focus:border-primary focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {loadingPreview ? (
                <div className="flex justify-center py-6"><Loader2 size={22} className="animate-spin text-primary" /></div>
              ) : buildingPreview && (() => {
                const prog = Number(buildingPreview.progressive_multiplier ?? 1)
                const infl = Number(buildingPreview.inflation_multiplier ?? 1)
                const existing = Number(buildingPreview.existing_qty ?? 0)
                return (
                  <div className="bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2.5 flex flex-col gap-3">

                    <div className="flex flex-col md:flex-row gap-2.5 relative">
                      {buildingPreview.image_url && (
                        <div className="w-full md:w-1/3 h-28 rounded-sm overflow-hidden shrink-0 bg-black/50 border border-[#1B2A44]">
                          <img src={buildingPreview.image_url} alt={buildingPreview.name} className="w-full h-full object-cover" />
                        </div>
                      )}

                      <div className="absolute top-1 right-1 bg-black/80 border border-[#1B2A44] rounded-sm px-1.5 py-0.5 text-[9px] font-mono font-bold text-white/80 backdrop-blur-sm">
                        QTD: <span className="text-primary">{existing}</span>
                      </div>

                      <div className="flex flex-col flex-1 min-w-0">
                        <h4 className="text-white font-bold text-[13px] mb-1">{buildingPreview.name}</h4>
                        <div className="text-[9px] text-primary/80 font-mono uppercase tracking-wider mb-2">
                          {buildingPreview.category}
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono mb-2.5">
                          <div className="bg-black/40 border border-[#1B2A44] rounded-sm px-2 py-1.5 flex flex-col">
                            <span className="text-white/40 text-[9px] uppercase tracking-widest">Inflação</span>
                            <span className="text-yellow-300 font-bold">{fmtPct(infl)} <span className="text-white/40 font-normal">({fmtMul(infl)})</span></span>
                          </div>
                          <div className="bg-black/40 border border-[#1B2A44] rounded-sm px-2 py-1.5 flex flex-col">
                            <span className="text-white/40 text-[9px] uppercase tracking-widest">Progressivo</span>
                            <span className="text-blue-300 font-bold">{fmtPct(prog)} <span className="text-white/40 font-normal">({fmtMul(prog)})</span></span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 text-[10px] font-mono">
                          {buildingPreview.cost_money > 0 && (
                            <CostRow label="Dinheiro" base={buildingPreview.cost_money} final={buildingPreview.final_money} isMoney />
                          )}
                          {buildingPreview.cost_gold > 0 && (
                            <CostRow label="Ouro" base={buildingPreview.cost_gold} final={buildingPreview.final_gold} />
                          )}
                          {buildingPreview.cost_food > 0 && (
                            <CostRow label="Comida" base={buildingPreview.cost_food} final={buildingPreview.final_food} />
                          )}
                          {buildingPreview.cost_water > 0 && (
                            <CostRow label="Água" base={buildingPreview.cost_water} final={buildingPreview.final_water} />
                          )}
                          {buildingPreview.cost_wood > 0 && (
                            <CostRow label="Madeira" base={buildingPreview.cost_wood} final={buildingPreview.final_wood} />
                          )}
                          {buildingPreview.cost_steel > 0 && (
                            <CostRow label="Aço" base={buildingPreview.cost_steel} final={buildingPreview.final_steel} />
                          )}
                          {buildingPreview.cost_iron > 0 && (
                            <CostRow label="Ferro" base={buildingPreview.cost_iron} final={buildingPreview.final_iron} />
                          )}
                          {buildingPreview.cost_coal > 0 && (
                            <CostRow label="Carvão" base={buildingPreview.cost_coal} final={buildingPreview.final_coal} />
                          )}
                          {buildingPreview.cost_oil > 0 && (
                            <CostRow label="Petróleo" base={buildingPreview.cost_oil} final={buildingPreview.final_oil} />
                          )}
                          {buildingPreview.cost_concrete > 0 && (
                            <CostRow label="Concreto" base={buildingPreview.cost_concrete} final={buildingPreview.final_concrete} />
                          )}
                          {buildingPreview.cost_uranium > 0 && (
                            <CostRow label="Urânio" base={buildingPreview.cost_uranium} final={buildingPreview.final_uranium} />
                          )}
                        </div>

                        <div className="mt-2.5 pt-2.5 border-t border-[#1B2A44] grid grid-cols-2 gap-1.5 text-[10px] font-mono text-white/50">
                          {buildingPreview.produces && buildingPreview.produces_qty > 0 && (
                            <div className="col-span-2 text-primary">
                              Produz: {buildingPreview.produces_qty}x {buildingPreview.produces}
                            </div>
                          )}
                          {buildingPreview.profit_money > 0 && (
                            <div className="text-green-400">
                              Lucro: {formatMoney(buildingPreview.profit_money)}/turno
                            </div>
                          )}
                          {buildingPreview.maint_money > 0 && (
                            <div className="text-red-400">
                              Manut.: {formatMoney(buildingPreview.maint_money)}/turno
                            </div>
                          )}
                          {buildingPreview.pollution_add > 0 && (
                            <div className="text-orange-400 col-span-2">
                              Poluição Adicionada: +{buildingPreview.pollution_add}
                            </div>
                          )}
                          {buildingPreview.pollution_reduce > 0 && (
                            <div className="text-green-400 col-span-2">
                              Poluição Reduzida: -{buildingPreview.pollution_reduce}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                  </div>
                )
              })()}

              <button
                onClick={handleBuild}
                disabled={!selectedRegionId || !selectedBuildingType || Number(buildingQuantity) < 1 || isBuilding}
                className="mt-1 w-full bg-primary hover:bg-primary-dark disabled:opacity-50 text-[#05202E] font-black py-2.5 rounded-sm transition-colors flex items-center justify-center gap-1.5 text-[11px] uppercase tracking-wider shadow-[0_0_10px_rgba(56,189,248,0.25)]"
              >
                {isBuilding ? <Loader2 size={15} className="animate-spin" /> : <Hammer size={15} />}
                {isBuilding ? 'Construindo...' : 'Confirmar Construção'}
              </button>

            </div>
          </div>
        </div>
      )}

      {/* MODAL DE DEMOLIÇÃO */}
      {showDemolishModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-sm border border-[#1B2A44] bg-[#0B1220] shadow-2xl">

            <div className="flex items-center justify-between border-b border-[#1B2A44] p-3">
              <div className="flex items-center gap-1.5">
                <div className="w-1 h-3.5 bg-red-500 rounded-sm shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-white flex items-center gap-1.5">
                  <Trash2 size={13} className="text-red-400" /> Demolir Edifício
                </h3>
              </div>
              <button onClick={() => setShowDemolishModal(false)} className="rounded-sm bg-[#101A2E] border border-[#1B2A44] p-1.5 text-white/60 hover:text-white transition-colors" aria-label="Fechar">
                <X size={15} />
              </button>
            </div>

            <div className="p-3 flex flex-col gap-3">
              <div>
                <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Região</label>
                <select
                  className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-[11px] text-white focus:border-primary focus:outline-none transition-colors"
                  value={demolishRegionId}
                  onChange={e => {
                    setDemolishRegionId(e.target.value)
                    setDemolishBuildingType('')
                  }}
                >
                  <option value="">Selecione a região...</option>
                  {regions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>

              <div>
                <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Edifício</label>
                <select
                  disabled={!demolishRegionId}
                  className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-[11px] text-white focus:border-primary focus:outline-none transition-colors disabled:opacity-50"
                  value={demolishBuildingType}
                  onChange={e => setDemolishBuildingType(e.target.value)}
                >
                  <option value="">Selecione o edifício...</option>
                  {groupedDemolishBuildings.map(b => (
                    <option key={b.building_type} value={b.building_type}>
                      {b.name} (Tem: {b.quantity})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Qtd. a Demolir</label>
                <input
                  type="number"
                  min={1}
                  placeholder="1"
                  value={demolishQuantity}
                  onChange={e => setDemolishQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-[11px] text-white focus:border-primary focus:outline-none transition-colors"
                />
              </div>

              <div className="bg-red-500/10 border border-red-500/20 rounded-sm p-2.5 text-[10px] text-red-400">
                <p className="font-bold mb-1 flex items-center gap-1 uppercase tracking-wider">
                  <Info size={12} /> Aviso
                </p>
                <p>Ao demolir, <strong>nenhum recurso será reembolsado</strong>. O edifício será destruído, reduzindo a poluição e encerrando seus benefícios.</p>
              </div>

              <button
                onClick={handleDemolish}
                disabled={!demolishRegionId || !demolishBuildingType || Number(demolishQuantity) < 1 || isDemolishing}
                className="w-full bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-black py-2.5 rounded-sm transition-colors flex items-center justify-center gap-1.5 text-[11px] uppercase tracking-wider"
              >
                {isDemolishing ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                {isDemolishing ? 'Demolindo...' : 'Confirmar Demolição'}
              </button>

            </div>
          </div>
        </div>
      )}

    </div>
  )
}

function ItemCard({ icon, label, value, isMoney = false }: { icon: React.ReactNode; label: string; value?: number; isMoney?: boolean }) {
  const displayValue = isMoney ? formatMoney(Number(value ?? 0)) : formatNumber(Number(value ?? 0))
  return (
    <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 flex flex-col gap-1 shadow-lg hover:border-primary/40 transition-colors group">
      <div className="flex items-center justify-between gap-1">
        <span className="text-primary/70 group-hover:text-primary transition-colors shrink-0">{icon}</span>
        <span className="text-[9px] font-bold font-mono uppercase text-white/50 tracking-widest truncate">{label}</span>
      </div>
      <div className="h-px bg-[#1B2A44] my-1 w-full" />
      <div className="flex justify-end pt-0.5">
        <span className={`text-[12px] font-bold font-mono tracking-wider truncate ${isMoney ? 'text-primary' : 'text-white'}`}>{displayValue}</span>
      </div>
    </div>
  )
}

function CostRow({ label, base, final, isMoney = false }: { label: string; base: number; final: number; isMoney?: boolean }) {
  const b = Number(base ?? 0)
  const f = Number(final ?? 0)
  const showStrike = different(b, f)
  return (
    <div className="flex justify-between items-center text-white/60">
      <span>{label}:</span>
      <span className="flex items-center gap-1.5">
        {showStrike && (
          <span className="line-through text-red-400/60">{isMoney ? formatMoney(b) : formatNumber(b)}</span>
        )}
        <span className="text-green-400 font-bold">{isMoney ? formatMoney(f) : formatNumber(f)}</span>
      </span>
    </div>
  )
}