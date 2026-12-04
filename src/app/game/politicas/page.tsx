'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Landmark, Scale, TrendingUp, ShieldAlert, Globe, CheckCircle2, Clock, Image as ImageIcon, Loader2 } from 'lucide-react'

const CATEGORIES = [
  { id: 'todas', title: 'TODAS', icon: Globe },
  { id: 'governo', title: 'GOVERNO', icon: Landmark },
  { id: 'sociedade', title: 'SOCIEDADE', icon: Scale },
  { id: 'economia', title: 'ECONOMIA', icon: TrendingUp },
  { id: 'lei_ordem', title: 'LEI E ORDEM', icon: ShieldAlert },
  { id: 'internacional', title: 'INTERNACIONAL', icon: Globe },
]

type Policy = {
  id: string
  title: string
  description: string
  image_url: string | null
  status: string | null
  type: string | null // ✅ Adicionado a nova coluna
  cost_money: number | null
}

export default function PoliticsPage() {
  const [activeCategory, setActiveCategory] = useState('todas')
  const [policies, setPolicies] = useState<Policy[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchPolicies() {
      try {
        const { data, error } = await supabase
          .from('policies')
          .select('*')
          .order('created_at', { ascending: false })

        if (error) throw error
        if (data) setPolicies(data)
      } catch (err) {
        console.error('Erro ao buscar políticas:', err)
      } finally {
        setLoading(false)
      }
    }
    fetchPolicies()
  }, [])

  // ✅ Filtro atualizado para usar a coluna 'type'
  const filteredPolicies = policies.filter(policy => {
    if (activeCategory === 'todas') return true
    return policy.type === activeCategory
  })

  return (
    <div className="flex flex-col pb-10 pt-68 max-w-6xl mx-auto w-full px-4 gap-6">
      
      {/* HEADER BANNER */}
      <div className="relative w-full h-64 rounded-2xl overflow-hidden border border-surface-border shadow-2xl flex flex-col items-center justify-center text-center p-6">
        <div 
          className="absolute inset-0 bg-cover bg-center opacity-40"
          style={{ backgroundImage: 'url(https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?q=80&w=1200)' }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-[#0a0f18]/60 to-transparent" />
        
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-16 h-16 bg-primary/20 rounded-full flex items-center justify-center mb-4 border border-primary/30">
            <Landmark size={32} className="text-primary" />
          </div>
          <h1 className="text-3xl md:text-5xl font-black text-white uppercase tracking-widest mb-3 drop-shadow-lg">
            Políticas Internas
          </h1>
          <p className="text-white/70 text-sm md:text-base max-w-2xl font-mono">
            Defina as políticas que guiarão o destino da sua nação. Use os filtros abaixo para visualizar as leis por categoria.
          </p>
        </div>
      </div>

      {/* MENU DE CATEGORIAS (Filtros) */}
      <div className="flex flex-wrap gap-2 justify-center border-b border-surface-border pb-4">
        {CATEGORIES.map(cat => {
          const Icon = cat.icon
          const isActive = activeCategory === cat.id
          return (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest transition-all border ${
                isActive 
                  ? 'bg-primary text-white border-primary shadow-[0_0_15px_rgba(59,130,246,0.3)]' 
                  : 'bg-surface-card border-surface-border text-white/50 hover:text-white hover:border-primary/50'
              }`}
            >
              <Icon size={16} />
              {cat.title}
            </button>
          )
        })}
      </div>

      {/* LISTA DE POLÍTICAS VINDO DO BANCO */}
      <div className="flex flex-col gap-6 mt-4">
        {loading ? (
          <div className="flex justify-center items-center py-20">
            <Loader2 className="animate-spin text-primary" size={40} />
          </div>
        ) : filteredPolicies.length === 0 ? (
          <div className="text-center py-20 text-white/40 font-mono bg-surface-card rounded-xl border border-surface-border">
            Nenhuma política aprovada ou disponível nesta categoria.
          </div>
        ) : (
          filteredPolicies.map((policy) => {
            const isActive = policy.status === 'active'
            const isPending = policy.status === 'pending'

            return (
              <div 
                key={policy.id} 
                className="relative w-full h-48 md:h-56 rounded-2xl overflow-hidden group border border-surface-border hover:border-primary/50 transition-all cursor-pointer shadow-lg"
              >
                {/* Imagem de Fundo */}
                {policy.image_url ? (
                  <img 
                    src={policy.image_url} 
                    alt={policy.title} 
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                ) : (
                  <div className="absolute inset-0 bg-surface-input flex items-center justify-center">
                    <ImageIcon size={48} className="text-white/10" />
                  </div>
                )}

                {/* Overlay Escuro para dar contraste ao texto */}
                <div className="absolute inset-0 bg-black/60 group-hover:bg-black/50 transition-colors" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-transparent to-transparent opacity-80" />

                {/* Conteúdo Centralizado */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 z-10">
                  <div className="flex items-center gap-2 mb-3">
                    {isActive && <CheckCircle2 size={20} className="text-green-400 drop-shadow-md" />}
                    {isPending && <Clock size={20} className="text-yellow-400 drop-shadow-md" />}
                    
                    <h3 className="text-white text-2xl md:text-3xl font-black uppercase tracking-widest drop-shadow-xl">
                      {policy.title}
                    </h3>
                  </div>
                  
                  <p className="text-white/80 text-xs md:text-sm font-mono max-w-3xl leading-relaxed drop-shadow-md line-clamp-3">
                    {policy.description}
                  </p>

                  {/* Preço e Status */}
                  <div className="flex items-center gap-4 mt-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <span className="bg-black/50 text-white text-[10px] font-bold uppercase tracking-widest px-4 py-2 rounded-full border border-white/10">
                      Custo: ${policy.cost_money?.toLocaleString() || 0}
                    </span>
                    <span className={`${isActive ? 'bg-green-500/20 text-green-400 border-green-500/50' : isPending ? 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50' : 'bg-primary/20 text-primary border-primary/50'} text-[10px] font-bold uppercase tracking-widest px-4 py-2 rounded-full border shadow-lg`}>
                      {isActive ? 'Ativa no País' : isPending ? 'Aguardando Aprovação' : policy.status || 'Disponível'}
                    </span>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

    </div>
  )
}