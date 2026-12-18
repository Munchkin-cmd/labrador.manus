'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/database'
import { ArrowLeft, Plus, FileText, CheckCircle2, Image as ImageIcon } from 'lucide-react'

type CountryRow = Database['public']['Tables']['countries']['Row']
type PolicyRow = Database['public']['Tables']['policies']['Row']

type CountryBannerInfo = Pick<CountryRow, 'id' | 'name' | 'banner_urls'>

export default function CountryPoliticaPage() {
  const router = useRouter()
  const params = useParams()
  const { country: myCountry } = useAuthStore()

  // Aceita [id] ou [slug] na rota, sem quebrar se vier undefined
  const rawParam = (params?.id ?? params?.slug) as string | undefined

  const [countryData, setCountryData] = useState<CountryBannerInfo | null>(null)
  const [policies, setPolicies] = useState<PolicyRow[]>([])
  const [loading, setLoading] = useState(true)

  const isMyCountry = Boolean(
    myCountry?.id && countryData?.id && Number(myCountry.id) === Number(countryData.id)
  )

  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      if (!rawParam) {
        setLoading(false)
        return
      }

      setLoading(true)

      try {
        const isNumeric = /^\d+$/.test(rawParam)

        const countryQuery = supabase
          .from('countries')
          .select('id, name, banner_urls')
          .limit(1)

        const { data: cData, error: cError } = isNumeric
          ? await countryQuery.eq('id', Number(rawParam)).maybeSingle()
          : await countryQuery.eq('slug', rawParam).maybeSingle()

        if (cError) {
          console.error('Erro ao buscar país:', cError)
        }

        if (cancelled) return

        if (!cData) {
          setCountryData(null)
          setPolicies([])
          return
        }

        setCountryData(cData)

        const { data: pData, error: pError } = await supabase
          .from('policies')
          .select('*')
          .eq('author_country_id', cData.id)
          .eq('status', 'active')
          .order('created_at', { ascending: false })

        if (pError) {
          console.error('Erro ao buscar políticas:', pError)
        }

        if (cancelled) return
        setPolicies(pData ?? [])
      } catch (err) {
        console.error('Erro inesperado ao carregar políticas:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchData()
    return () => {
      cancelled = true
    }
  }, [rawParam])

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  const bannerUrl = countryData?.banner_urls?.[0]

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* BANNER DO PAÍS */}
        <div className="relative w-full h-48 md:h-64 rounded-sm overflow-hidden border border-[#1B2A44] shadow-lg bg-[#0B1220]">
          {bannerUrl ? (
            <img src={bannerUrl} alt="Banner" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <ImageIcon size={48} className="text-white/10" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/60 to-transparent" />

          <div className="absolute top-2.5 left-2.5 z-20">
            <button
              onClick={() => router.back()}
              className="bg-black/60 hover:bg-black/90 text-white p-2 rounded-sm backdrop-blur-md border border-[#1B2A44] transition-all"
              aria-label="Voltar"
            >
              <ArrowLeft size={16} />
            </button>
          </div>

          <div className="absolute bottom-0 inset-x-0 p-3 md:p-4 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl md:text-2xl font-black text-white uppercase tracking-wider drop-shadow-lg truncate">
                Políticas Nacionais
              </h1>
              <p className="text-primary/80 font-mono text-[11px] md:text-xs mt-1 uppercase tracking-widest font-bold truncate">
                {countryData?.name || 'País não encontrado'}
              </p>
            </div>

            {isMyCountry && (
              <Link
                href="/game/politica/create"
                className="bg-primary hover:bg-primary-dark text-[#05202E] font-black px-3 py-2 rounded-sm transition-colors flex items-center gap-1.5 shadow-[0_0_10px_rgba(56,189,248,0.25)] shrink-0 text-[10px] uppercase tracking-wider"
              >
                <Plus size={14} /> Criar Nova Política
              </Link>
            )}
          </div>
        </div>

        {/* LISTA DE POLÍTICAS */}
        {policies.length === 0 ? (
          <div className="rounded-sm border border-[#1B2A44] bg-[#0B1220] p-6 text-center shadow-lg">
            <FileText size={40} className="mx-auto mb-2 text-white/20" />
            <p className="text-[11px] font-mono uppercase tracking-widest text-white/40">
              Este país não possui políticas ativas.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {policies.map(policy => (
              <div
                key={policy.id}
                className="bg-[#0B1220] border border-[#1B2A44] rounded-sm overflow-hidden shadow-lg group"
              >
                <div className="h-32 bg-black/50 relative overflow-hidden">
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
                <div className="p-2.5">
                  <h3 className="text-white font-bold text-[13px] leading-tight mb-1">{policy.title}</h3>
                  <p className="text-white/60 text-[11px] line-clamp-3 leading-relaxed">
                    {policy.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>
    </div>
  )
}