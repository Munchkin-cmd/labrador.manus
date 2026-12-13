'use client'

import { useState, useEffect } from 'react'
import { useEco } from '@/hooks/useEco'
import { supabase } from '@/lib/supabase/client'
import { formatNumber, formatMoney } from '@/utils/format'
import { 
  Banknote, Coins, Pickaxe, Factory, Droplet, Flame, Trees, Atom, 
  Wheat, Zap, Droplets, Box, Shield, Plane, Bot, Rocket, Radiation, 
  Anchor, Ship, User, Clock, AlertTriangle, BarChart3, Mountain, TreePine,
  Plus, X, Loader2, Info, Hammer, Trash2
} from 'lucide-react'

// ✅ CORES DINÂMICAS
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

export default function ControlePage() {
  const { economy, buildings, countryData, economyRpc, regions, catalog, loading, error, getBuildingPreview, buildBuilding, demolishBuilding } = useEco()
  const [military, setMilitary] = useState<any>(null)
  const [timeLeft, setTimeLeft] = useState('05:00')

  // ✅ ESTADOS DO MODAL DE CONSTRUÇÃO
  const [showBuildModal, setShowBuildModal] = useState(false)
  const [selectedRegionId, setSelectedRegionId] = useState('')
  const [selectedBuildingType, setSelectedBuildingType] = useState('')
  const [buildingQuantity, setBuildingQuantity] = useState<string | number>(1)
  const [buildingPreview, setBuildingPreview] = useState<any>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [isBuilding, setIsBuilding] = useState(false)

  // ✅ ESTADOS DO MODAL DE DEMOLIÇÃO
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

  // ⏱️ Timer do Ciclo
  useEffect(() => {
    const updateTimer = () => {
      const now = new Date()
      const secondsIntoHour = now.getMinutes() * 60 + now.getSeconds()
      const cycleDuration = 5 * 60 
      const secondsLeft = cycleDuration - (secondsIntoHour % cycleDuration)
      
      const mins = Math.floor(secondsLeft / 60)
      const secs = secondsLeft % 60
      
      setTimeLeft(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`)
    }

    updateTimer()
    const interval = setInterval(updateTimer, 1000)
    return () => clearInterval(interval)
  }, [])

  // ✅ BUSCA O PREVIEW QUANDO MUDA REGIÃO/PRÉDIO/QTD
  useEffect(() => {
    async function fetchPreview() {
      if (!showBuildModal || !selectedRegionId || !selectedBuildingType) {
        setBuildingPreview(null)
        return
      }
      
      setLoadingPreview(true)
      const qty = Number(buildingQuantity) || 1
      const result = await getBuildingPreview(selectedRegionId, selectedBuildingType, qty)
      
      if (result && result.success) {
        setBuildingPreview(result)
      } else {
        setBuildingPreview(null)
      }
      setLoadingPreview(false)
    }
    
    // Timer para não fazer requests a cada tecla
    const timeoutId = setTimeout(() => {
      fetchPreview()
    }, 300)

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
      alert('✅ Edifício demolidor com sucesso!')
    } else {
      alert(`❌ ${res.error}`)
    }
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <AlertTriangle size={48} className="text-red-400 mb-4" />
        <p className="text-white/80 font-bold mb-2 uppercase tracking-widest">Erro no Banco de Dados</p>
        <p className="text-red-400 font-mono text-sm max-w-lg mb-4">{error}</p>
        <button onClick={() => window.location.reload()} className="px-6 py-2 bg-primary hover:bg-primary-light rounded-lg text-white font-bold transition">
          Recarregar Página
        </button>
      </div>
    )
  }

  if (loading || !economyRpc || !economy || !countryData) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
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
    { icon: <Wheat size={20} />, label: 'Comida', value: (economy as any).food },
    { icon: <Banknote size={20} />, label: 'Dinheiro', value: economy.money, isMoney: true },
    { icon: <Coins size={20} />, label: 'Ouro', value: economy.gold },
    { icon: <Pickaxe size={20} />, label: 'Ferro', value: economy.iron },
    { icon: <Factory size={20} />, label: 'Aço', value: economy.steel },
    { icon: <Droplet size={20} />, label: 'Petróleo', value: economy.oil },
    { icon: <Flame size={20} />, label: 'Carvão', value: economy.coal },
    { icon: <Trees size={20} />, label: 'Madeira', value: economy.wood },
    { icon: <Atom size={20} />, label: 'Urânio', value: economy.uranium },
    { icon: <Zap size={20} />, label: 'Energia', value: economy.energy },
    { icon: <Droplets size={20} />, label: 'Água', value: (economy as any).water },
    { icon: <Box size={20} />, label: 'Concreto', value: (economy as any).concrete },
  ]

  const militaryItems = [
    { icon: <User size={20} />, label: 'Soldados', value: military?.infantry },
    { icon: <Shield size={20} />, label: 'Tanques', value: military?.tank },
    { icon: <Plane size={20} />, label: 'Aeronaves', value: military?.aircraft },
    { icon: <Flame size={20} />, label: 'Artilharia', value: military?.artillery },
    { icon: <Plane size={20} />, label: 'Helicópteros', value: military?.helicopter },
    { icon: <Bot size={20} />, label: 'Drones', value: military?.drone },
    { icon: <Rocket size={20} />, label: 'Mísseis', value: military?.missile },
    { icon: <Radiation size={20} />, label: 'Ogivas', value: military?.nuclear_warhead },
    { icon: <Ship size={20} />, label: 'Navios', value: military?.destroyer },
    { icon: <Anchor size={20} />, label: 'Submarinos', value: military?.submarine },
  ]

  return (
    <div className="flex flex-col gap-6 pb-10 px-4 sm:px-6 pt-68 max-w-5xl mx-auto w-full relative">
      
      {/* TÍTULO */}
      <div className="flex items-center gap-2 mb-2 pl-1 w-full mt-2">
        <div className="w-1 h-4 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)] shrink-0" />
        <div className="text-xs font-bold text-white uppercase tracking-widest flex items-center gap-2">
          <BarChart3 size={16} /> CONTROLE DE RECURSOS
        </div>
      </div>

      {/* BOTÕES CONSTRUIR E DEMOLIR */}
      <div className="flex flex-col gap-2">
        <button 
          onClick={() => setShowBuildModal(true)}
          className="w-full bg-primary hover:bg-primary-light text-white font-bold py-3 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg text-sm"
        >
          <Hammer size={18} /> CONSTRUIR EDIFÍCIO
        </button>
        <button 
          onClick={() => setShowDemolishModal(true)}
          className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-3 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg text-sm"
        >
          <Trash2 size={18} /> DEMOLIR EDIFÍCIOS
        </button>
      </div>

      {/* TERRENOS (CORES E SEM LABELS) */}
      <div className="flex justify-center gap-2 flex-wrap mt-2">
        {uniqueBiomes.length > 0 && (
          <div className="flex gap-2 flex-wrap justify-center">
            {uniqueBiomes.map((b, i) => (
              <div key={`b-${i}`} className={`border rounded-md px-4 py-2 flex flex-col items-center justify-center shadow-sm ${getBiomeColor(b as string)}`}>
                <TreePine size={16} className="mb-1" />
                <span className="text-[11px] font-black uppercase">{b}</span>
              </div>
            ))}
          </div>
        )}
        {uniqueReliefs.length > 0 && (
          <div className="flex gap-2 flex-wrap justify-center">
            {uniqueReliefs.map((r, i) => (
              <div key={`r-${i}`} className={`border rounded-md px-4 py-2 flex flex-col items-center justify-center shadow-sm ${getReliefColor(r as string)}`}>
                <Mountain size={16} className="mb-1" />
                <span className="text-[11px] font-black uppercase">{r}</span>
              </div>
            ))}
          </div>
        )}
        {hasCoast && (
          <div className="flex gap-2">
            <div className="border rounded-md px-4 py-2 flex flex-col items-center justify-center shadow-sm text-cyan-400 bg-cyan-500/10 border-cyan-500/30">
              <Droplets size={16} className="mb-1" />
              <span className="text-[11px] font-black uppercase">Anfíbio</span>
            </div>
          </div>
        )}
      </div>

      {/* ALERTAS GLOBAIS */}
      {hasParalyzedBuildings && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-3 rounded-lg text-[11px] font-mono font-bold uppercase tracking-widest text-center flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(239,68,68,0.2)] animate-pulse mt-2">
          <AlertTriangle size={18} /> ALERTA: VOCÊ TEM {paralyzedBuildings.length} EDIFÍCIOS PARALISADOS!
        </div>
      )}
      {hasParalyzedPowerPlants && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 p-3 rounded-lg text-[11px] font-mono font-bold uppercase tracking-widest text-center flex items-center justify-center gap-2">
          <Zap size={18} /> AVISO: USINAS PARALISADAS NÃO ESTÃO GERANDO ENERGIA!
        </div>
      )}
      
      {globalPollution > 0 && (
        <div className={`p-3 rounded-lg text-[11px] font-mono font-bold uppercase tracking-widest text-center flex items-center justify-center gap-2 border ${globalPollution > 50 ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-orange-500/10 border-orange-500/30 text-orange-400'}`}>
          <AlertTriangle size={18} /> A poluição está reduzindo sua produção e lucro em {(100 - (pollutionPenalty * 100)).toFixed(1)}%.
        </div>
      )}

      {/* TIMER E ARMAZÉM */}
      <div>
        <div className="flex items-center justify-between mb-3 pl-1">
          <div className="flex items-center gap-2">
            <div className="w-1 h-3 bg-primary/60 rounded-full" />
            <p className="text-[10px] font-bold text-white/50 uppercase tracking-widest font-mono">Armazém de Recursos</p>
          </div>
          
          <div className="flex items-center gap-1.5 bg-surface-input border border-surface-border px-2.5 py-1 rounded-md text-primary font-mono text-xs font-bold shadow-inner">
            <Clock size={14} /> <span>{timeLeft}</span>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {warehouseResources.map((item) => (
            <ItemCard key={item.label} icon={item.icon} label={item.label} value={Number(item.value ?? 0)} isMoney={item.isMoney} />
          ))}
        </div>
      </div>

      {/* EQUIPAMENTOS MILITARES */}
      <div>
        <div className="flex items-center gap-2 mb-3 pl-1">
          <div className="w-1 h-3 bg-primary/60 rounded-full" />
          <p className="text-[10px] font-bold text-white/50 uppercase tracking-widest font-mono">Equipamentos Militares</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {militaryItems.map((item) => (
            <ItemCard key={item.label} {...item} />
          ))}
        </div>
      </div>

      {/* MODAL DE CONSTRUÇÃO */}
      {showBuildModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1a2e] border border-surface-border rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl">
            
            <div className="flex justify-between items-center p-4 border-b border-surface-border">
              <h3 className="text-white font-bold text-lg flex items-center gap-2">
                <Hammer size={20} className="text-primary" /> Construir Edifício
              </h3>
              <button onClick={() => setShowBuildModal(false)} className="text-white/40 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-4 overflow-y-auto flex flex-col gap-4 custom-scrollbar">
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-3">
                  <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Região de Construção</label>
                  <select 
                    className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" 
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
                  <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Edifício</label>
                  <select 
                    disabled={!selectedRegionId} 
                    className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none disabled:opacity-50" 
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
                  <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Qtd.</label>
                  <input 
                    type="number" 
                    min={1} 
                    placeholder="1" 
                    value={buildingQuantity}
                    onChange={e => setBuildingQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" 
                  />
                </div>
              </div>

              {loadingPreview ? (
                <div className="flex justify-center py-6"><Loader2 size={24} className="animate-spin text-primary" /></div>
              ) : buildingPreview && (
                <div className="bg-black/40 border border-white/10 rounded-xl p-4 flex flex-col md:flex-row gap-4 mt-2">
                  {buildingPreview.image_url && (
                    <div className="w-full md:w-1/3 h-32 rounded-lg overflow-hidden shrink-0 bg-black/50 border border-white/5">
                      <img src={buildingPreview.image_url} alt={buildingPreview.name} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="flex flex-col flex-1">
                    <h4 className="text-white font-bold text-lg mb-1">{buildingPreview.name}</h4>
                    <div className="text-[10px] text-primary/80 font-mono uppercase tracking-wider mb-3">
                      {buildingPreview.category} • Já construídos: {buildingPreview.existing_qty}
                    </div>
                    
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono">
                      {buildingPreview.cost_money > 0 && (
                        <div className="flex justify-between text-white/60 col-span-2 sm:col-span-1">
                          <span>Dinheiro:</span>
                          <span className="flex items-center gap-1">
                            {buildingPreview.multiplier > 1 ? (
                              <>
                                <span className="line-through text-red-400/50">{formatMoney(buildingPreview.cost_money)}</span>
                                <span className="text-green-400 font-bold">{formatMoney(buildingPreview.final_money)}</span>
                              </>
                            ) : (
                              <span className="text-green-400 font-bold">{formatMoney(buildingPreview.cost_money)}</span>
                            )}
                          </span>
                        </div>
                      )}
                      {buildingPreview.cost_gold > 0 && (
                        <div className="flex justify-between text-white/60">
                          <span>Ouro:</span>
                          <span className="flex items-center gap-1">
                            {buildingPreview.multiplier > 1 ? (
                              <>
                                <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_gold)}</span>
                                <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_gold)}</span>
                              </>
                            ) : (
                              <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_gold)}</span>
                            )}
                          </span>
                        </div>
                      )}
                      {buildingPreview.cost_food > 0 && (
                        <div className="flex justify-between text-white/60">
                          <span>Comida:</span>
                          <span className="flex items-center gap-1">
                            {buildingPreview.multiplier > 1 ? (
                              <>
                                <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_food)}</span>
                                <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_food)}</span>
                              </>
                            ) : (
                              <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_food)}</span>
                            )}
                          </span>
                        </div>
                      )}
                      {buildingPreview.cost_water > 0 && (
                        <div className="flex justify-between text-white/60">
                          <span>Água:</span>
                          <span className="flex items-center gap-1">
                            {buildingPreview.multiplier > 1 ? (
                              <>
                                <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_water)}</span>
                                <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_water)}</span>
                              </>
                            ) : (
                              <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_water)}</span>
                            )}
                          </span>
                        </div>
                      )}
                      {buildingPreview.cost_wood > 0 && (
                        <div className="flex justify-between text-white/60">
                          <span>Madeira:</span>
                          <span className="flex items-center gap-1">
                            {buildingPreview.multiplier > 1 ? (
                              <>
                                <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_wood)}</span>
                                <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_wood)}</span>
                              </>
                            ) : (
                              <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_wood)}</span>
                            )}
                          </span>
                        </div>
                      )}
                      {buildingPreview.cost_steel > 0 && (
                        <div className="flex justify-between text-white/60">
                          <span>Aço:</span>
                          <span className="flex items-center gap-1">
                            {buildingPreview.multiplier > 1 ? (
                              <>
                                <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_steel)}</span>
                                <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_steel)}</span>
                              </>
                            ) : (
                              <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_steel)}</span>
                            )}
                          </span>
                        </div>
                      )}
                      {buildingPreview.cost_iron > 0 && (
                        <div className="flex justify-between text-white/60">
                          <span>Ferro:</span>
                          <span className="flex items-center gap-1">
                            {buildingPreview.multiplier > 1 ? (
                              <>
                                <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_iron)}</span>
                                <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_iron)}</span>
                              </>
                            ) : (
                              <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_iron)}</span>
                            )}
                          </span>
                        </div>
                      )}
                      {buildingPreview.cost_coal > 0 && (
                        <div className="flex justify-between text-white/60">
                          <span>Carvão:</span>
                          <span className="flex items-center gap-1">
                            {buildingPreview.multiplier > 1 ? (
                              <>
                                <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_coal)}</span>
                                <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_coal)}</span>
                              </>
                            ) : (
                              <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_coal)}</span>
                            )}
                          </span>
                        </div>
                      )}
                      {buildingPreview.cost_oil > 0 && (
                        <div className="flex justify-between text-white/60">
                          <span>Petróleo:</span>
                          <span className="flex items-center gap-1">
                            {buildingPreview.multiplier > 1 ? (
                              <>
                                <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_oil)}</span>
                                <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_oil)}</span>
                              </>
                            ) : (
                              <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_oil)}</span>
                            )}
                          </span>
                        </div>
                      )}
                      {buildingPreview.cost_concrete > 0 && (
                        <div className="flex justify-between text-white/60">
                          <span>Concreto:</span>
                          <span className="flex items-center gap-1">
                            {buildingPreview.multiplier > 1 ? (
                              <>
                                <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_concrete)}</span>
                                <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_concrete)}</span>
                              </>
                            ) : (
                              <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_concrete)}</span>
                            )}
                          </span>
                        </div>
                      )}
                      {buildingPreview.cost_uranium > 0 && (
                        <div className="flex justify-between text-white/60">
                          <span>Urânio:</span>
                          <span className="flex items-center gap-1">
                            {buildingPreview.multiplier > 1 ? (
                              <>
                                <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_uranium)}</span>
                                <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_uranium)}</span>
                              </>
                            ) : (
                              <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_uranium)}</span>
                            )}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 pt-3 border-t border-white/10 grid grid-cols-2 gap-2 text-[10px] font-mono text-white/50">
                      {buildingPreview.produces && buildingPreview.produces_qty > 0 && (
                        <div className="col-span-2 text-blue-400">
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
                        <div className="text-emerald-400 col-span-2">
                          Poluição Reduzida: -{buildingPreview.pollution_reduce}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <button 
                onClick={handleBuild}
                disabled={!selectedRegionId || !selectedBuildingType || Number(buildingQuantity) < 1 || isBuilding}
                className="mt-2 w-full bg-primary hover:bg-primary-light disabled:opacity-50 text-white font-bold py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {isBuilding ? <Loader2 size={18} className="animate-spin" /> : <Hammer size={18} />}
                {isBuilding ? 'Construindo...' : 'Confirmar Construção'}
              </button>

            </div>
          </div>
        </div>
      )}

      {/* MODAL DE DEMOLIÇÃO */}
      {showDemolishModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1a2e] border border-surface-border rounded-xl w-full max-w-md flex flex-col shadow-2xl">
            
            <div className="flex justify-between items-center p-4 border-b border-surface-border">
              <h3 className="text-white font-bold text-lg flex items-center gap-2">
                <Trash2 size={20} className="text-red-500" /> Demolir Edifício
              </h3>
              <button onClick={() => setShowDemolishModal(false)} className="text-white/40 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-4 flex flex-col gap-4">
              <div>
                <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Região</label>
                <select 
                  className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" 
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
                <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Edifício</label>
                <select 
                  disabled={!demolishRegionId} 
                  className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none disabled:opacity-50" 
                  value={demolishBuildingType}
                  onChange={e => setDemolishBuildingType(e.target.value)}
                >
                  <option value="">Selecione o edifício...</option>
                  {/* Lista apenas os prédios que o jogador JÁ TEM naquela região */}
                  {buildings.filter(b => b.region_id === demolishRegionId).map(b => (
                    <option key={b.id} value={b.building_type}>
                      {b.building_catalog?.name || b.building_type} (Tem: {b.quantity})
                    </option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Qtd. a Demolir</label>
                <input 
                  type="number" 
                  min={1} 
                  placeholder="1" 
                  value={demolishQuantity}
                  onChange={e => setDemolishQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" 
                />
              </div>

              <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 text-xs text-red-400 mt-2">
                <p className="font-bold mb-1 flex items-center gap-1"><Info size={14}/> Aviso</p>
                <p>Ao demolir, <strong>nenhum recurso será reembolsado</strong>. O edifício será destruído, reduzindo a poluição e encerrando seus benefícios.</p>
              </div>

              <button 
                onClick={handleDemolish}
                disabled={!demolishRegionId || !demolishBuildingType || Number(demolishQuantity) < 1 || isDemolishing}
                className="w-full bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {isDemolishing ? <Loader2 size={18} className="animate-spin" /> : <Trash2 size={18} />}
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
    <div className="bg-surface-card border border-surface-border rounded-lg p-3.5 flex flex-col gap-1 shadow-lg hover:border-primary/40 transition-colors group">
      <div className="flex items-center justify-between">
        <span className="text-primary/70 group-hover:text-primary transition-colors">{icon}</span>
        <span className="text-[9px] font-bold font-mono uppercase text-white/50 tracking-widest">{label}</span>
      </div>
      <div className="h-px bg-surface-border my-1.5 w-full" />
      <div className="flex justify-end pt-0.5">
        <span className={`text-sm font-bold font-mono tracking-wider ${isMoney ? 'text-primary' : 'text-white'}`}>{displayValue}</span>
      </div>
    </div>
  )
}