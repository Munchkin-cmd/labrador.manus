'use client'

import { useEffect, useState } from 'react'
import { useAuthStore } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import { formatMoney, formatNumber } from '@/utils/format'
import { 
  Shield, Swords, Plane, Ship, Target, Bomb, Users, 
  Zap, CheckCircle2, XCircle, Minus, Plus, Loader2, Cpu
} from 'lucide-react'

interface Military {
  id: string
  country_id: number
  infantry: number
  tank: number
  artillery: number
  aircraft: number
  helicopter: number
  drone: number
  missile: number
  destroyer: number
  submarine: number
  nuclear_warhead: number
  tech_levels: Record<string, number> | null
}

interface Building {
  building_type: string
}

interface EquipmentCatalog {
  id: string
  type: string
  cost_money: number
  maint_money: number
  damage: number
  image_url: string | null
}

interface RpcResult {
  success: boolean
  error?: string
  message?: string
}

const MILITARY_UNITS = [
  { key: 'infantry', label: 'Soldados', icon: Users, requires: ['barracks'], description: 'Infantaria básica para ocupação e combate.' },
  { key: 'tank', label: 'Tanques', icon: Shield, requires: ['arms_factory'], description: 'Blindados pesados para quebrar linhas inimigas.' },
  { key: 'artillery', label: 'Artilharia', icon: Bomb, requires: ['arms_factory'], description: 'Fogo de longo alcance.' },
  { key: 'aircraft', label: 'Aeronaves', icon: Plane, requires: ['hangar'], description: 'Superioridade aérea e bombardeios.' },
  { key: 'helicopter', label: 'Helicópteros', icon: Plane, requires: ['hangar'], description: 'Apoio aéreo e transporte rápido.' },
  { key: 'drone', label: 'Drones', icon: Target, requires: ['hangar'], description: 'Vigilância e ataques precisos.' },
  { key: 'missile', label: 'Mísseis', icon: Swords, requires: ['silo'], description: 'Ataques de longa distância devastadores.' },
  { key: 'destroyer', label: 'Navios', icon: Ship, requires: ['dry_dock'], description: 'Poder naval para controle costeiro.' },
  { key: 'submarine', label: 'Submarinos', icon: Ship, requires: ['dry_dock'], description: 'Guerra naval furtiva.' },
  { key: 'nuclear_warhead', label: 'Ogivas', icon: Zap, requires: ['silo', 'nuclear_plant'], description: 'Arma de destruição em massa.' },
]

const DEFAULT_BANNER = 'https://images.unsplash.com/photo-1579912422987-aa812e1e1984?q=80&w=2000&auto=format&fit=crop'

