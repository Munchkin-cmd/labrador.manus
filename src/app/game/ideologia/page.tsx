'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import { 
  Compass, Scale, Shield, Users, Globe, Landmark, Building2, Crown, 
  Feather, Crosshair, ShieldOff, Flag, Building, DollarSign, Network, 
  ShoppingCart, Package, Ban, Cross, Heart, Home, Cpu, Leaf, Loader2, Info,
  Landmark as GovIcon, Globe2, Sword
} from 'lucide-react'

// Mapeamento dos 12 Eixos com as SUAS categorias exatas
const IDEOLOGY_AXES = [
  { key: 'structure', category: 'Estrutura', left: 'Federal', right: 'Unitário', leftIcon: Landmark, rightIcon: Building2 },
  { key: 'representation', category: 'Representação', left: 'Democracia', right: 'Autocracia', leftIcon: Scale, rightIcon: Crown },
  { key: 'power', category: 'Poder', left: 'Segurança', right: 'Liberdade', leftIcon: Shield, rightIcon: Feather },
  { key: 'immigration', category: 'Imigração', left: 'Assimilação', right: 'Multicultura', leftIcon: Users, rightIcon: Globe },
  { key: 'diplomacy', category: 'Diplomacia', left: 'Militarista', right: 'Pacifista', leftIcon: Crosshair, rightIcon: ShieldOff },
  { key: 'intervention', category: 'Intervenção', left: 'Não intervencionista', right: 'Nacionalista', leftIcon: ShieldOff, rightIcon: Flag },
  { key: 'economy', category: 'Economia', left: 'Público', right: 'Privado', leftIcon: Building, rightIcon: DollarSign },
  { key: 'control', category: 'Controle', left: 'Planejamento', right: 'Livre mercado', leftIcon: Network, rightIcon: ShoppingCart },
  { key: 'trade', category: 'Comércio', left: 'Protecionismo', right: 'Globalismo', leftIcon: Package, rightIcon: Globe },
  { key: 'religion', category: 'Religião', left: 'Irreligioso', right: 'Religioso', leftIcon: Ban, rightIcon: Cross },
  { key: 'moral', category: 'Moral', left: 'Progressista', right: 'Tradicionalista', leftIcon: Heart, rightIcon: Home },
  { key: 'technology', category: 'Tecnologia', left: 'Tecnologia', right: 'Biologia', leftIcon: Cpu, rightIcon: Leaf },
]

