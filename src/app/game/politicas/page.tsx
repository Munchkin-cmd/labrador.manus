'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/database'
import {
  ArrowLeft, Plus, FileText, CheckCircle2, Image as ImageIcon,
  Building2, Users, Scale, Coins, Globe, Trash2, Loader2
} from 'lucide-react'

type CountryRow = Database['public']['Tables']['countries']['Row']
type PolicyRow = Database['public']['Tables']['policies']['Row']

type CountryInfo = Pick<CountryRow, 'id' | 'name' | 'banner_urls'>

type CategoryDef = {
  key: string
  label: string
  description: string
  aliases: string[]
  Icon: React.ComponentType<{ size?: number; className?: string }>
}

const CATEGORIES: CategoryDef[] = [
  {
    key: 'governo',
    label: 'Governo',
    description: 'Estrutura do Estado, regime e administração pública.',
    aliases: ['governo', 'government', 'estado', 'state'],
    Icon: Building2,
  },
  {
    key: 'sociedade',
    label: 'Sociedade',
    description: 'Direitos, costumes, religião e políticas sociais.',
    aliases: ['sociedade', 'society', 'social'],
    Icon: Users,
  },
  {
    key: 'lei_ordem',
    label: 'Lei e Ordem',
    description: 'Segurança, justiça e aplicação da lei.',
    aliases: ['lei_ordem', 'lei', 'ordem', 'law', 'order', 'law_and_order', 'lei-e-ordem'],
    Icon: Scale,
  },
  {
    key: 'economia',
    label: 'Economia',
    description: 'Tributos, comércio, indústria e finanças.',
    aliases: ['economia', 'economy', 'economic'],
    Icon: Coins,
  },
  {
    key: 'internacional',
    label: 'Internacional',
    description: 'Relações exteriores, defesa e diplomacia.',
    aliases: ['internacional', 'international', 'externo', 'foreign'],
    Icon: Globe,
  },
]

const ALL_CATEGORIES: CategoryDef[] = [
  ...CATEGORIES,
  {
    key: 'outras',
    label: 'Outras',
    description: 'Políticas que não se encaixam nas categorias principais.',
    aliases: [],
    Icon: FileText,
  },
]

function normalize(v: string | null | undefined) {
  if (!v) return ''
  return v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_')
}

function matchCategory(type: string | null | undefined): string {
  const t = normalize(type)
  if (!t) return 'outras'
  for (const c of CATEGORIES) {
    for (const alias of c.aliases) {
      const a = normalize(alias)
      if (t === a || t.includes(a)) return c.key
    }
  }
  return 'outras'
}

type RevokeResult = {
  success: boolean
  error?: string
  message?: string
}

