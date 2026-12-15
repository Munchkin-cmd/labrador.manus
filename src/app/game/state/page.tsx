'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import { useCountry } from '@/hooks/useCountry'
import { supabase } from '@/lib/supabase/client'
import { formatMoney, formatNumber, formatPopulation } from '@/utils/format'

import {
  Map,
  Flag,
  Landmark,
  Users,
  Coins,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  ChevronUp,
  Building2,
  BookOpen,
  ShieldAlert,
  Handshake,
  Ban,
  Scale,
  Camera,
  Loader2,
  X
} from 'lucide-react'

const REGION_IMAGE_BUCKET = 'region-coats'

export default function StatePage() {
  const { data, economy, profile, loading: loadingC, refetch: refetchCountry } = useCountry()

  const [expandedRegions, setExpandedRegions] = useState(false)

  const currentRegime = (data as any)?.regime || 'Não definido'
  const isDemocracy = currentRegime.toLowerCase().includes('democr')
  const isAuthoritarian = currentRegime.toLowerCase().includes('autorit')

  useEffect(() => {
    refetchCountry()
  }, [refetchCountry])

  // ─── BANNER CROSS-FADE ──────────────────────────────────
  const [bannerIndex, setBannerIndex] = useState(0)
  const [prevBannerIndex, setPrevBannerIndex] = useState<number | null>(null)
  const bannerImages = profile?.banner_urls || []
  const hasBanner = bannerImages.length > 0
  const bannerContainerRef = useRef<HTMLDivElement>(null)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)

  const stopTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const startTimer = useCallback(() => {
    stopTimer()
    if (hasBanner && bannerImages.length > 1) {
      intervalRef.current = setInterval(() => {
        setBannerIndex(prev => {
          const next = (prev + 1) % bannerImages.length
          setPrevBannerIndex(prev)
          return next
        })
      }, 4000)
    }
  }, [bannerImages.length, hasBanner, stopTimer])

  useEffect(() => {
    startTimer()
    return () => stopTimer()
  }, [startTimer, stopTimer])

  useEffect(() => {
    if (prevBannerIndex === null) return
    const t = setTimeout(() => setPrevBannerIndex(null), 1000)
    return () => clearTimeout(t)
  }, [prevBannerIndex])

  const goToSlide = (index: number) => {
    setPrevBannerIndex(bannerIndex)
    setBannerIndex(index)
    stopTimer()
    startTimer()
  }

  const handleBannerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!bannerContainerRef.current || bannerImages.length <= 1) return
    const rect = bannerContainerRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const center = rect.width / 2

    const nextIndex = x < center
      ? (bannerIndex - 1 + bannerImages.length) % bannerImages.length
      : (bannerIndex + 1) % bannerImages.length

    goToSlide(nextIndex)
  }

  // ─── DIPLOMACIA ─────────────────────────────────────────
  const [allies, setAllies] = useState<any[]>([])
  const [sanctionsApplied, setSanctionsApplied] = useState<any[]>([])
  const [sanctionsReceived, setSanctionsReceived] = useState<any[]>([])
  const [loadingDiplomacy, setLoadingDiplomacy] = useState(true)

  useEffect(() => {
    async function fetchDiplomacy() {
      if (!data?.id) return
      const currentId = data.id

      try {
        const { data: diploData } = await supabase
          .from('diplomacy')
          .select(`
            country_a_id, country_b_id, status, relation_score, sanctions_active,
            country_a:countries!diplomacy_country_a_id_fkey(id, name, flag_emoji, slug),
            country_b:countries!diplomacy_country_b_id_fkey(id, name, flag_emoji, slug)
          `)
          .or(`country_a_id.eq.${currentId},country_b_id.eq.${currentId}`)

        if (diploData && diploData.length > 0) {
          const alliedList: any[] = []
          const appliedSanctions: any[] = []
          const receivedSanctions: any[] = []

          diploData.forEach((rel: any) => {
            const isCountryA = Number(rel.country_a_id) === Number(currentId)
            const otherCountry = isCountryA ? rel.country_b : rel.country_a
            if (!otherCountry) return

            const status = (rel.status || '').toLowerCase()
            const isAlly = status === 'ally' || status === 'aliado' || status === 'alliance' || rel.relation_score >= 80

            if (isAlly) alliedList.push(otherCountry)

            if (rel.sanctions_active) {
              if (isCountryA) appliedSanctions.push(otherCountry)
              else receivedSanctions.push(otherCountry)
            }
          })

          setAllies(alliedList)
          setSanctionsApplied(appliedSanctions)
          setSanctionsReceived(receivedSanctions)
        }
      } catch (err) {
        console.error('Erro ao buscar diplomacia:', err)
      } finally {
        setLoadingDiplomacy(false)
      }
    }
    fetchDiplomacy()
  }, [data?.id])

  // ─── REGIÕES E ESTATÍSTICAS ──────────────────────────────
  const [regions, setRegions] = useState<any[]>([])
  const [buildingsCount, setBuildingsCount] = useState<Record<string, number>>({})

  useEffect(() => {
    async function fetchRegions() {
      if (!data?.id) return
      const currentCountryId = data.id

      const { data: regionsData, error: regionsError } = await supabase
        .from('regions')
        .select('*')
        .eq('country_id', currentCountryId)

      if (regionsError) return

      if (regionsData && regionsData.length > 0) {
        setRegions(regionsData)
        const regionIds = regionsData.map((r: any) => r.id)

        if (regionIds.length > 0) {
          const { data: buildingsData } = await supabase
            .from('buildings')
            .select('*')
            .in('region_id', regionIds)

          if (buildingsData) {
            const count: Record<string, number> = {}
            buildingsData.forEach((b: any) => {
              const qty = b.quantity || 1
              count[b.region_id] = (count[b.region_id] || 0) + qty
            })
            setBuildingsCount(count)
          }
        }
      } else {
        setRegions([])
      }
    }
    fetchRegions()
  }, [data?.id])

  // ─── UPLOAD DE IMAGEM DA REGIÃO ─────────────────────────
  const [uploadingRegionId, setUploadingRegionId] = useState<string | null>(null)
  const regionFileInputs = useRef<Record<string, HTMLInputElement | null>>({})

  const handleRegionFileChange = async (regionId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // validação básica
    if (!file.type.startsWith('image/')) {
      alert('Selecione um arquivo de imagem.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      alert('Imagem muito grande. Máx 5MB.')
      return
    }

    setUploadingRegionId(regionId)

    try {
      const fileExt = file.name.split('.').pop() || 'jpg'
      const fileName = `region_${regionId}_${Date.now()}.${fileExt}`
      const filePath = `${regionId}/${fileName}`

      const { error: uploadError } = await supabase.storage
        .from(REGION_IMAGE_BUCKET)
        .upload(filePath, file, { cacheControl: '3600', upsert: true })

      if (uploadError) throw uploadError

      const { data: urlData } = supabase.storage
        .from(REGION_IMAGE_BUCKET)
        .getPublicUrl(filePath)

      const publicUrl = urlData.publicUrl

      const { error: updateError } = await supabase
        .from('regions')
        .update({ image_url: publicUrl })
        .eq('id', regionId)

      if (updateError) throw updateError

      setRegions(prev =>
        prev.map(r => (r.id === regionId ? { ...r, image_url: publicUrl } : r))
      )
    } catch (err) {
      console.error('Erro no upload da região:', err)
      alert(err instanceof Error ? err.message : 'Erro ao enviar imagem.')
    } finally {
      setUploadingRegionId(null)
      if (regionFileInputs.current[regionId]) {
        regionFileInputs.current[regionId]!.value = ''
      }
    }
  }

  if (loadingC) return <PageLoading />

  if (!data || !economy) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <p className="text-white/60 text-sm font-mono uppercase tracking-widest">DADOS DO PAÍS INDISPONÍVEIS.</p>
        <button onClick={() => window.location.reload()} className="mt-4 btn-primary text-sm py-2 px-4">
          Recarregar
        </button>
      </div>
    )
  }

  const totalPop = regions.reduce((acc, r) => acc + (Number(r.population) || 0), 0)
  const totalBuildings = Object.values(buildingsCount).reduce((a, b) => a + b, 0)
  const totalHabitantes = totalPop + totalBuildings

  const avgInfra = regions.length > 0 ? ((totalBuildings * 10) / regions.length).toFixed(2) : '0.00'
  const isPowered = Number(economy.energy || 0) > 0

  return (
    <div className="flex flex-col w-full pb-12 pt-68">

      {/* BANNER FULL WIDTH COM CROSS-FADE */}
      <div
        ref={bannerContainerRef}
        onClick={handleBannerClick}
        className={`relative w-full h-[300px] md:h-[400px] overflow-hidden group shadow-2xl bg-black ${hasBanner && bannerImages.length > 1 ? 'cursor-pointer' : ''}`}
      >
        {hasBanner ? (
          <>
            {prevBannerIndex !== null && (
              <img
                key={`prev-${prevBannerIndex}`}
                src={bannerImages[prevBannerIndex]}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
            )}
            <img
              key={`cur-${bannerIndex}`}
              src={bannerImages[bannerIndex]}
              alt="Banner do país"
              className="absolute inset-0 w-full h-full object-cover object-center animate-banner-fade"
            />

            <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-[#0a0f18]/40 to-transparent pointer-events-none" />

            <div className="absolute inset-0 flex items-end pb-8 z-10 pointer-events-none">
              <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 flex items-end gap-4 md:gap-6">
                <div className="w-24 h-16 md:w-36 md:h-24 rounded-sm border-2 border-white/20 shadow-2xl overflow-hidden shrink-0 bg-black/50">
                  {profile?.flag_url ? (
                    <img src={profile.flag_url} alt={data.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center"><Flag size={32} className="text-white/30" /></div>
                  )}
                </div>

                <div className="flex flex-col mb-1">
                  <h1 className="text-3xl md:text-5xl font-black text-white uppercase tracking-wider leading-none drop-shadow-xl">
                    {data.name}
                  </h1>
                  <p className="text-blue-400 font-bold text-xs md:text-sm tracking-widest uppercase mt-2 drop-shadow-md">
                    Capital: {data.capital}
                  </p>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface-card text-white/20">
            <Flag size={64} className="mb-2 opacity-50" />
            <span className="text-xs font-mono tracking-widest uppercase">Nenhuma foto no banner</span>
          </div>
        )}
      </div>

      {/* CONTEÚDO DA PÁGINA */}
      <div className="flex flex-col gap-6 w-full max-w-5xl mx-auto px-4 sm:px-6 mt-6">

        {/* 1. DESCRIÇÃO DA NAÇÃO */}
        <div className="bg-surface-card border border-surface-border rounded-xl p-6 shadow-lg relative group">
          <div className="flex items-center gap-2 mb-3">
            <BookOpen size={18} className="text-primary" />
            <h2 className="text-xs font-bold text-white uppercase tracking-widest">Sobre a Nação</h2>
          </div>
          <p className="text-white/70 text-sm leading-relaxed whitespace-pre-wrap font-mono">
            {(data as any).biography || 'Nenhuma biografia foi escrita. Vá em Configurações para contar a história e as tradições do seu país ao mundo.'}
          </p>
        </div>

        {/* BOTÃO DO PARLAMENTO */}
        <Link
          href="/game/parlamento"
          className="flex items-center justify-between bg-surface-card border border-surface-border hover:border-primary/50 hover:bg-white/5 transition-all rounded-xl p-4 shadow-lg group"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary border border-primary/20 group-hover:scale-110 transition-transform shrink-0">
              <Landmark size={24} />
            </div>
            <div className="flex flex-col text-left">
              <span className="text-white font-bold text-lg uppercase tracking-wider mb-1">Parlamento Nacional</span>
              <span className="text-white/50 text-xs font-mono uppercase tracking-widest">Gerencie leis, construções, demolições e eleições</span>
            </div>
          </div>
          <ChevronDown size={20} className="text-white/30 -rotate-90 group-hover:text-primary transition-colors group-hover:translate-x-1 shrink-0" />
        </Link>

        {/* 2. TABELA DOMÉSTICA */}
        <Section
          title={
            <span className="flex items-center gap-2">
              <Landmark size={16} /> DOMÉSTICO
            </span>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-surface-border -mx-4 sm:-mx-5 -my-4 sm:-my-5">
            <div className="flex flex-col">
              <DomesticRow label="Regime" value={currentRegime} icon={isAuthoritarian ? '👑' : isDemocracy ? '⚖️' : '❓'} />
              <DomesticRow label="Estrutura de Estado" value={(data as any).state_structure || 'República'} icon="🏛️" />
              <DomesticRow label="Política Doméstica" value={(data as any).domestic_policy || 'Não definida'} icon="🏛️" />
            </div>

            <div className="flex flex-col">
              <DomesticRow label="Religião do Estado" value={data.religion || 'Nenhuma'} icon="🕊️" />
              <DomesticRow label="Políticas Sociais" value={(data as any).social_policies || 'Não definidas'} icon="📖" />
              <DomesticRow label="Política de Guerra" value={(data as any).war_policy || 'Não definida'} icon="⚔️" />
            </div>
          </div>
        </Section>

        {/* 3. ESTATÍSTICAS DO PAÍS (sem IDH e sem Poluição) */}
        <Section
          title={
            <span className="flex items-center gap-2">
              <Coins size={16} /> ESTATÍSTICAS DO PAÍS
            </span>
          }
        >
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <StatCard label="Dinheiro" value={formatMoney(Number(economy.money || 0))} icon={<Coins size={18} />} />
            <StatCard label="Habitantes" value={formatPopulation(totalHabitantes)} icon={<Users size={18} />} />
            <StatCard label="Fábricas/Prédios" value={formatNumber(totalBuildings)} icon={<Building2 size={18} />} />

            <StatCard label="Receitas" value={formatMoney(Number(economy.revenue || 0))} icon={<TrendingUp size={18} />} />
            <StatCard label="Despesas" value={formatMoney(Number(economy.expenses || 0))} icon={<TrendingDown size={18} />} />
            <StatCard label="Inflação" value={`${Number((economy as any).inflation || 0).toFixed(1)}%`} icon={<TrendingDown size={18} className="text-yellow-400" />} />
          </div>
        </Section>

        {/* 4. SITUAÇÃO DIPLOMÁTICA */}
        <Section
          title={
            <span className="flex items-center gap-2">
              <Scale size={16} /> SITUAÇÃO DIPLOMÁTICA
            </span>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="flex flex-col">
              <p className="text-white/50 text-[10px] font-mono uppercase tracking-widest mb-2 flex items-center gap-1.5 border-b border-white/10 pb-1">
                <Handshake size={12} className="text-green-400" /> Aliados
              </p>
              {loadingDiplomacy ? (
                <div className="h-10 animate-pulse bg-white/5 rounded" />
              ) : allies.length === 0 ? (
                <p className="text-white/30 text-[10px] font-mono italic mt-1">Nenhum aliado.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {allies.map((ally) => (
                    <Link key={ally.id} href={`/game/pais/${ally.slug || ally.id}`} className="flex items-center gap-1.5 bg-surface-input border border-surface-border hover:border-green-500/50 hover:bg-green-500/10 rounded px-2 py-1 transition-colors group">
                      <span className="text-sm">{ally.flag_emoji || '🌐'}</span>
                      <span className="text-white/80 group-hover:text-green-400 text-[10px] font-bold uppercase truncate max-w-[80px]">{ally.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-col">
              <p className="text-white/50 text-[10px] font-mono uppercase tracking-widest mb-2 flex items-center gap-1.5 border-b border-white/10 pb-1">
                <ShieldAlert size={12} className="text-red-400" /> Sancionado Por
              </p>
              {loadingDiplomacy ? (
                <div className="h-10 animate-pulse bg-white/5 rounded" />
              ) : sanctionsReceived.length === 0 ? (
                <p className="text-white/30 text-[10px] font-mono italic mt-1">Nenhuma sanção.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {sanctionsReceived.map((c) => (
                    <Link key={c.id} href={`/game/pais/${c.slug || c.id}`} className="flex items-center gap-1.5 bg-red-500/10 border border-red-500/20 hover:border-red-500/50 hover:bg-red-500/20 rounded px-2 py-1 transition-colors group">
                      <span className="text-sm">{c.flag_emoji || '🌐'}</span>
                      <span className="text-red-400 text-[10px] font-bold uppercase truncate max-w-[80px]">{c.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-col">
              <p className="text-white/50 text-[10px] font-mono uppercase tracking-widest mb-2 flex items-center gap-1.5 border-b border-white/10 pb-1">
                <Ban size={12} className="text-yellow-400" /> Você Sancionou
              </p>
              {loadingDiplomacy ? (
                <div className="h-10 animate-pulse bg-white/5 rounded" />
              ) : sanctionsApplied.length === 0 ? (
                <p className="text-white/30 text-[10px] font-mono italic mt-1">Nenhuma sanção aplicada.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {sanctionsApplied.map((c) => (
                    <Link key={c.id} href={`/game/pais/${c.slug || c.id}`} className="flex items-center gap-1.5 bg-yellow-500/10 border border-yellow-500/20 hover:border-yellow-500/50 hover:bg-yellow-500/20 rounded px-2 py-1 transition-colors group">
                      <span className="text-sm">{c.flag_emoji || '🌐'}</span>
                      <span className="text-yellow-400 text-[10px] font-bold uppercase truncate max-w-[80px]">{c.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Section>

        {/* 5. CIDADES / REGIÕES */}
        <Section
          title={
            <div className="flex items-center justify-between w-full">
              <span className="flex items-center gap-2">
                <Building2 size={16} /> CIDADES / REGIÕES ({regions.length})
              </span>
              <button
                onClick={() => setExpandedRegions(!expandedRegions)}
                className="text-white/40 hover:text-white transition-colors"
              >
                {expandedRegions ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>
            </div>
          }
        >
          {regions.length === 0 ? (
            <p className="text-white/30 text-xs font-mono text-center py-4 uppercase">NENHUMA REGIÃO CADASTRADA</p>
          ) : (
            <div className="flex flex-col gap-4">
              {regions.slice(0, expandedRegions ? undefined : 3).map((region: any) => {
                const biome = region.biome || 'Desconhecido'
                const relief = region.relief || 'Desconhecido'
                const coast = region.is_coast ? ' (Anfíbio)' : ''
                const terrainString = `${biome} / ${relief}${coast}`
                const isUploading = uploadingRegionId === region.id

                return (
                  <div key={region.id} className="group flex flex-col sm:flex-row border border-surface-border rounded-lg overflow-hidden bg-surface-input hover:border-primary/50 transition-colors">

                    <div className="p-4 sm:w-1/3 shrink-0 flex flex-col justify-center border-b sm:border-b-0 sm:border-r border-surface-border bg-black/20">
                      <Link
                        href={`/game/regiao/${region.id}`}
                        className="text-primary-light font-bold text-lg mb-2 group-hover:text-primary transition-colors hover:underline"
                      >
                        {region.name}
                      </Link>
                      <div className="text-xs font-mono text-white/60 space-y-1">
                        <p>Pop: <span className="text-white">{formatNumber(region.population || 0)}</span></p>
                        <p>Infra: <span className="text-white">{avgInfra}</span></p>
                        <p>Energia: <span className={isPowered ? 'text-green-400' : 'text-red-400'}>{isPowered ? 'Sim' : 'Não'}</span></p>
                        <p className="text-[10px] uppercase text-primary/80 pt-1 border-t border-white/5 mt-1 truncate" title={terrainString}>
                          {terrainString}
                        </p>
                      </div>
                    </div>

                    <div className="w-full sm:w-2/3 h-32 sm:h-auto overflow-hidden bg-black/50 relative">

                      {/* Overlay de ações (não clicável ao Link porque o card não é Link) */}
                      <div className="absolute top-2 right-2 z-20 flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => regionFileInputs.current[region.id]?.click()}
                          disabled={isUploading}
                          title="Alterar imagem da região"
                          className="bg-black/70 hover:bg-primary text-white border border-white/20 rounded-md p-1.5 backdrop-blur-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          {isUploading
                            ? <Loader2 size={14} className="animate-spin" />
                            : <Camera size={14} />}
                        </button>
                      </div>

                      <input
                        ref={(el) => { regionFileInputs.current[region.id] = el }}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleRegionFileChange(region.id, e)}
                      />

                      {region.image_url ? (
                        <img
                          src={region.image_url}
                          alt={region.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-white/20">
                          <Map size={32} className="mb-1" />
                          <span className="text-[10px] uppercase font-mono tracking-widest">Sem imagem</span>
                        </div>
                      )}

                      {/* Overlay de carregamento */}
                      {isUploading && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-10">
                          <Loader2 size={28} className="text-primary animate-spin" />
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
              {!expandedRegions && regions.length > 3 && (
                <button onClick={() => setExpandedRegions(true)} className="text-primary text-xs font-bold uppercase tracking-widest py-2 hover:text-primary-light transition-colors flex items-center justify-center gap-1">
                  Ver todas as {regions.length} cidades <ChevronDown size={14} />
                </button>
              )}
            </div>
          )}
        </Section>

      </div>
    </div>
  )
}

// ─── COMPONENTES AUXILIARES ──────────────────────────────
function Section({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 mb-2 pl-1 w-full mt-2">
        <div className="w-1 h-4 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)] shrink-0" />
        <div className="text-xs font-bold text-white uppercase tracking-widest flex-1 flex items-center justify-between">
          {title}
        </div>
      </div>
      <div className="bg-surface-card border border-surface-border rounded-lg p-4 sm:p-5 shadow-lg">
        {children}
      </div>
    </div>
  )
}

function DomesticRow({ label, value, icon }: { label: string, value: string, icon?: string }) {
  return (
    <div className="flex justify-between items-center p-3 border-b border-surface-border last:border-b-0 md:border-b">
      <span className="text-white/60 text-xs font-mono tracking-wider">{label}:</span>
      <span className="text-white font-bold text-sm flex items-center gap-2">
        {value} {icon && <span className="text-lg">{icon}</span>}
      </span>
    </div>
  )
}

function StatCard({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="bg-surface-input border border-surface-border rounded-lg p-3 flex flex-col gap-1">
      <div className="flex items-center gap-2">
        {icon && <span className="text-primary/60">{icon}</span>}
        <span className="text-white font-bold font-mono text-sm">{value}</span>
      </div>
      <span className="text-white/40 text-[9px] font-mono tracking-widest uppercase">{label}</span>
    </div>
  )
}

function PageLoading() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  )
}