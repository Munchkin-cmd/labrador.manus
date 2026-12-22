'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { useCountry } from '@/hooks/useCountry'
import { supabase } from '@/lib/supabase/client'
import { formatMoney, formatNumber, formatPopulation } from '@/utils/format'
import type { Database } from '@/lib/database'

import {
  Map, Flag, Landmark, Users, Coins, TrendingUp, TrendingDown,
  ChevronDown, ChevronUp, Building2, BookOpen, ShieldAlert,
  Handshake, Ban, Scale, Camera, Loader2, Crown, Music, Swords,
  Languages, Quote, FileText, Activity, Sparkles
} from 'lucide-react'

type CountryRow = Database['public']['Tables']['countries']['Row']
type EconomyRow = Database['public']['Tables']['economy']['Row']
type RegionRow  = Database['public']['Tables']['regions']['Row']

const REGION_IMAGE_BUCKET = 'region-coats'
const BIO_WORD_LIMIT = 100
const BIO_COLLAPSED_WORDS = 35

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

function truncateWords(text: string, limit: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length <= limit) return text
  return words.slice(0, limit).join(' ') + '…'
}

// ✅ FIX: normalização de relação — status é fonte de verdade,
// score só como fallback (thresholds corrigidos: 80+ = ally).
// Mesma lógica usada no filtro do mapa e no ranking.
type RelationStatus = 'ally' | 'friend' | 'neutral' | 'enemy'

function normalizeRelation(status: string | null, score: number): RelationStatus {
  const s = (status ?? '').toLowerCase().trim()
  if (s === 'ally' || s === 'alliance' || s === 'aliado' || s === 'alianca' || s === 'aliança') return 'ally'
  if (s === 'friend' || s === 'amigo') return 'friend'
  if (s === 'enemy' || s === 'hostile' || s === 'war' || s === 'inimigo' || s === 'guerra') return 'enemy'
  if (s === 'neutral' || s === 'neutro') return 'neutral'
  if (score >= 80) return 'ally'
  if (score >= 50) return 'friend'
  if (score <= -50) return 'enemy'
  return 'neutral'
}

