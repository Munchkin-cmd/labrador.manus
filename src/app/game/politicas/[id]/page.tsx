'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/database'
import {
  ArrowLeft, FileText, CheckCircle2, Image as ImageIcon,
  Building2, Users, Scale, Coins, Globe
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

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export default function CountryPoliticaPage() {
  const router = useRouter()
  const params = useParams()

  const rawId = params?.id
  const param = typeof rawId === 'string' ? rawId : undefined

  const [countryData, setCountryData] = useState<CountryInfo | null>(null)
  const [policies, setPolicies] = useState<PolicyRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      if (!param) {
        setLoading(false)
        return
      }

      setLoading(true)

      try {
        const decoded = safeDecode(param).trim()
        const isNumeric = /^\d+$/.test(decoded)

        let cData: CountryInfo | null = null

        // 1) Por ID numérico
        if (isNumeric) {
          const res = await supabase
            .from('countries')
            .select('id, name, banner_urls')
            .eq('id', Number(decoded))
            .maybeSingle()
          cData = res.data
        }

        // 2) Por slug
        if (!cData) {
          const res = await supabase
            .from('countries')
            .select('id, name, banner_urls')
            .eq('slug', decoded)
            .maybeSingle()
          cData = res.data
        }

        // 3) Por nome
        if (!cData) {
          const res = await supabase
            .from('countries')
            .select('id, name, banner_urls')
            .eq('name', decoded)
            .maybeSingle()
          cData = res.data
        }

        if (cancelled) return

        if (!cData) {
          setCountryData(null)
          setPolicies([])
          return
        }

        setCountryData(cData)

        const { data: pData } = await supabase
          .from('policies')
          .select('*')
          .eq('author_country_id', cData.id)
          .eq('status', 'active')
          .order('created_at', { ascending: false })

        if (cancelled) return
        setPolicies(pData ?? [])
      } catch (err) {
        console.error('Erro ao carregar políticas do país:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchData()
    return () => { cancelled = true }
  }, [param])

  const grouped = useMemo(() => {
    const map = new Map<string, PolicyRow[]>()
    for (const c of CATEGORIES) map.set(c.key, [])
    map.set('outras', [])

    for (const p of policies) {
      const key = matchCategory(p.type)
      const bucket = map.get(key)
      if (bucket) bucket.push(p)
    }

    return map
  }, [policies])

  const others = grouped.get('outras') ?? []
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

        {/* BANNER */}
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
            <h1 className="text-2xl md:text-4xl font-black text-white uppercase tracking-wider drop-shadow-xl">
              {countryData ? `Políticas — ${countryData.name}` : 'Políticas Nacionais'}
            </h1>
            <p className="text-white/75 text-[11px] md:text-xs font-mono italic mt-2 max-w-2xl leading-relaxed">
              {countryData
                ? 'Painel de políticas ativas desta nação. Cada política aprovada no parlamento altera os rumos do país nos eixos de governo, sociedade, lei e ordem, economia e relações internacionais.'
                : 'País não encontrado.'}
            </p>
          </div>
        </div>

        {/* 5 CATEGORIAS + OUTRAS (sem botão de criar) */}
        {countryData && [...CATEGORIES, {
          key: 'outras',
          label: 'Outras',
          description: 'Políticas que não se encaixam nas categorias principais.',
          aliases: [],
          Icon: FileText,
        }].map((cat) => {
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
                    <PolicyCard key={policy.id} policy={policy} />
                  ))}
                </div>
              )}
            </section>
          )
        })}

        {!countryData && (
          <div className="rounded-sm border border-[#1B2A44] bg-[#0B1220] p-6 text-center shadow-lg">
            <p className="text-[11px] font-mono uppercase tracking-widest text-white/40">
              País não encontrado.
            </p>
          </div>
        )}

      </div>
    </div>
  )
}

function PolicyCard({ policy }: { policy: PolicyRow }) {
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
        <p className="text-white/60 text-[11px] line-clamp-4 leading-relaxed">
          {policy.description}
        </p>
      </div>
    </div>
  )
}