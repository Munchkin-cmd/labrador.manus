'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import { ArrowLeft, Plus, FileText, CheckCircle2, Loader2, Image as ImageIcon } from 'lucide-react'

export default function CountryPoliticaPage() {
  const router = useRouter()
  const params = useParams()
  const countryId = params.id as string
  const { country: myCountry } = useAuthStore()
  
  const [countryData, setCountryData] = useState<any>(null)
  const [policies, setPolicies] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const isMyCountry = Number(myCountry?.id) === Number(countryId)

  useEffect(() => {
    async function fetchData() {
      if (!countryId) return
      setLoading(true)
      
      // Puxa o banner do país visitado
      const { data: cData } = await supabase
        .from('countries')
        .select('name, banner_urls')
        .eq('id', Number(countryId))
        .single()
        
      setCountryData(cData)

      // Puxa as políticas do país visitado
      const { data: pData } = await supabase
        .from('policies')
        .select('*')
        .eq('author_country_id', Number(countryId))
        .eq('status', 'active')
        .order('created_at', { ascending: false })

      setPolicies(pData || [])
      setLoading(false)
    }
    fetchData()
  }, [countryId])

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 size={48} className="animate-spin text-primary" /></div>

  const bannerUrl = countryData?.banner_urls?.[0]

  return (
    <div className="flex flex-col w-full pb-12 pt-68 min-h-screen">
      
      <div className="relative w-full h-56 md:h-72 rounded-xl overflow-hidden shadow-2xl max-w-5xl mx-auto px-4">
        {bannerUrl ? (
          <img src={bannerUrl} alt="Banner" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-surface-card flex items-center justify-center"><ImageIcon size={64} className="text-white/10" /></div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-[#0a0f18]/60 to-transparent" />
        
        <div className="absolute top-4 left-4 z-20">
          <button onClick={() => router.back()} className="bg-black/60 hover:bg-black/90 text-white p-2.5 rounded-full backdrop-blur-md border border-white/20 transition-all">
            <ArrowLeft size={20} />
          </button>
        </div>

        <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between">
          <div>
            <h1 className="text-3xl md:text-4xl font-black text-white uppercase tracking-wider drop-shadow-lg">
              Políticas Nacionais
            </h1>
            <p className="text-primary/80 font-mono text-sm mt-1 uppercase tracking-widest font-bold">
              {countryData?.name}
            </p>
          </div>
          
          {/* Botão de criar só aparece se for o próprio país */}
          {isMyCountry && (
            <Link href="/game/politica/create"
              className="bg-primary hover:bg-primary-light text-white font-bold px-4 py-3 rounded-lg transition-colors flex items-center gap-2 shadow-lg shrink-0">
              <Plus size={18} /> Criar Nova Política
            </Link>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto w-full px-4 mt-8">
        {policies.length === 0 ? (
          <div className="text-center py-20 bg-surface-card border border-surface-border rounded-xl">
            <FileText size={48} className="mx-auto text-white/10 mb-4" />
            <p className="text-white/50 font-mono text-sm uppercase">Este país não possui políticas ativas.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {policies.map(policy => (
              <div key={policy.id} className="bg-surface-card border border-surface-border rounded-xl overflow-hidden shadow-lg group">
                <div className="h-40 bg-black/50 relative overflow-hidden">
                  {policy.image_url ? (
                    <img src={policy.image_url} alt={policy.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-white/10"><ImageIcon size={32} /></div>
                  )}
                  <div className="absolute top-2 right-2 bg-green-500/20 text-green-400 border border-green-500/30 px-2 py-1 rounded text-[10px] font-bold uppercase flex items-center gap-1 backdrop-blur-md">
                    <CheckCircle2 size={12} /> Ativa
                  </div>
                </div>
                <div className="p-4">
                  <h3 className="text-white font-bold text-lg leading-tight mb-2">{policy.title}</h3>
                  <p className="text-white/60 text-xs line-clamp-3 leading-relaxed">{policy.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}