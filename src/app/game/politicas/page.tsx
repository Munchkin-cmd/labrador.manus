'use client'

import { useState } from 'react'
import { Landmark, Scale, TrendingUp, ShieldAlert, Globe, CheckCircle2, Lock } from 'lucide-react'

const CATEGORIES = [
  { id: 'governo', title: 'GOVERNO', icon: Landmark },
  { id: 'sociedade', title: 'SOCIEDADE', icon: Scale },
  { id: 'economia', title: 'ECONOMIA', icon: TrendingUp },
  { id: 'lei_ordem', title: 'LEI E ORDEM', icon: ShieldAlert },
  { id: 'internacional', title: 'INTERNACIONAL', icon: Globe },
]

export default function PoliticsPage() {
  const [activeCategory, setActiveCategory] = useState('governo')

  return (
    <div className="flex flex-col pb-10 pt-68 max-w-6xl mx-auto w-full px-4 gap-6">
      
      {/* HEADER BANNER (Como você pediu) */}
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
            Diretrizes Nacionais
          </h1>
          <p className="text-white/70 text-sm md:text-base max-w-2xl font-mono">
            Defina as políticas que guiarão o destino da sua nação. A aprovação de políticas dita o rumo da economia, das forças armadas e da sociedade.
          </p>
        </div>
      </div>

      {/* MENU DE CATEGORIAS */}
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

      {/* GRID DE POLÍTICAS (Exemplo visual) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Card de Exemplo 1 */}
        <div className="bg-surface-card border border-surface-border rounded-xl p-5 shadow-lg flex flex-col group hover:border-primary/50 transition-colors">
          <div className="flex justify-between items-start mb-3">
            <h3 className="text-white font-bold text-lg leading-tight uppercase">Regime Democrático</h3>
            <CheckCircle2 size={18} className="text-green-400 shrink-0" />
          </div>
          <p className="text-white/50 text-xs font-mono mb-4 flex-1">
            Garante eleições regulares a cada 6 horas. A estabilidade depende da aprovação do parlamento.
          </p>
          <div className="bg-black/30 rounded p-2 text-[10px] text-green-400 font-bold uppercase tracking-widest text-center border border-green-500/20">
            Ativa no País
          </div>
        </div>

        {/* Card de Exemplo 2 */}
        <div className="bg-surface-card border border-surface-border rounded-xl p-5 shadow-lg flex flex-col group hover:border-primary/50 transition-colors">
          <div className="flex justify-between items-start mb-3">
            <h3 className="text-white font-bold text-lg leading-tight uppercase">Economia de Guerra</h3>
            <Lock size={18} className="text-white/30 shrink-0" />
          </div>
          <p className="text-white/50 text-xs font-mono mb-4 flex-1">
            Aumenta a produção de equipamentos militares em 20%, mas reduz a felicidade da população.
          </p>
          <div className="bg-black/30 rounded p-2 text-[10px] text-white/40 font-bold uppercase tracking-widest text-center border border-surface-border">
            Requer 70% de Aprovação
          </div>
        </div>
      </div>

    </div>
  )
}