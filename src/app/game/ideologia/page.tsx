'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import type { Database } from '@/lib/database'
import {
  Compass, Scale, Shield, Users, Globe, Landmark, Building2, Crown,
  Feather, Crosshair, ShieldOff, Flag, Building, DollarSign, Network,
  ShoppingCart, Package, Ban, Cross, Heart, Home, Cpu, Leaf, Loader2, Info,
  Globe2, Sword
} from 'lucide-react'

type CountryRow = Database['public']['Tables']['countries']['Row']

type CountryInfo = Pick<
  CountryRow,
  | 'id' | 'name' | 'banner_urls' | 'flag_url' | 'capital'
  | 'ideology' | 'regime' | 'state_structure'
  | 'social_policies' | 'domestic_policy' | 'war_policy'
>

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
] as const

function normalizeIdeology(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {}

  for (const axis of IDEOLOGY_AXES) {
    const value = obj[axis.key]
    const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : 0
    out[axis.key] = Number.isFinite(n) ? Math.max(-100, Math.min(100, n)) : 0
  }
  return out
}

export default function IdeologyPage() {
  const { country } = useAuthStore()
  const [countryData, setCountryData] = useState<CountryInfo | null>(null)
  const [ideology, setIdeology] = useState<Record<string, number> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function fetchIdeology() {
      if (!country?.id) {
        setLoading(false)
        return
      }

      setLoading(true)
      setError(null)

      try {
        const { data, error } = await supabase
          .from('countries')
          .select('id, name, banner_urls, flag_url, capital, ideology, regime, state_structure, social_policies, domestic_policy, war_policy')
          .eq('id', country.id)
          .single()

        if (error) throw error
        if (cancelled) return

        setCountryData(data)
        setIdeology(normalizeIdeology(data.ideology))
      } catch (err) {
        if (cancelled) return
        console.error('Erro ao buscar ideologia:', err)
        setError(err instanceof Error ? err.message : 'Erro ao carregar o perfil ideológico.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchIdeology()
    return () => { cancelled = true }
  }, [country?.id])

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="animate-spin text-primary" size={32} />
      </div>
    )
  }

  if (error || !ideology || !countryData) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <Compass size={48} className="text-white/10 mb-3" />
        <p className="text-white/60 text-xs font-mono uppercase tracking-widest">
          Não foi possível carregar o perfil ideológico.
        </p>
        {error && <p className="text-red-400 text-[10px] font-mono mt-2">{error}</p>}
      </div>
    )
  }

  const bannerUrl = countryData.banner_urls?.[0]

  return (
    <div className="flex flex-col w-full pb-12 pt-68">

      {/* BANNER */}
      <div className="relative w-full h-[220px] md:h-[300px] overflow-hidden bg-[#0B1220] border-b border-[#1B2A44]">
        {bannerUrl ? (
          <img src={bannerUrl} alt="Banner" className="absolute inset-0 w-full h-full object-cover opacity-40" />
        ) : (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-20"
            style={{ backgroundImage: 'url(https://images.unsplash.com/photo-1555848962-6e79363ec58f?q=80&w=1200)' }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#05070D] via-[#05070D]/70 to-transparent" />

        <div className="absolute inset-0 flex items-end pb-6">
          <div className="w-full max-w-[960px] mx-auto px-2 md:px-3 flex items-end gap-3">
            <div className="w-12 h-12 md:w-14 md:h-14 rounded-sm bg-primary/10 border border-primary/30 flex items-center justify-center text-primary shrink-0 shadow-lg">
              <Compass size={26} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-widest text-primary font-bold truncate">
                {countryData.name}
              </p>
              <h1 className="text-2xl md:text-4xl font-black text-white uppercase tracking-wider leading-none drop-shadow-xl truncate">
                Perfil Ideológico
              </h1>
              <p className="text-white/60 text-[10px] md:text-[11px] font-mono mt-1">
                Os 12 eixos que definem a identidade política e social da sua nação.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3 mt-2">

        {/* COMO FUNCIONA */}
        <Section title={<span className="flex items-center gap-1.5"><Info size={13} /> COMO FUNCIONA</span>}>
          <p className="text-white/60 text-[10px] font-mono leading-relaxed">
            Cada eixo varia de <strong className="text-blue-400">-100 (Esquerda)</strong> a <strong className="text-red-400">+100 (Direita)</strong>.
            As leis e políticas aprovadas no parlamento empurram esses eixos para um lado ou para o outro.
            O centro (0) é o equilíbrio. As suas escolhas definem o sistema do seu país, sua economia e suas forças armadas.
          </p>
        </Section>

        {/* 4 CARDS DE RESUMO DO GOVERNO */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">

          <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2 shadow-lg flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-white/50">
              <Landmark size={13} className="text-blue-400" />
              <span className="text-[9px] font-bold uppercase tracking-widest">Sistema</span>
            </div>
            <p className="text-sm font-black uppercase tracking-wider text-blue-400 truncate">
              {countryData.regime || 'Não definido'}
            </p>
            <p className="text-[9px] text-white/40 font-mono uppercase truncate">
              {countryData.state_structure || 'Sem estrutura'}
            </p>
          </div>

          <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2 shadow-lg flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-white/50">
              <Globe2 size={13} className="text-indigo-400" />
              <span className="text-[9px] font-bold uppercase tracking-widest">Política Externa</span>
            </div>
            <p className="text-sm font-black uppercase tracking-wider text-indigo-400 truncate">
              {countryData.social_policies || 'Não definida'}
            </p>
          </div>

          <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2 shadow-lg flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-white/50">
              <Users size={13} className="text-amber-400" />
              <span className="text-[9px] font-bold uppercase tracking-widest">Política Doméstica</span>
            </div>
            <p className="text-sm font-black uppercase tracking-wider text-amber-400 truncate">
              {countryData.domestic_policy || 'Não definida'}
            </p>
          </div>

          <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2 shadow-lg flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-white/50">
              <Sword size={13} className="text-rose-400" />
              <span className="text-[9px] font-bold uppercase tracking-widest">Política de Guerra</span>
            </div>
            <p className="text-sm font-black uppercase tracking-wider text-rose-400 truncate">
              {countryData.war_policy || 'Não definida'}
            </p>
          </div>

        </div>

        {/* PERFIL IDEOLÓGICO (GRID DOS EIXOS) */}
        <Section title={<span className="flex items-center gap-1.5"><Compass size={13} /> PERFIL IDEOLÓGICO</span>}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
            {IDEOLOGY_AXES.map((axis) => {
              const value = ideology[axis.key] ?? 0
              const percentage = ((value + 100) / 200) * 100
              const LeftIcon = axis.leftIcon
              const RightIcon = axis.rightIcon

              return (
                <div key={axis.key} className="flex flex-col gap-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-[9px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded-sm uppercase tracking-wider">
                      {axis.category}
                    </span>
                    <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded-sm ${
                      value < 0 ? 'text-blue-400 bg-blue-500/10' :
                      value > 0 ? 'text-red-400 bg-red-500/10' :
                      'text-white/50 bg-white/5'
                    }`}>
                      {value > 0 ? `+${value}` : value}
                    </span>
                  </div>

                  <div className="flex justify-between items-center px-0.5">
                    <div className="flex items-center gap-1.5">
                      <LeftIcon size={13} className="text-white/50" />
                      <span className="text-[9px] font-bold text-white/50 uppercase tracking-wider">{axis.left}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-bold text-white/50 uppercase tracking-wider">{axis.right}</span>
                      <RightIcon size={13} className="text-white/50" />
                    </div>
                  </div>

                  <div className="relative h-2.5 w-full bg-[#101A2E] rounded-sm border border-[#1B2A44] overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-r from-blue-500 via-purple-500 to-red-500 opacity-80" />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-white rounded-full border-2 border-slate-900 shadow-[0_0_8px_rgba(255,255,255,0.8)] transition-all duration-500 z-10"
                      style={{ left: `calc(${percentage}% - 7px)` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </Section>

      </div>
    </div>
  )
}

function Section({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
        <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
        <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1 flex items-center justify-between">
          {title}
        </div>
      </div>
      <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg">
        {children}
      </div>
    </div>
  )
}