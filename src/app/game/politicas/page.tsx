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
  type: string | null
  cost_money: number | null
}

export default function PoliticsPage() {
  const [activeCategory, setActiveCategory] = useState('todas')
  const [policies, setPolicies] = useState<Policy[]>([])
  const [loading, setLoading] = useState(true)
  const [countryId, setCountryId] = useState<number | null>(null)

  useEffect(() => {
    async function fetchMyActivePolicies() {
      try {
        // 1. Descobre qual é o país do jogador logado
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) throw new Error("Não logado")

        const { data: userData } = await supabase
          .from('users')
          .select('country_id')
          .eq('user_id', user.id)
          .single()

        if (!userData?.country_id) throw new Error("Sem país")
        setCountryId(userData.country_id)

        // 2. Busca os IDs das políticas que ESTE país comprou
        const { data: activeLinks } = await supabase
          .from('country_active_policies')
          .select('policy_id')
          .eq('country_id', userData.country_id)
          .is('revoked_at', null)

        const myPolicyIds = activeLinks?.map(link => link.policy_id).filter(id => id !== null) || []

        if (myPolicyIds.length === 0) {
          setPolicies([])
          setLoading(false)
          return
        }

        // 3. Busca os dados dessas políticas específicas
        const { data: policiesData } = await supabase
          .from('policies')
          .select('*')
          .in('id', myPolicyIds)
          .order('created_at', { ascending: false })

        if (policiesData) setPolicies(policiesData as Policy[])

      } catch (err) {
        console.error('Erro ao buscar minhas políticas:', err)
      } finally {
        setLoading(false)
      }
    }
    fetchMyActivePolicies()
  }, [])

  const filteredPolicies = policies.filter(policy => {
    if (activeCategory === 'todas') return true
    return policy.type === activeCategory
  })

  return (
    <div className="flex flex-col pb-10 pt-68 max-w-6xl mx-auto w-full px-4 gap-6">
      
      <div className="relative w-full h-64 rounded-2xl overflow-hidden border border-surface-border shadow-2xl flex flex-col items-center justify-center text-center p-6">
        <div className="absolute inset-0 bg-cover bg-center opacity-40" style={{ backgroundImage: 'url(https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?q=80&w=1200)' }} />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-[#0a0f18]/60 to-transparent" />
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-16 h-16 bg-primary/20 rounded-full flex items-center justify-center mb-4 border border-primary/30">
            <Landmark size={32} className="text-primary" />
          </div>
          <h1 className="text-3xl md:text-5xl font-black text-white uppercase tracking-widest mb-3 drop-shadow-lg">Políticas Internas</h1>
          <p className="text-white/70 text-sm md:text-base max-w-2xl font-mono">Políticas ativas no seu país. Você pode gerenciá-las a qualquer momento na aba de Projetos.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 justify-center border-b border-surface-border pb-4">
        {CATEGORIES.map(cat => {
          const Icon = cat.icon
          const isActive = activeCategory === cat.id
          return (
            <button key={cat.id} onClick={() => setActiveCategory(cat.id)} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest transition-all border ${isActive ? 'bg-primary text-white border-primary shadow-[0_0_15px_rgba(59,130,246,0.3)]' : 'bg-surface-card border-surface-border text-white/50 hover:text-white hover:border-primary/50'}`}>
              <Icon size={16} />
              {cat.title}
            </button>
          )
        })}
      </div>

      <div className="flex flex-col gap-6 mt-4">
        {loading ? (
          <div className="flex justify-center items-center py-20">
            <Loader2 className="animate-spin text-primary" size={40} />
          </div>
        ) : filteredPolicies.length === 0 ? (
          <div className="text-center py-20 text-white/40 font-mono bg-surface-card rounded-xl border border-surface-border">
            Você ainda não ativou nenhuma política nesta categoria. Vá para "Projetos" para adquirir.
          </div>
        ) : (
          filteredPolicies.map((policy) => (
            <div key={policy.id} className="relative w-full h-48 md:h-56 rounded-2xl overflow-hidden group border border-surface-border shadow-lg">
              {policy.image_url ? (
                <img src={policy.image_url} alt={policy.title} className="absolute inset-0 w-full h-full object-cover" />
              ) : (
                <div className="absolute inset-0 bg-surface-input flex items-center justify-center"><ImageIcon size={48} className="text-white/10" /></div>
              )}
              <div className="absolute inset-0 bg-black/60" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-transparent to-transparent opacity-80" />

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 z-10">
                <div className="flex items-center gap-2 mb-3">
                  <CheckCircle2 size={20} className="text-green-400 drop-shadow-md" />
                  <h3 className="text-white text-2xl md:text-3xl font-black uppercase tracking-widest drop-shadow-xl">{policy.title}</h3>
                </div>
                <p className="text-white/80 text-xs md:text-sm font-mono max-w-3xl leading-relaxed drop-shadow-md line-clamp-3">
                  {policy.description}
                </p>
                <div className="mt-4">
                  <span className="bg-green-500/20 text-green-400 border-green-500/50 text-[10px] font-bold uppercase tracking-widest px-4 py-2 rounded-full border shadow-lg">
                    Ativa no País
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}