export default function IdeologyPage() {
  const { country } = useAuthStore()
  const [ideology, setIdeology] = useState<Record<string, number> | null>(null)
  
  // ✅ Estado para armazenar os dados reais do país (para os 4 cards)
  const [countryData, setCountryData] = useState<any>(null)
  
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchIdeology() {
      if (!country?.id) return

      try {
        // Puxa a ideologia E as colunas de políticas do país
        const { data, error } = await supabase
          .from('countries')
          .select('ideology, systems, social_policies, domestic_policy, war_policy')
          .eq('id', country.id)
          .single()

        if (error) throw error

        setCountryData(data)
        setIdeology(data.ideology || IDEOLOGY_AXES.reduce((acc, axis) => ({ ...acc, [axis.key]: 0 }), {}))
      } catch (err: any) {
        console.error('Erro ao buscar ideologia:', err)
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    fetchIdeology()
  }, [country?.id])

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="animate-spin text-primary" size={48} />
      </div>
    )
  }

  if (error || !ideology) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-white/50">
        <Compass size={64} className="mb-4 opacity-20" />
        <p>Não foi possível carregar o perfil ideológico.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col pb-10 pt-68 max-w-5xl mx-auto w-full px-4 gap-6">
      
      {/* BANNER SUPERIOR */}
      <div className="relative w-full h-56 rounded-2xl overflow-hidden border border-surface-border shadow-2xl flex flex-col items-center justify-center text-center p-6">
        <div 
          className="absolute inset-0 bg-cover bg-center opacity-30"
          style={{ backgroundImage: 'url(https://images.unsplash.com/photo-1555848962-6e79363ec58f?q=80&w=1200)' }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-[#0a0f18]/80 to-transparent" />
        
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-16 h-16 bg-primary/20 rounded-full flex items-center justify-center mb-4 border border-primary/30">
            <Compass size={32} className="text-primary" />
          </div>
          <h1 className="text-3xl md:text-5xl font-black text-white uppercase tracking-widest mb-2 drop-shadow-lg">
            Perfil Ideológico
          </h1>
          <p className="text-white/70 text-sm md:text-base max-w-2xl font-mono">
            Os 12 eixos que definem a identidade política e social da sua nação.
          </p>
        </div>
      </div>

      {/* GRID DOS EIXOS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 bg-surface-card border border-surface-border rounded-xl p-6 shadow-xl">
        {IDEOLOGY_AXES.map((axis) => {
          const value = ideology[axis.key] || 0
          
          // Lógica da barra (posição de 0 a 100%)
          const percentage = ((value + 100) / 200) * 100

          const LeftIcon = axis.leftIcon
          const RightIcon = axis.rightIcon

          return (
            <div key={axis.key} className="flex flex-col gap-2">
              
              {/* ✅ Categoria Exata definida por você */}
              <div className="flex justify-start mb-1">
                <span className="text-[9px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full uppercase tracking-wider">
                  {axis.category}
                </span>
              </div>

              <div className="flex justify-between items-center px-1">
                <div className="flex items-center gap-2">
                  <LeftIcon size={16} className="text-white/60" />
                  <span className="text-[10px] font-bold text-white/60 uppercase tracking-wider">{axis.left}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-white/60 uppercase tracking-wider">{axis.right}</span>
                  <RightIcon size={16} className="text-white/60" />
                </div>
              </div>

              {/* Barra de Gradiente com Indicador */}
              <div className="relative h-3 w-full bg-surface-input rounded-full border border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-r from-blue-500 via-purple-500 to-red-500 opacity-80" />
                <div 
                  className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full border-2 border-slate-900 shadow-[0_0_10px_rgba(255,255,255,0.8)] transition-all duration-500 z-10"
                  style={{ left: `calc(${percentage}% - 8px)` }} 
                />
              </div>

              {/* Valor Numérico */}
              <div className="text-center mt-1">
                <span className={`text-xs font-bold font-mono px-2 py-0.5 rounded-md ${
                  value < 0 ? 'text-blue-400 bg-blue-500/10' : 
                  value > 0 ? 'text-red-400 bg-red-500/10' : 
                  'text-white/50 bg-white/5'
                }`}>
                  {value > 0 ? `+${value}` : value}
                </span>
              </div>

            </div>
          )
        })}
      </div>

      {/* COMO FUNCIONA */}
      <div className="bg-surface-card border border-surface-border rounded-xl p-5 shadow-lg">
        <div className="flex items-center gap-2 mb-2">
          <Info className="text-primary" size={18} />
          <h3 className="text-white font-bold text-sm uppercase tracking-wider">Como funciona?</h3>
        </div>
        <p className="text-white/60 text-xs font-mono leading-relaxed">
          Cada eixo varia de <strong className="text-blue-400">-100 (Esquerda)</strong> a <strong className="text-red-400">+100 (Direita)</strong>. 
          As leis e políticas aprovadas no parlamento empurram esses eixos para um lado ou para o outro. 
          O centro (0) é o equilíbrio. As suas escolhas definem o sistema do seu país, sua economia e suas forças armadas.
        </p>
      </div>

      {/* ✅ 4 CARDS DE RESUMO DO GOVERNO (Agora dinâmicos, puxando do Banco) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-2">
        
        {/* 1. Sistema */}
        <div className="bg-[#0a0f18] border border-surface-border rounded-xl p-4 shadow-lg flex flex-col gap-2">
          <div className="flex items-center gap-2 text-white/50 mb-1">
            <GovIcon size={16} className="text-blue-400" />
            <span className="text-[10px] font-bold uppercase tracking-widest">Sistema</span>
          </div>
          <p className="text-lg font-black uppercase tracking-wider text-blue-400">
            {countryData?.systems || 'Não definido'}
          </p>
        </div>

        {/* 2. Política Externa */}
        <div className="bg-[#0a0f18] border border-surface-border rounded-xl p-4 shadow-lg flex flex-col gap-2">
          <div className="flex items-center gap-2 text-white/50 mb-1">
            <Globe2 size={16} className="text-indigo-400" />
            <span className="text-[10px] font-bold uppercase tracking-widest">Política Externa</span>
          </div>
          <p className="text-lg font-black uppercase tracking-wider text-indigo-400">
            {countryData?.social_policies || 'Não definida'}
          </p>
        </div>

        {/* 3. Política Doméstica */}
        <div className="bg-[#0a0f18] border border-surface-border rounded-xl p-4 shadow-lg flex flex-col gap-2">
          <div className="flex items-center gap-2 text-white/50 mb-1">
            <Users size={16} className="text-amber-400" />
            <span className="text-[10px] font-bold uppercase tracking-widest">Política Doméstica</span>
          </div>
          <p className="text-lg font-black uppercase tracking-wider text-amber-400">
            {countryData?.domestic_policy || 'Não definida'}
          </p>
        </div>

        {/* 4. Política de Guerra */}
        <div className="bg-[#0a0f18] border border-surface-border rounded-xl p-4 shadow-lg flex flex-col gap-2">
          <div className="flex items-center gap-2 text-white/50 mb-1">
            <Sword size={16} className="text-rose-400" />
            <span className="text-[10px] font-bold uppercase tracking-widest">Política de Guerra</span>
          </div>
          <p className="text-lg font-black uppercase tracking-wider text-rose-400">
            {countryData?.war_policy || 'Não definida'}
          </p>
        </div>

      </div>

    </div>
  )
}