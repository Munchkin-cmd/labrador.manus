'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import { Compass, Scale, Shield, Globe, Users, Landmark, Loader2, Info } from 'lucide-react'

// Os 11 eixos ideológicos
const IDEOLOGY_AXES = [
  { key: 'structure', label: 'Estrutura', left: 'Unitário', right: 'Federal' },
  { key: 'representation', label: 'Representação', left: 'Autoritarismo', right: 'Democracia' },
  { key: 'power', label: 'Poder', left: 'Liberdade', right: 'Segurança' },
  { key: 'immigration', label: 'Imigração', left: 'Assimilação', right: 'Multicultural' },
  { key: 'diplomacy', label: 'Diplomacia', left: 'Pacifista', right: 'Militarista' },
  { key: 'intervention', label: 'Intervenção', left: 'Nacionalista', right: 'Imperialista' },
  { key: 'economy', label: 'Economia', left: 'Público', right: 'Privado' },
  { key: 'control', label: 'Controle', left: 'Planejamento', right: 'Livre Mercado' },
  { key: 'religion', label: 'Religião', left: 'Secular', right: 'Religioso' },
  { key: 'moral', label: 'Moral', left: 'Progressista', right: 'Conservador' },
  { key: 'technology', label: 'Tecnologia', left: 'Biologia', right: 'Tecnologia' },
]