export default function StatePage() {
  const { data, economy, profile, loading: loadingC, refetch: refetchCountry } = useCountry()

  const [expandedRegions, setExpandedRegions] = useState(false)
  const [bioExpanded, setBioExpanded] = useState(false)

  const currentRegime = (data as any)?.regime || 'Não definido'
  const isDemocracy = currentRegime.toLowerCase().includes('democr')
  const isAuthoritarian = currentRegime.toLowerCase().includes('autorit')

  useEffect(() => { refetchCountry() }, [refetchCountry])

  // ─── BANNER ─────────────────────────────────────────────
  const [bannerIndex, setBannerIndex] = useState(0)
  const [prevBannerIndex, setPrevBannerIndex] = useState<number | null>(null)
  const bannerImages = profile?.banner_urls || []
  const hasBanner = bannerImages.length > 0
  const bannerContainerRef = useRef<HTMLDivElement>(null)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)

  const stopTimer = useCallback(() => {
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null }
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

  useEffect(() => { startTimer(); return () => stopTimer() }, [startTimer, stopTimer])
  useEffect(() => {
    if (prevBannerIndex === null) return
    const t = setTimeout(() => setPrevBannerIndex(null), 1000)
    return () => clearTimeout(t)
  }, [prevBannerIndex])

  const goToSlide = (index: number) => {
    setPrevBannerIndex(bannerIndex)
    setBannerIndex(index)
    stopTimer(); startTimer()
  }

  const handleBannerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!bannerContainerRef.current || bannerImages.length <= 1) return
    const rect = bannerContainerRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const nextIndex = x < rect.width / 2
      ? (bannerIndex - 1 + bannerImages.length) % bannerImages.length
      : (bannerIndex + 1) % bannerImages.length
    goToSlide(nextIndex)
  }

  // ─── DIPLOMACIA ─────────────────────────────────────────
  const [allies, setAllies] = useState<any[]>([])
  const [enemies, setEnemies] = useState<any[]>([])
  // ✅ FIX: bloco único de sanções (schema é mútuo — sanctions_active é 1 bool por par)
  const [sanctioned, setSanctioned] = useState<any[]>([])
  const [warStats, setWarStats] = useState({ wins: 0, losses: 0 })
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
            country_a:countries!diplomacy_country_a_id_fkey(id, name, flag_url, slug),
            country_b:countries!diplomacy_country_b_id_fkey(id, name, flag_url, slug)
          `)
          .or(`country_a_id.eq.${currentId},country_b_id.eq.${currentId}`)

        if (diploData && diploData.length > 0) {
          const alliedList: any[] = []
          const sanctionedList: any[] = []

          diploData.forEach((rel: any) => {
            const isCountryA = Number(rel.country_a_id) === Number(currentId)
            const otherCountry = isCountryA ? rel.country_b : rel.country_a
            if (!otherCountry) return

            // ✅ FIX: normalizeRelation (status-first, thresholds corretos)
            const relStatus = normalizeRelation(rel.status, Number(rel.relation_score ?? 0))
            if (relStatus === 'ally') alliedList.push(otherCountry)

            // ✅ FIX: sanção é mútua por design (um booleano por par).
            // Não separa "apliquei" vs "recebi" — mostra num bloco só.
            if (rel.sanctions_active) sanctionedList.push(otherCountry)
          })

          setAllies(alliedList)
          setSanctioned(sanctionedList)
        }

        const { data: activeWars } = await supabase
          .from('wars')
          .select('attacker_id, defender_id')
          .or(`attacker_id.eq.${currentId},defender_id.eq.${currentId}`)
          .eq('status', 'active')

        if (activeWars && activeWars.length > 0) {
          const enemyIds = activeWars.map(w =>
            Number(w.attacker_id) === Number(currentId) ? w.defender_id : w.attacker_id
          )
          const { data: enemyCountries } = await supabase
            .from('countries')
            .select('id, name, flag_url, slug')
            .in('id', enemyIds)
          setEnemies(enemyCountries || [])
        } else {
          setEnemies([])
        }

        const { data: endedWars } = await supabase
          .from('wars')
          .select('winner_id')
          .or(`attacker_id.eq.${currentId},defender_id.eq.${currentId}`)
          .in('status', ['ended', 'peace'])

        let wins = 0, losses = 0
        endedWars?.forEach(w => {
          if (Number(w.winner_id) === Number(currentId)) wins++
          else if (w.winner_id !== null) losses++
        })
        setWarStats({ wins, losses })
      } catch (err) {
        console.error('Erro ao buscar diplomacia:', err)
      } finally {
        setLoadingDiplomacy(false)
      }
    }
    fetchDiplomacy()
  }, [data?.id])

  // ─── REGIÕES ────────────────────────────────────────────
  const [regions, setRegions] = useState<RegionRow[]>([])
  const [buildingsCount, setBuildingsCount] = useState<Record<string, number>>({})

  useEffect(() => {
    async function fetchRegions() {
      if (!data?.id) return
      const currentCountryId = data.id

      const { data: regionsData, error: regionsError } = await supabase
        .from('regions').select('*').eq('country_id', currentCountryId)
      if (regionsError) return

      if (regionsData && regionsData.length > 0) {
        setRegions(regionsData as RegionRow[])
        const regionIds = regionsData.map((r: any) => r.id)
        if (regionIds.length > 0) {
          // ✅ FIX: seleciona is_built e filtra prédios prontos
          // (antes contava em obra também e inflava o total)
          const { data: buildingsData } = await supabase
            .from('buildings')
            .select('region_id, quantity, is_built')
            .in('region_id', regionIds)
          if (buildingsData) {
            const count: Record<string, number> = {}
            buildingsData.forEach((b: any) => {
              if (b.is_built !== true) return
              count[b.region_id] = (count[b.region_id] || 0) + (b.quantity || 1)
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
    if (!file.type.startsWith('image/')) { alert('Selecione um arquivo de imagem.'); return }
    if (file.size > 5 * 1024 * 1024) { alert('Imagem muito grande. Máx 5MB.'); return }

    setUploadingRegionId(regionId)
    try {
      const fileExt = file.name.split('.').pop() || 'jpg'
      const fileName = `region_${regionId}_${Date.now()}.${fileExt}`
      const filePath = `${regionId}/${fileName}`

      const { error: uploadError } = await supabase.storage
        .from(REGION_IMAGE_BUCKET).upload(filePath, file, { cacheControl: '3600', upsert: true })
      if (uploadError) throw uploadError

      const { data: urlData } = supabase.storage.from(REGION_IMAGE_BUCKET).getPublicUrl(filePath)
      const publicUrl = urlData.publicUrl

      const { error: updateError } = await supabase
        .from('regions').update({ image_url: publicUrl }).eq('id', regionId)
      if (updateError) throw updateError

      setRegions(prev => prev.map(r => (r.id === regionId ? { ...r, image_url: publicUrl } : r)))
    } catch (err) {
      console.error('Erro no upload da região:', err)
      alert(err instanceof Error ? err.message : 'Erro ao enviar imagem.')
    } finally {
      setUploadingRegionId(null)
      if (regionFileInputs.current[regionId]) regionFileInputs.current[regionId]!.value = ''
    }
  }

  // ─── BIOGRAFIA ──────────────────────────────────────────
  const biography = ((data as any)?.biography as string | null) || ''
  const bioWords = useMemo(() => countWords(biography), [biography])
  const bioCollapsedText = useMemo(() => truncateWords(biography, BIO_COLLAPSED_WORDS), [biography])
  const bioExpandedText = useMemo(() => truncateWords(biography, BIO_WORD_LIMIT), [biography])
  const bioCanCollapse = bioWords > BIO_COLLAPSED_WORDS

  if (loadingC) return <PageLoading />

  if (!data || !economy) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <p className="text-white/60 text-sm font-mono uppercase tracking-widest">DADOS DO PAÍS INDISPONÍVEIS.</p>
        <button onClick={() => window.location.reload()} className="mt-4 btn-primary text-sm py-2 px-4">Recarregar</button>
      </div>
    )
  }

  const country = data as unknown as CountryRow
  const econ = economy as unknown as EconomyRow

  const totalPop = regions.reduce((acc, r) => acc + (Number(r.population) || 0), 0)
  const totalBuildings = Object.values(buildingsCount).reduce((a, b) => a + b, 0)
  // ✅ FIX: habitantes = só população das regiões (não soma prédios).
  // Antes: totalHabitantes = totalPop + totalBuildings → 3.000 + 37 = 3.037.
  const totalHabitantes = totalPop
  const avgInfra = regions.length > 0 ? ((totalBuildings * 10) / regions.length).toFixed(2) : '0.00'
  const isPowered = Number(econ.energy || 0) > 0

  return (
    <div className="flex flex-col w-full pb-12 pt-68">

      {/* BANNER */}
      <div
        ref={bannerContainerRef}
        onClick={handleBannerClick}
        className={`relative w-full h-[300px] md:h-[400px] overflow-hidden group shadow-2xl bg-black ${hasBanner && bannerImages.length > 1 ? 'cursor-pointer' : ''}`}
      >
        {hasBanner ? (
          <>
            {prevBannerIndex !== null && (
              <img key={`prev-${prevBannerIndex}`} src={bannerImages[prevBannerIndex]} alt="" aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover object-center" />
            )}
            <img key={`cur-${bannerIndex}`} src={bannerImages[bannerIndex]} alt="Banner do país"
              className="absolute inset-0 w-full h-full object-cover object-center animate-banner-fade" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#05070D] via-[#05070D]/40 to-transparent pointer-events-none" />
            <div className="absolute inset-0 flex items-end pb-8 z-10 pointer-events-none">
              <div className="w-full max-w-[960px] mx-auto px-2 md:px-3 flex items-end gap-3 md:gap-5">
                <div className="w-20 h-14 md:w-32 md:h-20 rounded-sm border-2 border-white/20 shadow-2xl overflow-hidden shrink-0 bg-black/50">
                  {profile?.flag_url ? (
                    <img src={profile.flag_url} alt={country.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center"><Flag size={28} className="text-white/30" /></div>
                  )}
                </div>
                <div className="flex flex-col mb-1">
                  <h1 className="text-2xl md:text-4xl font-black text-white uppercase tracking-wider leading-none drop-shadow-xl">
                    {country.name}
                  </h1>
                  <p className="text-primary font-bold text-[11px] md:text-xs tracking-widest uppercase mt-1.5 drop-shadow-md">
                    Capital: {country.capital}
                  </p>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B1220] text-white/20">
            <Flag size={56} className="mb-2 opacity-50" />
            <span className="text-[11px] font-mono tracking-widest uppercase">Nenhuma foto no banner</span>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3 mt-2">

        {/* BIOGRAFIA (limite 100 palavras, encolhida em 35) */}
        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2 shadow-lg">
          <div className="flex items-center gap-1.5 mb-1">
            <BookOpen size={12} className="text-primary" />
            <h2 className="text-[10px] font-bold text-white uppercase tracking-widest">Sobre a Nação</h2>
            {biography && (
              <span className="ml-auto text-[9px] font-mono text-white/30">
                {bioWords} {bioWords === 1 ? 'palavra' : 'palavras'}
              </span>
            )}
          </div>
          <p className="text-white/70 text-[10px] leading-tight whitespace-pre-wrap font-mono">
            {biography
              ? (bioExpanded ? bioExpandedText : bioCollapsedText)
              : 'Nenhuma biografia foi escrita. Vá em Configurações para contar a história e as tradições do seu país ao mundo.'}
          </p>
          {bioCanCollapse && (
            <button
              type="button"
              onClick={() => setBioExpanded(v => !v)}
              className="mt-1 flex items-center gap-1 text-primary text-[9px] font-bold uppercase tracking-widest hover:text-primary-light transition-colors"
            >
              {bioExpanded ? 'Ver menos' : 'Ver mais'}
              {bioExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </button>
          )}
        </div>

        {/* PARLAMENTO */}
        <Link
          href="/game/parlamento"
          className="flex items-center justify-between bg-[#0B1220] border border-[#1B2A44] hover:border-primary/60 hover:bg-white/5 transition-all rounded-sm p-2 shadow-lg group"
        >
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-sm bg-primary/10 flex items-center justify-center text-primary border border-primary/20 group-hover:scale-105 transition-transform shrink-0">
              <Landmark size={16} />
            </div>
            <div className="flex flex-col text-left">
              <span className="text-white font-bold text-xs uppercase tracking-wider">Parlamento Nacional</span>
              <span className="text-white/50 text-[9px] font-mono uppercase tracking-widest">Leis, construções e eleições</span>
            </div>
          </div>
          <ChevronDown size={15} className="text-white/30 -rotate-90 group-hover:text-primary transition-colors group-hover:translate-x-1 shrink-0" />
        </Link>

        {/* GRID 2 COLUNAS (7 / 5) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 md:gap-3 items-start">

          {/* COLUNA ESQUERDA (7) */}
          <div className="lg:col-span-7 flex flex-col gap-2">

            {/* DOMÉSTICO */}
            <Section title={<span className="flex items-center gap-1.5"><Landmark size={13} /> DOMÉSTICO</span>}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
                <div className="flex flex-col">
                  <DomesticRow
                    label="Regime"
                    value={currentRegime}
                    icon={isAuthoritarian
                      ? <Crown size={13} className="text-white/40" />
                      : isDemocracy
                        ? <Scale size={13} className="text-white/40" />
                        : <Landmark size={13} className="text-white/40" />}
                  />
                  <DomesticRow label="Estrutura" value={country.state_structure || 'República'} icon={<Landmark size={13} className="text-white/40" />} />
                  <DomesticRow label="Idioma" value={country.language || 'Inglês'} icon={<Languages size={13} className="text-white/40" />} />
                  <DomesticRow label="Governabilidade" value={`${country.governability ?? 0}%`} icon={<Activity size={13} className="text-white/40" />} />
                </div>
                <div className="flex flex-col">
                  <DomesticRow label="Lema" value={country.motto || 'Nenhum'} icon={<Quote size={13} className="text-white/40" />} />
                  <DomesticRow label="Religião" value={country.religion || 'Nenhuma'} icon={<Sparkles size={13} className="text-white/40" />} />
                  <DomesticRow label="Política Doméstica" value={country.domestic_policy || 'Não definida'} icon={<FileText size={13} className="text-white/40" />} />
                  <DomesticRow label="Políticas Sociais" value={country.social_policies || 'Não definidas'} icon={<BookOpen size={13} className="text-white/40" />} />
                  <DomesticRow label="Política de Guerra" value={country.war_policy || 'Não definida'} icon={<Swords size={13} className="text-white/40" />} />
                </div>
              </div>
            </Section>

            {/* ECONOMIA */}
            <Section title={<span className="flex items-center gap-1.5"><Coins size={13} /> ECONOMIA</span>}>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-1.5">
                <StatCard label="Dinheiro" value={formatMoney(Number(econ.money || 0))} icon={<Coins size={15} />} />
                <StatCard label="Habitantes" value={formatPopulation(totalHabitantes)} icon={<Users size={15} />} />
                <StatCard label="Prédios" value={formatNumber(totalBuildings)} icon={<Building2 size={15} />} />
                <StatCard label="Receitas" value={formatMoney(Number(econ.revenue || 0))} icon={<TrendingUp size={15} />} />
                <StatCard label="Despesas" value={formatMoney(Number(econ.expenses || 0))} icon={<TrendingDown size={15} />} />
                <StatCard label="Inflação" value={`${Number(econ.inflation || 0).toFixed(1)}%`} icon={<TrendingDown size={15} className="text-yellow-400" />} />
              </div>
            </Section>

            {/* SITUAÇÃO DIPLOMÁTICA */}
            <Section title={<span className="flex items-center gap-1.5"><Scale size={13} /> SITUAÇÃO DIPLOMÁTICA</span>}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DiplomacyBlock
                  label="Aliados" icon={<Handshake size={12} className="text-primary" />}
                  loading={loadingDiplomacy} items={allies} empty="Nenhum aliado."
                  itemClass="bg-[#101A2E] border border-[#1B2A44] hover:border-primary/50 hover:bg-primary/10"
                  textClass="text-white/80 group-hover:text-primary"
                />
                <DiplomacyBlock
                  label="Inimigos" icon={<Swords size={12} className="text-red-400" />}
                  loading={loadingDiplomacy} items={enemies} empty="Nenhum inimigo."
                  itemClass="bg-red-500/10 border border-red-500/20 hover:border-red-500/50 hover:bg-red-500/20"
                  textClass="text-red-400"
                />
                {/* ✅ FIX: bloco único "Sancionado" (sanção é mútua por design) */}
                <DiplomacyBlock
                  label="Sancionado" icon={<Ban size={12} className="text-yellow-400" />}
                  loading={loadingDiplomacy} items={sanctioned} empty="Nenhuma sanção."
                  itemClass="bg-yellow-500/10 border border-yellow-500/20 hover:border-yellow-500/50 hover:bg-yellow-500/20"
                  textClass="text-yellow-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 mt-3">
                <div className="bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2.5 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-sm bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                    <Swords size={14} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-white font-black font-mono text-base leading-none">{warStats.wins}</span>
                    <span className="text-white/40 text-[9px] font-mono uppercase tracking-widest mt-0.5">Vencidas</span>
                  </div>
                </div>
                <div className="bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2.5 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-sm bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 shrink-0">
                    <Swords size={14} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-white font-black font-mono text-base leading-none">{warStats.losses}</span>
                    <span className="text-white/40 text-[9px] font-mono uppercase tracking-widest mt-0.5">Perdidas</span>
                  </div>
                </div>
              </div>
            </Section>
          </div>

          {/* COLUNA DIREITA (5) — CHEFE DE ESTADO + REGIÕES */}
          <div className="lg:col-span-5 flex flex-col gap-2">

            {/* CHEFE DE ESTADO + HINO */}
            <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm overflow-hidden shadow-lg flex flex-col items-center p-4 text-center">
              <h3 className="text-[11px] font-bold text-white/50 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                <Crown size={14} className="text-primary" /> CHEFE DE ESTADO
              </h3>

              <div className="w-36 h-44 rounded-sm overflow-hidden border border-[#1B2A44] bg-black/50 mb-2.5 relative shadow-inner">
                {country.leader_url ? (
                  <img src={country.leader_url} alt="Líder" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/20">
                    <Crown size={40} />
                  </div>
                )}
              </div>

              <p className="text-white font-bold text-base">{country.leader_name || 'Sem Líder'}</p>
              <p className="text-primary text-[10px] uppercase font-bold tracking-widest mb-3">{country.leader_title}</p>

              <div className="w-full bg-black/40 border border-[#1B2A44] rounded-sm p-2.5 text-left">
                <div className="flex items-center gap-2 text-white/70 mb-1.5">
                  <Music size={13} className="text-primary" />
                  <span className="text-[10px] font-bold uppercase tracking-widest">HINO NACIONAL</span>
                </div>

                {country.anthem_audio_url ? (
                  <div className="flex flex-col gap-1.5">
                    <p className="text-white text-[11px] font-bold truncate">{country.anthem_name || 'Hino Oficial'}</p>
                    <audio src={country.anthem_audio_url} className="w-full h-8" controls />
                  </div>
                ) : (
                  <p className="text-[10px] text-white/30 italic">Nenhum áudio registrado.</p>
                )}
              </div>
            </div>

            {/* REGIÕES */}
            <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm overflow-hidden shadow-lg">
              <div className="px-3 py-2 flex items-center justify-between border-b border-[#1B2A44]">
                <div className="flex items-center gap-1.5">
                  <Landmark size={13} className="text-primary" />
                  <h2 className="text-[11px] font-bold text-white uppercase tracking-widest">REGIÕES [{regions.length}]</h2>
                </div>
                {regions.length > 1 && (
                  <button onClick={() => setExpandedRegions(!expandedRegions)} className="text-white/50 hover:text-white transition-colors">
                    {expandedRegions ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                )}
              </div>

              <div className="flex flex-col">
                {regions.length === 0 ? (
                  <p className="text-white/30 text-[11px] font-mono text-center py-3 uppercase">NENHUMA REGIÃO CADASTRADA</p>
                ) : (
                  <>
                    {(expandedRegions ? regions : regions.slice(0, 3)).map((region) => {
                      const terrainString = `${region.biome || 'Desconhecido'} / ${region.relief || 'Desconhecido'}${region.is_coast ? ' (Anfíbio)' : ''}`
                      const isUploading = uploadingRegionId === region.id

                      return (
                        <div key={region.id} className="flex border-b border-[#1B2A44] last:border-0 group hover:bg-white/5 transition-colors">
                          <div className="w-1/2 p-2.5 border-r border-[#1B2A44] flex flex-col justify-center">
                            <Link href={`/game/regiao/${region.id}`}
                              className="text-primary-light font-bold text-xs hover:underline block mb-1 truncate">
                              {region.name}
                            </Link>
                            <p className="text-white/70 text-[9px] font-mono">Habitantes: {formatNumber(region.population || 0)}</p>
                            <p className="text-white/70 text-[9px] font-mono">Infra: {avgInfra}</p>
                            <p className="text-white/70 text-[9px] font-mono">Energia: <span className={isPowered ? 'text-primary' : 'text-red-400'}>{isPowered ? 'Sim' : 'Não'}</span></p>
                            <p className="text-[9px] font-mono text-primary/80 uppercase mt-1 truncate" title={terrainString}>{terrainString}</p>
                          </div>

                          <div className="w-1/2 bg-black/50 relative overflow-hidden min-h-[92px]">
                            <div className="absolute top-1 right-1 z-20 flex gap-1">
                              <button type="button" onClick={() => regionFileInputs.current[region.id]?.click()}
                                disabled={isUploading} title="Alterar imagem da região"
                                className="bg-black/70 hover:bg-primary text-white border border-white/20 rounded-sm p-1 backdrop-blur-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
                                {isUploading ? <Loader2 size={11} className="animate-spin" /> : <Camera size={11} />}
                              </button>
                            </div>
                            <input ref={(el) => { regionFileInputs.current[region.id] = el }}
                              type="file" accept="image/*" className="hidden"
                              onChange={(e) => handleRegionFileChange(region.id, e)} />

                            {region.image_url ? (
                              <img src={region.image_url} alt={region.name}
                                className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-500" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-white/10">
                                <Landmark size={22} />
                              </div>
                            )}

                            {region.coat_of_arms_source_url && (
                              <div className="absolute top-1 left-1 w-7 h-7 rounded-full border border-primary/50 bg-black/80 flex items-center justify-center overflow-hidden shadow-lg p-0.5 z-10">
                                <img src={region.coat_of_arms_source_url} alt="Brasão" className="w-full h-full object-contain drop-shadow-md" />
                              </div>
                            )}

                            {isUploading && (
                              <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-10">
                                <Loader2 size={20} className="text-primary animate-spin" />
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}

                    {!expandedRegions && regions.length > 3 && (
                      <button onClick={() => setExpandedRegions(true)}
                        className="text-primary text-[10px] font-bold uppercase tracking-widest py-1.5 hover:text-primary-light transition-colors flex items-center justify-center gap-1 border-t border-[#1B2A44]">
                        Ver todas ({regions.length}) <ChevronDown size={12} />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  )
}

// ─── AUXILIARES ──────────────────────────────────────────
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

function DomesticRow({ label, value, icon }: { label: string, value: string, icon?: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center py-1.5 px-0.5 border-b border-[#1B2A44] last:border-b-0">
      <span className="text-white/50 text-[11px] font-mono tracking-wider">{label}:</span>
      <span className="text-white font-bold text-[11px] flex items-center gap-1.5 text-right">
        {value} {icon}
      </span>
    </div>
  )
}

function StatCard({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 flex flex-col gap-0.5">
      <div className="flex items-center gap-1.5">
        {icon && <span className="text-primary/70">{icon}</span>}
        <span className="text-white font-bold font-mono text-xs">{value}</span>
      </div>
      <span className="text-white/40 text-[9px] font-mono tracking-widest uppercase">{label}</span>
    </div>
  )
}

function DiplomacyBlock({
  label, icon, loading, items, empty, itemClass, textClass
}: {
  label: string
  icon: React.ReactNode
  loading: boolean
  items: any[]
  empty: string
  itemClass: string
  textClass: string
}) {
  return (
    <div className="flex flex-col">
      <p className="text-white/50 text-[10px] font-mono uppercase tracking-widest mb-1 flex items-center gap-1.5 border-b border-white/10 pb-1">
        {icon} {label}
      </p>
      {loading ? (
        <div className="h-7 animate-pulse bg-white/5 rounded-sm" />
      ) : items.length === 0 ? (
        <p className="text-white/30 text-[10px] font-mono italic mt-0.5">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {items.map((c) => (
            <Link key={c.id} href={`/game/pais/${c.slug || c.id}`}
              className={`flex items-center gap-1 rounded-sm px-1.5 py-0.5 transition-colors group ${itemClass}`}>
              {c.flag_url ? (
                <img src={c.flag_url} alt={c.name} className="w-3.5 h-2.5 object-cover rounded-[1px] shrink-0" />
              ) : (
                <Flag size={11} className="text-white/40 shrink-0" />
              )}
              <span className={`text-[10px] font-bold uppercase truncate max-w-[80px] ${textClass}`}>{c.name}</span>
            </Link>
          ))}
        </div>
      )}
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