export default function ArmyPage() {
  const { country } = useAuthStore()
  
  const [military, setMilitary] = useState<Military | null>(null)
  const [buildings, setBuildings] = useState<Building[]>([])
  const [catalog, setCatalog] = useState<EquipmentCatalog[]>([])
  const [bannerUrl, setBannerUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  
  const [isProcessing, setIsProcessing] = useState<string | null>(null)
  const [upgradingTech, setUpgradingTech] = useState<string | null>(null)
  const [quantities, setQuantities] = useState<Record<string, string | number>>({})
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error', msg: string } | null>(null)

  async function fetchData() {
    if (!country?.id) return
    
    const [milRes, bldRes, catRes, countryRes] = await Promise.all([
      supabase.from('military').select('*').eq('country_id', country.id).maybeSingle(),
      supabase.from('buildings').select('building_type').eq('country_id', country.id).eq('is_built', true),
      supabase.from('equipment_catalog').select('*'),
      supabase.from('countries').select('military_banner_url').eq('id', country.id).single()
    ])

    setMilitary(milRes.data as Military || null)
    setBuildings(bldRes.data as Building[] || [])
    setCatalog(catRes.data as EquipmentCatalog[] || [])
    
    if (countryRes.data?.military_banner_url) {
      setBannerUrl(countryRes.data.military_banner_url)
    }

    setLoading(false)
  }

  useEffect(() => {
    fetchData()
  }, [country?.id])

  const hasRequirements = (requires: string[]) => {
    const builtTypes = new Set(buildings.map(b => b.building_type))
    return requires.every(req => builtTypes.has(req))
  }

  const handleUpgradeTech = async (unitKey: string) => {
    if (!country?.id) return
    setUpgradingTech(unitKey)
    setFeedback(null)

    const { data, error } = await supabase.rpc('upgrade_tech_level', {
      p_country_id: country.id,
      p_unit_type: unitKey 
    })

    const result = data as unknown as RpcResult

    if (error || !result?.success) {
      setFeedback({ type: 'error', msg: error?.message || result?.error || 'Erro ao pesquisar tecnologia.' })
    } else {
      setFeedback({ type: 'success', msg: result.message || 'Tecnologia atualizada!' })
      await fetchData()
    }
    setUpgradingTech(null)
  }

  async function handleHire(unitKey: string) {
    const qty = Number(quantities[unitKey]) || 1
    setIsProcessing(unitKey)
    setFeedback(null)

    const { data, error } = await supabase.rpc('produce_equipment', {
      p_country_id: country!.id,
      p_unit_type: unitKey, 
      p_quantity: qty
    })

    const result = data as unknown as RpcResult

    if (error || !result?.success) {
      setFeedback({ type: 'error', msg: error?.message || result?.error || 'Erro ao produzir.' })
    } else {
      setFeedback({ type: 'success', msg: result.message || 'Tropas contratadas com sucesso!' })
      await fetchData()
      setQuantities({ ...quantities, [unitKey]: '' })
    }
    setIsProcessing(null)
  }

  async function handleFire(unitKey: string) {
    const qty = Number(quantities[unitKey]) || 1
    if (!confirm(`Tem certeza que deseja demitir ${qty} unidades? Você receberá 50% do valor de volta.`)) return
    
    setIsProcessing(unitKey)
    setFeedback(null)

    const { data, error } = await supabase.rpc('disband_equipment', {
      p_country_id: country!.id,
      p_unit_type: unitKey,
      p_quantity: qty
    })

    const result = data as unknown as RpcResult

    if (error || !result?.success) {
      setFeedback({ type: 'error', msg: error?.message || result?.error || 'Erro ao demitir.' })
    } else {
      setFeedback({ type: 'success', msg: result.message || 'Tropas demitidas com sucesso!' })
      await fetchData()
      setQuantities({ ...quantities, [unitKey]: '' })
    }
    setIsProcessing(null)
  }

  if (loading) {
    return <div className="flex h-screen items-center justify-center"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
  }

  const techLevels = military?.tech_levels || {}

  return (
    <div className="flex flex-col pb-10 max-w-7xl mx-auto w-full pt-68">
      
      <div className="relative w-full h-48 md:h-64 shadow-2xl">
        <div 
          className="absolute inset-0 bg-cover bg-center" 
          style={{ backgroundImage: `url(${bannerUrl || DEFAULT_BANNER})` }} 
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-black/50 to-transparent" />
        <div className="absolute bottom-0 w-full p-6 flex items-center gap-4">
          <div className="w-16 h-16 bg-black/60 rounded-xl border border-white/20 flex items-center justify-center backdrop-blur-md">
            <Swords className="text-primary" size={32} />
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-black text-white drop-shadow-lg uppercase tracking-wider">Comando Militar</h1>
            <p className="text-white/60 font-mono text-sm mt-1">Recrute e gerencie as forças armadas da sua nação.</p>
          </div>
        </div>
      </div>

      <div className="px-4 mt-8">
        
        {feedback && (
          <div className={`mb-6 p-4 rounded-xl border flex items-center gap-3 font-mono text-sm ${
            feedback.type === 'success' ? 'bg-green-500/10 border-green-500/30 text-green-400' : 'bg-red-500/10 border-red-500/30 text-red-400'
          }`}>
            {feedback.type === 'success' ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
            {feedback.msg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {MILITARY_UNITS.map(unit => {
            // ✅ CORREÇÃO: Ignora maiúsculas/minúsculas e espaços em branco no banco
            const eqCatalog = catalog.find(c => c.type.trim().toLowerCase() === unit.key.trim().toLowerCase())
            const isUnlocked = hasRequirements(unit.requires)
            
            const owned = military?.[unit.key as keyof Military] as number || 0
            
            const processing = isProcessing === unit.key
            const isUpgrading = upgradingTech === unit.key
            
            const unitTechLevel = Number(techLevels[unit.key] || 0)
            const techBonus = unitTechLevel * 10
            const nextTechCost = 5000000 * Math.pow(unitTechLevel + 1, 2)

            const cost = eqCatalog?.cost_money || 0
            const upkeep = eqCatalog?.maint_money || 0
            const imgSrc = eqCatalog?.image_url

            return (
              <div 
                key={unit.key} 
                className={`bg-surface-card border rounded-xl overflow-hidden flex flex-col transition-all ${
                  isUnlocked ? 'border-surface-border shadow-lg' : 'border-red-500/20 opacity-70 grayscale-[50%]'
                }`}
              >
                <div className="w-full h-32 relative bg-black/50 flex items-center justify-center">
                  {/* ✅ FALLBACK DE IMAGEM: Se o link estiver quebrado, não renderiza a imagem */}
                  {imgSrc ? (
                    <img 
                      src={imgSrc} 
                      alt={unit.label} 
                      className="w-full h-full object-cover" 
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <unit.icon size={48} className="text-white/10" />
                  )}
                  
                  <div className="absolute top-2 right-2 bg-black/80 px-2.5 py-1 rounded-md border border-white/20 backdrop-blur-md">
                    <span className="text-xs font-bold text-white uppercase tracking-wider">Qtd: <strong className="text-primary text-sm">{formatNumber(owned)}</strong></span>
                  </div>
                </div>

                <div className="p-4 flex flex-col flex-1">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                      <unit.icon size={18} className="text-primary" /> {unit.label}
                    </h3>
                    {isUnlocked ? (
                      <span title="Requisitos Atendidos"><CheckCircle2 size={18} className="text-green-400" /></span>
                    ) : (
                      <span title="Requisitos Não Atendidos"><XCircle size={18} className="text-red-400" /></span>
                    )}
                  </div>
                  
                  <p className="text-xs text-white/50 mb-4 h-8">{unit.description}</p>

                  <div className="bg-black/30 rounded-lg p-3 text-xs font-mono mb-4 flex-1">
                    <div className="flex justify-between mb-1">
                      <span className="text-white/50">Custo unitário:</span>
                      <span className="text-green-400 font-bold">{formatMoney(cost)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/50">Manutenção:</span>
                      <span className="text-red-400 font-bold">{formatMoney(upkeep)} / turno</span>
                    </div>
                  </div>

                  {!isUnlocked && (
                    <div className="mb-4 text-[10px] text-red-400 font-mono bg-red-500/10 p-2 rounded border border-red-500/20">
                      Requer: {unit.requires.join(', ')}
                    </div>
                  )}

                  {isUnlocked && (
                    <div className="mt-auto flex flex-col gap-3">
                      
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={() => handleFire(unit.key)}
                          disabled={processing || owned < (Number(quantities[unit.key]) || 1)}
                          className="w-10 h-10 shrink-0 bg-red-600 hover:bg-red-500 disabled:opacity-30 text-white rounded-lg flex items-center justify-center transition-colors shadow-md"
                          title="Demitir tropas"
                        >
                          <Minus size={18} strokeWidth={3} />
                        </button>

                        <input 
                          type="number" 
                          min={1}
                          value={quantities[unit.key] === undefined ? '' : quantities[unit.key]}
                          onChange={(e) => {
                            const val = e.target.value
                            setQuantities({ ...quantities, [unit.key]: val === '' ? '' : Number(val) })
                          }}
                          placeholder="Qtd"
                          className="w-full bg-black/40 border border-white/10 rounded-lg text-center text-white font-mono font-bold py-2 focus:outline-none focus:border-primary placeholder:text-white/20"
                        />

                        <button 
                          onClick={() => handleHire(unit.key)}
                          disabled={processing}
                          className="w-10 h-10 shrink-0 bg-green-600 hover:bg-green-500 disabled:opacity-30 text-white rounded-lg flex items-center justify-center transition-colors shadow-md"
                          title="Contratar tropas"
                        >
                          {processing ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} strokeWidth={3} />}
                        </button>
                      </div>

                      <div className="flex flex-col items-end border-t border-white/5 pt-3 mt-1">
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <span className="text-[9px] font-bold text-purple-400 uppercase tracking-widest mr-1">
                            Sup. Tecnológica
                          </span>
                          {[1, 2, 3, 4, 5].map(lvl => (
                            <div 
                              key={lvl} 
                              className={`h-2.5 w-5 [clip-path:polygon(0_0,100%_0,100%_calc(100%-6px),calc(100%-6px)_100%,0_100%)] transition-all duration-300 ${
                                unitTechLevel >= lvl 
                                  ? 'bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.8)]' 
                                  : 'bg-purple-900/30 border border-purple-500/20'
                              }`} 
                            />
                          ))}
                        </div>

                        {unitTechLevel < 5 ? (
                          <button
                            onClick={() => handleUpgradeTech(unit.key)}
                            disabled={isUpgrading}
                            className="text-[9px] font-bold text-purple-400 hover:text-purple-300 transition-colors flex items-center gap-1 uppercase tracking-wider bg-purple-500/10 px-2 py-1 rounded"
                          >
                            {isUpgrading ? <Loader2 size={10} className="animate-spin" /> : <Cpu size={10} />}
                            {isUpgrading ? 'Pesquisando...' : `Upgrade: ${formatMoney(nextTechCost)}`}
                          </button>
                        ) : (
                          <span className="text-[9px] font-bold text-yellow-400 uppercase tracking-wider bg-yellow-500/10 px-2 py-1 rounded">
                            Nível Máximo (+{techBonus}%)
                          </span>
                        )}
                      </div>

                    </div>
                  )}

                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}