export default function IdeologyPage() {
  const { country } = useAuthStore()
  const [ideology, setIdeology] = useState<Record<string, number> | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchIdeology() {
      if (!country?.id) return

      try {
        const { data, error } = await supabase
          .from('countries')
          .select('ideology')
          .eq('id', country.id)
          .single()

        if (error) throw error

        // Se o país ainda não tiver ideologia (NPC ou recém-criado), assume tudo 0
        setIdeology(data.ideology || IDEOLOGY_AXES.reduce((acc, axis) => ({ ...acc, [axis.key]: 0 }), {}))
      } catch (err) {
        console.error('Erro ao buscar ideologia:', err)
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

  if (!ideology) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-white/50">
        <Compass size={64} className="mb-4 opacity-20" />
        <p>Não foi possível carregar o perfil ideológico.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col pb-10 pt-68 max-w-5xl mx-auto w-full px-4 gap-6">
      
      {/* BANNER */}
      <div className="relative w-full h-64 rounded-2xl overflow-hidden border border-surface-border shadow-2xl flex flex-col items-center justify-center text-center p-6">
        <div 
          className="absolute inset-0 bg-cover bg-center opacity-30"
          style={{ backgroundImage: 'url(https://images.unsplash.com/photo-1555848962-6e79363ec58f?q=80&w=1200)' }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-[#0a0f18]/80 to-transparent" />
        
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-16 h-16 bg-primary/20 rounded-full flex items-center justify-center mb-4 border border-primary/30">
            <Compass size={32} className="text-primary" />
          </div>
          <h1 className="text-3xl md:text-5xl font-black text-white uppercase tracking-widest mb-3 drop-shadow-lg">
            Perfil Ideológico
          </h1>
          <p className="text-white/70 text-sm md:text-base max-w-2xl font-mono">
            O espectro político da sua nação. As políticas aprovadas no parlamento moldam a direção do seu país ao longo do tempo.
          </p>
        </div>
      </div>

      {/* INFO CARD */}
      <div className="bg-surface-card border border-surface-border rounded-xl p-4 flex items-start gap-4 shadow-lg">
        <Info className="text-primary shrink-0 mt-0.5" size={20} />
        <div>
          <h3 className="text-white font-bold text-sm uppercase tracking-wider mb-1">Como funciona?</h3>
          <p className="text-white/50 text-xs font-mono leading-relaxed">
            Cada eixo varia de <strong className="text-blue-400">-100 (Extrema Esquerda)</strong> a <strong className="text-red-400">+100 (Extrema Direita)</strong>. O centro (0) representa uma posição moderada ou neutra. 
            Políticas ativas empurram os eixos e alteram os sistemas do seu jogo (ex: se Representação for muito negativa, seu sistema se torna Autoritário).
          </p>
        </div>
      </div>

      {/* GRID DE EIXOS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {IDEOLOGY_AXES.map((axis) => {
          const value = ideology[axis.key] || 0
          const isLeft = value < 0
          const isRight = value > 0
          
          // Calcula a largura da barra (máximo 50% do container, pois vai do centro para o lado)
          const barWidth = Math.min(50, Math.abs(value) / 2)

          return (
            <div key={axis.key} className="bg-[#151526] border border-surface-border rounded-xl p-5 shadow-lg hover:border-primary/30 transition-colors">
              
              {/* Header do Card */}
              <div className="flex justify-between items-center mb-6">
                <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">{axis.left}</span>
                <span className="text-sm font-black text-white uppercase tracking-widest">{axis.label}</span>
                <span className="text-[10px] font-bold text-red-400 uppercase tracking-widest">{axis.right}</span>
              </div>

              {/* Barra Visual (Espectro) */}
              <div className="relative w-full h-3 bg-black/50 rounded-full border border-white/5 shadow-inner mb-3">
                {/* Linha Central */}
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/20 z-10" />
                
                {/* Preenchimento Esquerda (Azul) */}
                {isLeft && (
                  <div 
                    className="absolute right-1/2 top-0 bottom-0 bg-blue-500 rounded-l-full transition-all duration-500"
                    style={{ width: `${barWidth}%` }}
                  />
                )}

                {/* Preenchimento Direita (Vermelho) */}
                {isRight && (
                  <div 
                    className="absolute left-1/2 top-0 bottom-0 bg-red-500 rounded-r-full transition-all duration-500"
                    style={{ width: `${barWidth}%` }}
                  />
                )}
              </div>

              {/* Valores Numéricos */}
              <div className="flex justify-between items-center text-xs font-mono font-bold">
                <span className={isLeft ? 'text-blue-400' : 'text-white/20'}>
                  {isLeft ? `${Math.abs(value)}%` : '0%'}
                </span>
                <span className={`px-2 py-0.5 rounded ${value === 0 ? 'bg-white/10 text-white/50' : isLeft ? 'bg-blue-500/20 text-blue-400' : 'bg-red-500/20 text-red-400'}`}>
                  {value > 0 ? `+${value}` : value}
                </span>
                <span className={isRight ? 'text-red-400' : 'text-white/20'}>
                  {isRight ? `${value}%` : '0%'}
                </span>
              </div>

            </div>
          )
        })}
      </div>

      {/* Resumo Geral */}
      <div className="bg-[#0a0f18] border border-surface-border rounded-xl p-6 mt-4">
        <h3 className="text-white font-black uppercase tracking-widest mb-4 flex items-center gap-2">
          <Landmark size={20} className="text-primary" /> Resumo de Governo
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#151526] p-4 rounded-lg border border-slate-700 text-center">
            <p className="text-[10px] text-slate-400 uppercase font-bold mb-1">Sistema Provável</p>
            <p className="text-lg font-bold text-white">
              {(ideology['representation'] || 0) > 0 ? 'Democracia' : 'Autoritário'}
            </p>
          </div>
          <div className="bg-[#151526] p-4 rounded-lg border border-slate-700 text-center">
            <p className="text-[10px] text-slate-400 uppercase font-bold mb-1">Política Externa</p>
            <p className="text-lg font-bold text-white">
              {(ideology['diplomacy'] || 0) > 0 ? 'Militarista' : 'Pacifista'}
            </p>
          </div>
          <div className="bg-[#151526] p-4 rounded-lg border border-slate-700 text-center">
            <p className="text-[10px] text-slate-400 uppercase font-bold mb-1">Economia</p>
            <p className="text-lg font-bold text-white">
              {(ideology['economy'] || 0) > 0 ? 'Privatizada' : 'Estatizada'}
            </p>
          </div>
        </div>
      </div>

    </div>
  )
}