export default function MyPoliticasPage() {
  const router = useRouter()
  const { country } = useAuthStore()

  const [countryData, setCountryData] = useState<CountryInfo | null>(null)
  const [policies, setPolicies] = useState<PolicyRow[]>([])
  const [loading, setLoading] = useState(true)
  const [revokingIds, setRevokingIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      if (!country?.id) {
        if (!cancelled) {
          setCountryData(null)
          setPolicies([])
          setLoading(false)
        }
        return
      }

      setLoading(true)

      try {
        const { data: cData } = await supabase
          .from('countries')
          .select('id, name, banner_urls')
          .eq('id', country.id)
          .maybeSingle()

        if (cancelled) return
        setCountryData(cData ?? null)

        const { data: pData } = await supabase
          .from('policies')
          .select('*')
          .eq('author_country_id', country.id)
          .eq('status', 'active')
          .order('created_at', { ascending: false })

        if (cancelled) return
        setPolicies(pData ?? [])
      } catch (err) {
        console.error('Erro ao carregar minhas políticas:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchData()
    return () => { cancelled = true }
  }, [country?.id])

  const handleRevoke = useCallback(async (policy: PolicyRow) => {
    if (!country?.id) return
    if (!window.confirm(`Revogar a política "${policy.title}"?\n\nEla será removida das políticas ativas.`)) {
      return
    }

    setRevokingIds(prev => new Set(prev).add(policy.id))

    try {
      const { data, error } = await supabase.rpc('deactivate_policy', {
        p_country_id: country.id,
        p_policy_id: policy.id,
      })

      if (error) throw new Error(error.message)

      const res = data as RevokeResult | null

      if (!res?.success) {
        // Fallback: marca policies.status = 'revoked' direto (quando RLS permitir)
        const { error: updateError } = await supabase
          .from('policies')
          .update({ status: 'revoked' })
          .eq('id', policy.id)
          .eq('author_country_id', country.id)

        if (updateError) {
          throw new Error(
            `${res?.error || 'Erro ao revogar'} (fallback: ${updateError.message})`
          )
        }
      }

      setPolicies(prev => prev.filter(p => p.id !== policy.id))
    } catch (err) {
      console.error('Erro ao revogar:', err)
      window.alert(
        'Erro ao revogar: ' + (err instanceof Error ? err.message : 'Erro desconhecido')
      )
    } finally {
      setRevokingIds(prev => {
        const next = new Set(prev)
        next.delete(policy.id)
        return next
      })
    }
  }, [country?.id])

  const grouped = useMemo(() => {
    const map = new Map<string, PolicyRow[]>()
    for (const c of ALL_CATEGORIES) map.set(c.key, [])

    for (const p of policies) {
      const key = matchCategory(p.type)
      const bucket = map.get(key)
      if (bucket) bucket.push(p)
    }
    return map
  }, [policies])

  const bannerUrl = countryData?.banner_urls?.[0]

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-4 w-full max-w-[1200px] mx-auto px-2 md:px-3">

        {/* BANNER — Políticas Nacionais + nome do país */}
        <div className="relative w-full h-56 md:h-72 rounded-sm overflow-hidden border border-[#1B2A44] shadow-lg bg-[#0B1220]">
          {bannerUrl ? (
            <img
              src={bannerUrl}
              alt={countryData?.name || 'Banner'}
              className="w-full h-full object-cover opacity-60"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <ImageIcon size={48} className="text-white/10" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#05070D] via-[#05070D]/75 to-transparent" />

          <div className="absolute top-2.5 left-2.5 z-20">
            <button
              onClick={() => router.back()}
              className="bg-black/60 hover:bg-black/90 text-white p-2 rounded-sm backdrop-blur-md border border-[#1B2A44] transition-all"
              aria-label="Voltar"
            >
              <ArrowLeft size={16} />
            </button>
          </div>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 z-10">
            <div className="flex items-center gap-1.5 mb-2">
              <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
              <FileText size={13} className="text-primary" />
              <span className="text-[10px] font-bold text-primary uppercase tracking-widest">
                Políticas Nacionais
              </span>
            </div>
            <h1 className="text-2xl md:text-4xl font-black text-white uppercase tracking-wider drop-shadow-xl">
              {countryData ? countryData.name : 'País não encontrado'}
            </h1>
            <p className="text-white/75 text-[11px] md:text-xs font-mono italic mt-2 max-w-2xl leading-relaxed">
              Painel de políticas ativas da sua nação. Aprove leis no parlamento e transforme o país nos eixos de governo, sociedade, lei e ordem, economia e relações internacionais.
            </p>
          </div>
        </div>

        {/* BOTÃO ESTENDIDO */}
        <Link
          href="/game/politica/create"
          className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary-dark text-[#05202E] font-black px-4 py-3 rounded-sm transition-colors shadow-[0_0_15px_rgba(56,189,248,0.25)] text-[11px] uppercase tracking-wider"
        >
          <Plus size={16} /> Criar Nova Política
        </Link>

        {/* CATEGORIAS */}
        {ALL_CATEGORIES.map((cat) => {
          const items = grouped.get(cat.key) ?? []
          if (cat.key === 'outras' && items.length === 0) return null
          const Icon = cat.Icon

          return (
            <section
              key={cat.key}
              className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-3 shadow-lg flex flex-col gap-2"
            >
              <div className="flex items-center gap-2 border-b border-[#1B2A44] pb-2">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <Icon size={14} className="text-primary" />
                <h2 className="text-[11px] font-bold text-white uppercase tracking-widest">
                  {cat.label}
                </h2>
                <span className="ml-auto text-[9px] font-mono text-white/40 uppercase tracking-wider">
                  {items.length} {items.length === 1 ? 'política' : 'políticas'}
                </span>
              </div>

              <p className="text-white/40 text-[10px] font-mono italic">
                {cat.description}
              </p>

              {items.length === 0 ? (
                <p className="text-white/30 text-[10px] font-mono uppercase tracking-wider text-center py-3">
                  Nenhuma política cadastrada nesta categoria.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-1">
                  {items.map((policy) => (
                    <PolicyCard
                      key={policy.id}
                      policy={policy}
                      onRevoke={handleRevoke}
                      isRevoking={revokingIds.has(policy.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          )
        })}

      </div>
    </div>
  )
}

function PolicyCard({
  policy,
  onRevoke,
  isRevoking,
}: {
  policy: PolicyRow
  onRevoke: (policy: PolicyRow) => void
  isRevoking: boolean
}) {
  return (
    <div className="bg-[#101A2E] border border-[#1B2A44] rounded-sm overflow-hidden shadow-lg group flex flex-col">
      <div className="h-36 bg-black/50 relative overflow-hidden shrink-0">
        {policy.image_url ? (
          <img
            src={policy.image_url}
            alt={policy.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-white/10">
            <ImageIcon size={24} />
          </div>
        )}
        <div className="absolute top-1.5 right-1.5 bg-green-500/20 text-green-400 border border-green-500/30 px-1.5 py-0.5 rounded-sm text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 backdrop-blur-md">
          <CheckCircle2 size={10} /> Ativa
        </div>
      </div>
      <div className="p-3 flex-1 flex flex-col">
        <h3 className="text-white font-bold text-[13px] leading-tight mb-1">
          {policy.title}
        </h3>
        <p className="text-white/60 text-[11px] line-clamp-4 leading-relaxed flex-1">
          {policy.description}
        </p>
        <button
          type="button"
          onClick={() => onRevoke(policy)}
          disabled={isRevoking}
          className="mt-2 w-full flex items-center justify-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 disabled:opacity-50 text-red-400 border border-red-500/30 px-2 py-1.5 rounded-sm text-[9px] font-bold uppercase tracking-wider transition-colors"
        >
          {isRevoking ? (
            <>
              <Loader2 size={11} className="animate-spin" /> Revogando...
            </>
          ) : (
            <>
              <Trash2 size={11} /> Revogar Política
            </>
          )}
        </button>
      </div>
    </div>
  )
}