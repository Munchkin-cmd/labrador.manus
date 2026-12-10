'use client'

import { useState, useEffect } from 'react'
import { useEco } from '@/hooks/useEco'
import { supabase } from '@/lib/supabase/client'
import { formatNumber, formatMoney } from '@/utils/format'
import { 
  Banknote, Coins, Pickaxe, Factory, Droplet, Flame, Trees, Atom, 
  Wheat, Zap, Droplets, Box, Shield, Plane, Bot, Rocket, Radiation, 
  Anchor, Ship, User, Clock, AlertTriangle, BarChart3
} from 'lucide-react'

const TERRAIN_RESOURCES: Record<string, string[]> = {
  planicie: ['Madeira', 'Petróleo', 'Carvão'],
  orogenico: ['Ouro', 'Ferro', 'Urânio'],
  extremista: ['Petróleo', 'Urânio'],
  anfibio: ['Madeira', 'Ouro', 'Petróleo'],
}

export default function ControlePage() {
  const { economy, buildings, countryData, economyRpc, loading, error } = useEco()
  const [military, setMilitary] = useState<any>(null)
  const [timeLeft, setTimeLeft] = useState('05:00')

  useEffect(() => {
    async function fetchMilitary() {
      if (!countryData?.id) return
      const { data } = await supabase.from('military').select('*').eq('country_id', countryData.id).maybeSingle()
      setMilitary(data)
    }
    fetchMilitary()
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

  const terrainResources = TERRAIN_RESOURCES[countryData.terrain?.toLowerCase() || 'planicie'] || []

  const globalPollution = Number((economy as any).pollution || 0)
  const pollutionPenalty = Math.max(0.1, 1 - (globalPollution * 0.001))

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
    { icon: <User size={20} />, label: 'Soldados', value: military?.soldiers },
    { icon: <Shield size={20} />, label: 'Tanques', value: military?.tanks },
    { icon: <Plane size={20} />, label: 'Aeronaves', value: military?.aircraft },
    { icon: <Flame size={20} />, label: 'Artilharia', value: military?.artillery },
    { icon: <Plane size={20} />, label: 'Helicópteros', value: military?.helicopters },
    { icon: <Bot size={20} />, label: 'Drones', value: military?.drones },
    { icon: <Rocket size={20} />, label: 'Mísseis', value: military?.missiles },
    { icon: <Radiation size={20} />, label: 'Ogivas', value: military?.warheads },
    { icon: <Ship size={20} />, label: 'Navios', value: military?.ships },
    { icon: <Anchor size={20} />, label: 'Submarinos', value: military?.submarines },
  ]

  return (
    <div className="flex flex-col gap-6 pb-10 px-4 sm:px-6 pt-68 max-w-5xl mx-auto w-full relative">
      
      {/* ✅ TÍTULO PADRONIZADO (Estilo Doméstico) */}
      <div className="flex items-center gap-2 mb-2 pl-1 w-full mt-2">
        <div className="w-1 h-4 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)] shrink-0" />
        <div className="text-xs font-bold text-white uppercase tracking-widest flex-1 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <BarChart3 size={16} /> CONTROLE E RECURSOS
          </span>
        </div>
      </div>

      {/* ✅ NOVO BANNER DA MOEDA (Substitui o Status do Ciclo) */}
      <div className="relative w-full h-32 md:h-40 rounded-xl overflow-hidden border border-surface-border shadow-lg flex items-center justify-center group">
        <div className="absolute inset-0 bg-surface-input" />
        <div className="absolute inset-0 bg-gradient-to-r from-primary/20 via-black/40 to-black/80" />
        
        <div className="relative z-10 flex flex-col items-center justify-center text-center">
          {countryData?.currency_logo_url ? (
            <img 
              src={countryData.currency_logo_url} 
              alt="Moeda" 
              className="w-12 h-12 md:w-16 md:h-16 object-contain mb-2 drop-shadow-lg group-hover:scale-110 transition-transform duration-300" 
            />
          ) : (
            <Coins size={48} className="text-primary/70 mb-2 drop-shadow-lg" />
          )}
          <p className="text-white/50 text-[10px] font-mono uppercase tracking-widest mb-1">Moeda Nacional</p>
          <h2 className="text-white font-black text-2xl md:text-3xl uppercase tracking-widest drop-shadow-md">
            {countryData.currency || 'Dólar'}
          </h2>
        </div>
      </div>

      {/* ALERTAS GLOBAIS */}
      {hasParalyzedBuildings && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-3 rounded-lg text-[11px] font-mono font-bold uppercase tracking-widest text-center flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(239,68,68,0.2)] animate-pulse">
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

      {/* ARMAZÉM DE RECURSOS (Com Timer à direita) */}
      <div>
        <div className="flex items-center justify-between mb-3 pl-1">
          <div className="flex items-center gap-2">
            <div className="w-1 h-3 bg-primary/60 rounded-full" />
            <p className="text-[10px] font-bold text-white/50 uppercase tracking-widest font-mono">Armazém de Recursos</p>
          </div>
          
          {/* ✅ TIMER MOVIDO PARA CÁ */}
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

      {/* INFORMAÇÕES DO TERRENO */}
      <div className="bg-surface-input border border-surface-border rounded-lg p-4">
        <p className="text-xs font-bold text-white mb-1 uppercase tracking-widest">
          TERRENO NACIONAL: <span className="text-primary">{countryData.terrain || 'Desconhecido'}</span>
        </p>
        <p className="text-[10px] text-white/50 font-mono">
          ✨ Recursos disponíveis para exploração: <span className="text-white/80 font-semibold">{terrainResources.join(', ')}</span>
        </p>
      </div>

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