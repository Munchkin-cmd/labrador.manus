'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useCountry } from '@/hooks/useCountry'
import { useAuthStore } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import { formatMoney, formatNumber, formatPopulation } from '@/utils/format'
import { useParliament, LawCatalog } from '@/hooks/useParliament'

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
  Zap,
  BookOpen,
  ShieldAlert,
  FileText,
  Pencil,
  X,
  Check,
  Loader2,
  ArrowLeft,
  Info,
  History,
  Scale,
  Vote
} from 'lucide-react'

export default function StatePage() {
  const { country: myCountry } = useAuthStore()
  const { data, economy, profile, loading: loadingC, refetch: refetchCountry } = useCountry()

  const [expandedRegions, setExpandedRegions] = useState(false)

  // ─── HOOK DO PARLAMENTO ─────────────────────────────────
  const { 
    parliament, catalog, proposeLaw, forceLawApproval, runRandomElection, hasCoalitionMajority, refetch, getForceCost
  } = useParliament()

  const [editingCoalition, setEditingCoalition] = useState(false)
  const [editingOpposition, setEditingOpposition] = useState(false)
  const [coalitionName, setCoalitionName] = useState('')
  const [oppositionName, setOppositionName] = useState('')

  const [showLawModal, setShowLawModal] = useState(false)
  const [showLawsHistoryModal, setShowLawsHistoryModal] = useState(false)
  const [showElectionsHistoryModal, setShowElectionsHistoryModal] = useState(false)
  const [selectedLaw, setSelectedLaw] = useState<LawCatalog | null>(null)
  const [proposingLawId, setProposingLawId] = useState<number | null>(null)
  
  const [lawsHistory, setLawsHistory] = useState<any[]>([])
  const [loadingLawsHistory, setLoadingLawsHistory] = useState(false)

  const [electionsHistory, setElectionsHistory] = useState<any[]>([])
  const [loadingElectionsHistory, setLoadingElectionsHistory] = useState(false)
  
  const [lawTarget, setLawTarget] = useState<any>({})
  const [myRegions, setMyRegions] = useState<any[]>([])
  const [enemyRegions, setEnemyRegions] = useState<any[]>([])
  const [allCountries, setAllCountries] = useState<any[]>([])
  const [activeWars, setActiveWars] = useState<any[]>([])
  const [hasSanctions, setHasSanctions] = useState(false)

  // ✅ CORREÇÃO: Não assume Democracia se estiver null
  const currentRegime = (data as any)?.regime || 'Não definido'
  const isDemocracy = currentRegime.toLowerCase().includes('democr')
  const isAuthoritarian = currentRegime.toLowerCase().includes('autorit')

  useEffect(() => {
    refetchCountry()
  }, [refetchCountry])

  // ─── BANNER CARROSSEL ───────────────────────────────────
  const [bannerIndex, setBannerIndex] = useState(0)
  const bannerImages = profile?.banner_urls || []
  const hasBanner = bannerImages.length > 0
  const bannerContainerRef = useRef<HTMLDivElement>(null)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)

  const stopTimer = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }

  const startTimer = () => {
    stopTimer()
    if (hasBanner && bannerImages.length > 1) {
      intervalRef.current = setInterval(() => {
        setBannerIndex(prev => (prev + 1) % bannerImages.length)
      }, 4000)
    }
  }

  useEffect(() => {
    startTimer()
    return () => stopTimer()
  }, [bannerImages.length])

  const goToSlide = (index: number) => {
    setBannerIndex(index)
    stopTimer()
    startTimer()
  }

  const handleBannerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!bannerContainerRef.current || bannerImages.length <= 1) return
    const rect = bannerContainerRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const center = rect.width / 2

    if (x < center) {
      setBannerIndex(prev => (prev - 1 + bannerImages.length) % bannerImages.length)
    } else {
      setBannerIndex(prev => (prev + 1) % bannerImages.length)
    }
    stopTimer()
    startTimer()
  }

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

  // ─── PARLAMENTO: AUX DATA & MODAIS ──────────────────────
  useEffect(() => {
    if (parliament) {
      setCoalitionName((parliament as any).coalition_name || 'Coalizão')
      setOppositionName((parliament as any).opposition_name || 'Oposição')
    }
  }, [parliament])

  useEffect(() => {
    async function fetchAuxData() {
      if (!data?.id || !showLawModal) return
      
      const [regionsRes, countriesRes, warsRes, diploRes] = await Promise.all([
        supabase.from('regions').select('id, name').eq('country_id', data.id),
        supabase.from('countries').select('id, name').neq('id', data.id),
        supabase.from('wars').select('id, status, attacker:countries!wars_attacker_id_fkey(name), defender:countries!wars_defender_id_fkey(name)').eq('status', 'active'),
        supabase.from('diplomacy').select('id').or(`country_a_id.eq.${data.id},country_b_id.eq.${data.id}`).eq('sanctions_active', true)
      ])
      
      setMyRegions(regionsRes.data || [])
      setAllCountries(countriesRes.data || [])
      setActiveWars(warsRes.data || [])
      setHasSanctions((diploRes.data?.length || 0) > 0)
    }
    fetchAuxData()
  }, [showLawModal, data?.id])

  useEffect(() => {
    async function fetchEnemyRegions() {
      if (!lawTarget.countryId) {
        setEnemyRegions([])
        return
      }
      const { data } = await supabase.from('regions').select('id, name').eq('country_id', lawTarget.countryId)
      setEnemyRegions(data || [])
    }
    fetchEnemyRegions()
  }, [lawTarget.countryId])

  // Buscar Histórico de Leis
  useEffect(() => {
    async function fetchLawsHistory() {
      if (!data?.id || !showLawsHistoryModal) return
      setLoadingLawsHistory(true)
      
      const { data: lawsData, error } = await supabase
        .from('laws')
        .select(`
          id, status, forced_approval, votes_for, votes_against, created_at,
          law_catalog:law_catalog_id(name)
        `)
        .eq('country_id', data.id)
        .order('created_at', { ascending: false })
        .limit(30)

      if (error) console.error('Erro ao carregar histórico:', error)
      setLawsHistory(lawsData || [])
      setLoadingLawsHistory(false)
    }
    fetchLawsHistory()
  }, [showLawsHistoryModal, data?.id])

  // Buscar Histórico de Eleições
  useEffect(() => {
    async function fetchElectionsHistory() {
      if (!data?.id || !showElectionsHistoryModal) return
      setLoadingElectionsHistory(true)
      
      const { data: electionsData, error } = await supabase
        .from('parliament_elections')
        .select('*')
        .eq('country_id', data.id)
        .order('held_at', { ascending: false })
        .limit(30)

      if (error) console.error('Erro ao carregar histórico eleitoral:', error)
      setElectionsHistory(electionsData || [])
      setLoadingElectionsHistory(false)
    }
    fetchElectionsHistory()
  }, [showElectionsHistoryModal, data?.id, parliament?.last_election_at])

  async function savePartyName(type: 'coalition' | 'opposition') {
    if (!parliament?.id) return
    const field = type === 'coalition' ? 'coalition_name' : 'opposition_name'
    const value = type === 'coalition' ? coalitionName : oppositionName
    
    await supabase.from('parliament').update({ [field]: value } as any).eq('id', parliament.id)
    refetch()
    if (type === 'coalition') setEditingCoalition(false)
    else setEditingOpposition(false)
  }

  async function handleProposeSubmit() {
    if (!selectedLaw) return
    setProposingLawId(selectedLaw.id)

    if (isAuthoritarian) {
      const res = await forceLawApproval(selectedLaw.id, lawTarget, true)
      if (res.success) {
        setShowLawModal(false); setSelectedLaw(null); setLawTarget({}); alert(`✅ ${res.message}`)
      } else { alert(`❌ ${res.error}`) }
    } else if (isDemocracy) {
      const res = await proposeLaw(selectedLaw.id, lawTarget)
      if (res.success) {
        setShowLawModal(false); setSelectedLaw(null); setLawTarget({}); alert(`✅ ${res.message}`)
      } else if (res.requiresForce) {
        const cost = res.forceCost!
        const confirmForce = confirm(
          `⚠️ A oposição tem maioria!\n\n` +
          `Para forçar a aprovação, você pagará:\n` +
          `💰 R$ ${cost.money.toLocaleString()}\n` +
          `🪙 ${cost.gold} Ouro\n` +
          `🌾 ${cost.food} Comida\n` +
          `🛢️ ${cost.oil} Petróleo\n` +
          `📉 -${cost.governability}% de Governabilidade\n\n` +
          `Deseja continuar?`
        )
        if (confirmForce) {
          const forceRes = await forceLawApproval(selectedLaw.id, lawTarget, false)
          if (forceRes.success) {
            setShowLawModal(false); setSelectedLaw(null); setLawTarget({}); alert(`✅ ${forceRes.message}`)
          } else { alert(`❌ ${forceRes.error}`) }
        }
      } else { alert(`❌ ${res.error}`) }
    } else {
      alert('❌ Seu regime político não está definido. Vá em configurações ou mude via lei.')
    }
    setProposingLawId(null)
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
  const totalPollution = regions.reduce((acc, r) => acc + (Number(r.pollution) || 0), 0)
  
  const avgInfra = regions.length > 0 ? ((Object.values(buildingsCount).reduce((a, b) => a + b, 0) * 10) / regions.length).toFixed(2) : '0.00'
  const isPowered = Number(economy.energy || 0) > 0

  // ─── LÓGICA DE ASSENTOS DO PARLAMENTO ───────────────────
  const totalSeats = Number(parliament?.total_seats) || 100
  const coalitionSeats = Number(parliament?.coalition_seats) || 0
  const oppositionSeats = Number(parliament?.opposition_seats) || 0

  const leftSeatsCount = Math.ceil(totalSeats / 2)
  const rightSeatsCount = Math.floor(totalSeats / 2)

  let seatsRemaining = coalitionSeats
  const leftSeats = Array.from({ length: leftSeatsCount }, () => {
    if (seatsRemaining > 0) { seatsRemaining--; return 'coalition' }
    return 'opposition'
  })
  const rightSeats = Array.from({ length: rightSeatsCount }, () => {
    if (seatsRemaining > 0) { seatsRemaining--; return 'coalition' }
    return 'opposition'
  })

  const currentForceCost = selectedLaw ? getForceCost() : null
  const filteredCatalog = catalog.filter(law => {
    if (law.id === 9 && !hasSanctions) return false
    return true
  })

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      
      {/* BANNER FULL WIDTH */}
      <div
        ref={bannerContainerRef}
        onClick={handleBannerClick}
        className={`relative w-full h-[300px] md:h-[400px] overflow-hidden group shadow-2xl ${hasBanner && bannerImages.length > 1 ? 'cursor-pointer' : ''}`}
      >
        {hasBanner ? (
          <>
            <img
              src={bannerImages[bannerIndex]}
              alt="Banner do país"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-[#0a0f18]/40 to-transparent" />
            
            <div className="absolute inset-0 flex items-end pb-8 z-10">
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

            {bannerImages.length > 1 && (
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5 z-20">
                {bannerImages.map((_: any, idx: number) => (
                  <button
                    key={idx}
                    onClick={e => { e.stopPropagation(); goToSlide(idx) }}
                    className={`h-2 rounded-full transition-all ${idx === bannerIndex ? 'bg-primary w-4' : 'bg-white/30 hover:bg-white/50 w-2'}`}
                  />
                ))}
              </div>
            )}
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
          {!((data as any).biography) && (
            <Link href="/game/configuracoes" className="mt-4 inline-flex items-center gap-1 text-primary text-[10px] font-bold uppercase tracking-wider hover:text-primary-light transition-colors">
              Escrever Biografia <ChevronDown size={12} className="-rotate-90" />
            </Link>
          )}
        </div>

        {/* 2. ESTATÍSTICAS DO PAÍS */}
        <Section
          title={
            <span className="flex items-center gap-2">
              <Coins size={16} /> ESTATÍSTICAS DO PAÍS
            </span>
          }
        >
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Dinheiro" value={formatMoney(Number(economy.money || 0))} icon={<Coins size={18} />} />
            <StatCard label="População" value={formatPopulation(totalPop)} icon={<Users size={18} />} />
            
            <StatCard label="Receitas" value={formatMoney(Number(economy.revenue || 0))} icon={<TrendingUp size={18} />} />
            <StatCard label="Despesas" value={formatMoney(Number(economy.expenses || 0))} icon={<TrendingDown size={18} />} />
            
            <StatCard label="Exportação" value={formatMoney(Number(economy.exports || 0))} icon={<TrendingUp size={18} />} />
            <StatCard label="Importação" value={formatMoney(Number(economy.imports || 0))} icon={<TrendingDown size={18} />} />
            
            <StatCard label="IDH" value={Number((economy as any).idh || 0).toFixed(3)} icon={<TrendingUp size={18} className="text-blue-400" />} />
            <StatCard label="Cresc. Pop." value={`+${Number((economy as any).population_growth || 0).toFixed(1)}%`} icon={<Users size={18} className="text-green-400" />} />
            
            <StatCard label="Poluição" value={`${formatNumber(totalPollution)}`} icon={<Zap size={18} className="text-red-400" />} />
            <StatCard label="Inflação" value={`${Number((economy as any).inflation || 0).toFixed(1)}%`} icon={<TrendingDown size={18} className="text-yellow-400" />} />
          </div>
        </Section>

        {/* 3. TABELA DOMÉSTICA - ✅ AGORA NO MODELO SECTION PADRÃO */}
        <Section
          title={
            <span className="flex items-center gap-2">
              <Landmark size={16} /> DOMÉSTICO
            </span>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-surface-border -mx-4 sm:-mx-5 -my-4 sm:-my-5">
            <div className="flex flex-col">
              <DomesticRow label="Moeda" value={data.currency || 'Dólar'} icon="💵" />
              <DomesticRow label="Regime" value={currentRegime} icon={isAuthoritarian ? '👑' : isDemocracy ? '⚖️' : '❓'} />
              <DomesticRow label="Estrutura de Estado" value={(data as any).state_structure || 'República'} icon="🏛️" />
              <DomesticRow label="Política Doméstica" value={(data as any).domestic_policy || 'Não definida'} icon="🏛️" />
            </div>

            <div className="flex flex-col">
              <DomesticRow label="Religião do Estado" value={data.religion || 'Nenhuma'} icon="🕊️" />
              <DomesticRow label="Políticas Sociais" value={(data as any).social_policies || 'Não definidas'} icon="📖" />
              <DomesticRow label="Animal Nacional" value={(data as any).official_animal || 'Nenhum'} icon="🐾" />
              <DomesticRow label="Política de Guerra" value={(data as any).war_policy || 'Não definida'} icon="⚔️" />
            </div>
          </div>
        </Section>

        {/* 4. PARLAMENTO NACIONAL */}
        <Section
          title={
            <span className="flex items-center gap-2">
              <Landmark size={16} /> PARLAMENTO NACIONAL
            </span>
          }
        >
          <div className="flex flex-col gap-4">
            
            {/* Banner de Regime */}
            <div className={`border p-4 rounded-xl flex items-center justify-between ${
              isDemocracy ? 'bg-blue-500/10 border-blue-500/30 text-blue-400' : isAuthoritarian ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-surface-input border-surface-border text-white/60'
            }`}>
              <div className="flex items-center gap-3">
                {isDemocracy ? <Scale size={24} /> : isAuthoritarian ? <ShieldAlert size={24} /> : <Info size={24} />}
                <div>
                  <p className="font-bold text-sm uppercase tracking-widest">
                    {isDemocracy ? 'Regime Democrático' : isAuthoritarian ? 'Regime Autoritário' : 'Regime Não Definido'}
                  </p>
                  <p className="text-xs opacity-80 mt-0.5">
                    {isDemocracy
                      ? 'Leis são votadas no Parlamento. Podem ser forçadas se rejeitadas.'
                      : isAuthoritarian
                      ? 'Leis são aplicadas imediatamente sem votação.'
                      : 'Defina seu regime no banco ou mude via lei.'}
                  </p>
                </div>
              </div>
            </div>

            {parliament ? (
              <>
                <div className="flex flex-col sm:flex-row justify-between text-sm font-mono font-bold gap-4 mt-2">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-green-500" />
                    {editingCoalition ? (
                      <div className="flex items-center gap-1">
                        <input type="text" value={coalitionName} onChange={e => setCoalitionName(e.target.value)} className="bg-black/50 border border-green-500/50 rounded px-2 py-1 text-white text-xs w-32 focus:outline-none" autoFocus />
                        <button onClick={() => savePartyName('coalition')} className="text-green-400 hover:text-green-300"><Check size={14} /></button>
                        <button onClick={() => setEditingCoalition(false)} className="text-white/40 hover:text-white"><X size={14} /></button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-green-400">{coalitionName}: {coalitionSeats}</span>
                        <button onClick={() => setEditingCoalition(true)} className="text-white/30 hover:text-white"><Pencil size={12} /></button>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex items-center gap-2">
                    {editingOpposition ? (
                      <div className="flex items-center gap-1">
                        <input type="text" value={oppositionName} onChange={e => setOppositionName(e.target.value)} className="bg-black/50 border border-red-500/50 rounded px-2 py-1 text-white text-xs w-32 focus:outline-none" autoFocus />
                        <button onClick={() => savePartyName('opposition')} className="text-red-400 hover:text-red-300"><Check size={14} /></button>
                        <button onClick={() => setEditingOpposition(false)} className="text-white/40 hover:text-white"><X size={14} /></button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-red-400">{oppositionName}: {oppositionSeats}</span>
                        <button onClick={() => setEditingOpposition(true)} className="text-white/30 hover:text-white"><Pencil size={12} /></button>
                      </div>
                    )}
                    <div className="w-3 h-3 rounded-full bg-red-500 ml-2" />
                  </div>
                </div>

                <div className="flex justify-center gap-6 sm:gap-12 py-6 bg-black/20 rounded-lg p-4 border border-white/5 overflow-x-auto">
                  <div className="grid grid-cols-10 gap-1.5 sm:gap-2 shrink-0">
                    {leftSeats.map((seat, idx) => (
                      <div key={`L-${idx}`} className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full shadow-sm transition-colors ${seat === 'coalition' ? 'bg-green-500' : 'bg-red-500'}`} />
                    ))}
                  </div>
                  <div className="w-px bg-white/10 shrink-0" />
                  <div className="grid grid-cols-10 gap-1.5 sm:gap-2 shrink-0">
                    {rightSeats.map((seat, idx) => (
                      <div key={`R-${idx}`} className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full shadow-sm transition-colors ${seat === 'coalition' ? 'bg-green-500' : 'bg-red-500'}`} />
                    ))}
                  </div>
                </div>

                <button 
                  onClick={() => { setShowLawModal(true); setSelectedLaw(null); setLawTarget({}); }}
                  className="w-full bg-primary hover:bg-primary-light text-white font-bold py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <FileText size={18} /> Propor Nova Lei
                </button>

                {/* ✅ BOTÕES DE HISTÓRICO */}
                <div className="mt-1 flex flex-wrap justify-between items-center text-[10px] text-white/40 font-mono gap-2">
                  <div className="flex items-center gap-4">
                    <button onClick={() => setShowLawsHistoryModal(true)} className="hover:text-primary transition-colors flex items-center gap-1.5">
                      <FileText size={12} /> Histórico de Votação
                    </button>
                    <button onClick={() => setShowElectionsHistoryModal(true)} className="hover:text-primary transition-colors flex items-center gap-1.5">
                      <Vote size={12} /> Histórico de Eleições
                    </button>
                  </div>
                  <span>Tipo: {parliament?.election_type || 'Normal'}</span>
                </div>
              </>
            ) : (
              <p className="text-white/40 text-center text-sm py-4">Nenhum parlamento formado ainda.</p>
            )}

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
              {regions.slice(0, expandedRegions ? undefined : 3).map((region: any) => (
                <Link key={region.id} href={`/game/regiao/${region.id}`}>
                  <div className="group flex flex-col sm:flex-row border border-surface-border rounded-lg overflow-hidden bg-surface-input hover:border-primary/50 transition-colors">
                    
                    <div className="p-4 sm:w-1/3 shrink-0 flex flex-col justify-center border-b sm:border-b-0 sm:border-r border-surface-border bg-black/20">
                      <h3 className="text-primary-light font-bold text-lg mb-2 group-hover:text-primary transition-colors">{region.name}</h3>
                      <div className="text-xs font-mono text-white/60 space-y-1">
                        <p>Pop: <span className="text-white">{formatNumber(region.population || 0)}</span></p>
                        <p>Infra: <span className="text-white">{avgInfra}</span></p>
                        <p className="flex items-center gap-1">Energia: <span className={isPowered ? "text-green-400" : "text-red-400"}>{isPowered ? 'Sim' : 'Não'}</span></p>
                      </div>
                    </div>

                    <div className="w-full sm:w-2/3 h-32 sm:h-auto overflow-hidden bg-black/50 relative">
                      {region.image_url ? (
                        <img src={region.image_url} alt={region.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-white/20">
                          <Map size={32} className="mb-1" />
                          <span className="text-[10px] uppercase font-mono tracking-widest">Sem imagem</span>
                        </div>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
              {!expandedRegions && regions.length > 3 && (
                <button onClick={() => setExpandedRegions(true)} className="text-primary text-xs font-bold uppercase tracking-widest py-2 hover:text-primary-light transition-colors flex items-center justify-center gap-1">
                  Ver todas as {regions.length} cidades <ChevronDown size={14} />
                </button>
              )}
            </div>
          )}
        </Section>

      </div>

      {/* ─── MODAL DE LEIS ───────────── */}
      {showLawModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1a2e] border border-surface-border rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl">
            
            <div className="flex justify-between items-center p-4 border-b border-surface-border">
              <h3 className="text-white font-bold text-lg flex items-center gap-2">
                {selectedLaw ? (
                  <button onClick={() => setSelectedLaw(null)} className="mr-2 hover:bg-white/10 p-1 rounded transition-colors"><ArrowLeft size={18}/></button>
                ) : <FileText size={20} className="text-primary" />}
                {selectedLaw ? selectedLaw.name : 'Catálogo de Leis'}
              </h3>
              <button onClick={() => setShowLawModal(false)} className="text-white/40 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-4 overflow-y-auto flex flex-col gap-3 custom-scrollbar">
              
              {!selectedLaw ? (
                filteredCatalog.length === 0 ? (
                  <p className="text-white/50 text-center">Nenhuma lei disponível no catálogo.</p>
                ) : (
                  filteredCatalog.map(law => (
                    <div key={law.id} className="bg-black/30 border border-surface-border rounded-lg p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                      <div>
                        <p className="text-white font-bold text-sm">{law.name}</p>
                        <p className="text-white/50 text-xs mt-1 line-clamp-2">{law.description}</p>
                      </div>
                      <button 
                        onClick={() => setSelectedLaw(law)}
                        className="bg-primary/20 hover:bg-primary/40 text-primary text-xs font-bold px-4 py-2 rounded-lg transition-colors shrink-0"
                      >
                        Selecionar
                      </button>
                    </div>
                  ))
                )
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="bg-primary/10 border border-primary/20 rounded-lg p-3 flex gap-3 text-sm text-primary-light">
                    <Info size={20} className="shrink-0" />
                    <p>{selectedLaw.description}</p>
                  </div>

                  {[2, 3].includes(selectedLaw.id) && (
                    <div>
                      <label className="text-xs text-white/50 uppercase font-mono mb-1 block">
                        {selectedLaw.id === 2 ? 'Novo Nome' : 'Nome da Nova Região'}
                      </label>
                      <input type="text" className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, text: e.target.value })} />
                    </div>
                  )}

                  {selectedLaw.id === 13 && (
                    <div>
                      <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Novo Regime de Governo</label>
                      <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, text: e.target.value })}>
                        <option value="">Selecione o novo regime...</option>
                        <option value="Democracia">Democracia</option>
                        <option value="Autoritário">Autoritário</option>
                      </select>
                    </div>
                  )}

                  {selectedLaw.id === 1 && (
                    <div>
                      <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Guerra Ativa</label>
                      <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, warId: e.target.value })}>
                        <option value="">Selecione...</option>
                        {activeWars.map(w => (
                          <option key={w.id} value={w.id}>{w.attacker?.name} vs {w.defender?.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {selectedLaw.id === 4 && (
                    <div>
                      <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Nova Capital (Sua Região)</label>
                      <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, regionId: e.target.value })}>
                        <option value="">Selecione...</option>
                        {myRegions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    </div>
                  )}

                  {selectedLaw.id === 8 && (
                    <div className="flex flex-col gap-3">
                      <div>
                        <label className="text-xs text-white/50 uppercase font-mono mb-1 block">País Alvo</label>
                        <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, countryId: Number(e.target.value), enemyRegionId: '' })}>
                          <option value="">Selecione o país...</option>
                          {allCountries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Sua Região Atacante (Origem)</label>
                        <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, regionId: e.target.value })}>
                          <option value="">Selecione sua região...</option>
                          {myRegions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Região do Inimigo (Alvo)</label>
                        <select disabled={!lawTarget.countryId} className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none disabled:opacity-50" onChange={e => setLawTarget({ ...lawTarget, enemyRegionId: e.target.value })}>
                          <option value="">Selecione a região inimiga...</option>
                          {enemyRegions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </select>
                      </div>
                    </div>
                  )}

                  {[9, 10, 12].includes(selectedLaw.id) && (
                    <div className="flex flex-col gap-3">
                      <div>
                        <label className="text-xs text-white/50 uppercase font-mono mb-1 block">País Alvo</label>
                        <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, countryId: Number(e.target.value) })}>
                          <option value="">Selecione o país...</option>
                          {allCountries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                      {selectedLaw.id === 12 && (
                        <div>
                          <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Sua Região a ser Transferida</label>
                          <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, regionId: e.target.value })}>
                            <option value="">Selecione sua região...</option>
                            {myRegions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                  {selectedLaw.id === 11 && (
                    <div className="flex flex-col gap-3">
                      <div>
                        <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Guerra</label>
                        <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, warId: e.target.value })}>
                          <option value="">Selecione...</option>
                          {activeWars.map(w => <option key={w.id} value={w.id}>{w.attacker?.name} vs {w.defender?.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Lado</label>
                        <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, text: e.target.value })}>
                          <option value="">Selecione...</option>
                          <option value="attacker">Atacante</option>
                          <option value="defender">Defensor</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {selectedLaw.id === 17 && (
                    <div className="flex flex-col gap-3">
                      <div>
                        <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Tipo de Imposto</label>
                        <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, taxType: e.target.value })}>
                          <option value="">Selecione...</option>
                          <option value="income_tax">Imposto de Renda</option>
                          <option value="property_tax">Imposto Predial</option>
                          <option value="manufacturing_tax">Imposto Manufatureiro</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Valor (%)</label>
                        <input 
                          type="number" min={0} max={60} placeholder="Ex: 15" 
                          className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" 
                          onChange={e => {
                            let val = Number(e.target.value);
                            if (val > 60) val = 60;
                            if (val < 0) val = 0;
                            setLawTarget({ ...lawTarget, taxValue: val });
                          }} 
                        />
                      </div>
                    </div>
                  )}

                  {isDemocracy && currentForceCost && (
                    <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 text-xs text-red-400 mt-2">
                      <p className="font-bold mb-1 flex items-center gap-1"><ShieldAlert size={14}/> Custo para Forçar (se a oposição tiver maioria)</p>
                      <ul className="list-disc pl-4 font-mono">
                        <li>R$ {currentForceCost.money.toLocaleString()} em Dinheiro</li>
                        <li>{currentForceCost.gold} de Ouro</li>
                        <li>{currentForceCost.food} de Comida</li>
                        <li>{currentForceCost.oil} de Petróleo</li>
                        <li>-{currentForceCost.governability}% de Governabilidade</li>
                      </ul>
                    </div>
                  )}

                  <button 
                    onClick={handleProposeSubmit}
                    disabled={proposingLawId === selectedLaw.id}
                    className="mt-4 bg-primary hover:bg-primary-light disabled:opacity-50 text-white font-bold py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    {proposingLawId === selectedLaw.id ? <Loader2 size={18} className="animate-spin" /> : 'Confirmar e Propor'}
                  </button>

                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: HISTÓRICO DE VOTAÇÃO (LEIS) ──────────────────────── */}
      {showLawsHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1a2e] border border-surface-border rounded-xl w-full max-w-md flex flex-col shadow-2xl">
            <div className="flex justify-between items-center p-4 border-b border-surface-border">
              <h3 className="text-white font-bold text-lg flex items-center gap-2">
                <FileText size={20} className="text-primary" /> Histórico de Votação
              </h3>
              <button onClick={() => setShowLawsHistoryModal(false)} className="text-white/40 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-4 flex flex-col gap-3 custom-scrollbar max-h-[60vh] overflow-y-auto">
              {loadingLawsHistory ? (
                <div className="flex justify-center py-6">
                  <Loader2 size={20} className="animate-spin text-primary" />
                </div>
              ) : lawsHistory.length === 0 ? (
                <p className="text-white/40 text-xs text-center py-6">Nenhuma lei votada ainda.</p>
              ) : (
                lawsHistory.map((law: any) => (
                  <div key={law.id} className="bg-black/30 border border-surface-border rounded-lg p-3 flex flex-col gap-2">
                    <div className="flex justify-between text-[10px] text-white/40 font-mono uppercase">
                      <span>
                        {new Date(law.created_at).toLocaleString('pt-BR', {
                          day: '2-digit', month: '2-digit', year: 'numeric',
                          hour: '2-digit', minute: '2-digit',
                        })}
                      </span>
                      <span className={law.status === 'approved' ? 'text-green-400' : law.status === 'rejected' ? 'text-red-400' : 'text-yellow-400'}>
                        {law.status === 'approved' ? 'Aprovada' : law.status === 'rejected' ? 'Rejeitada' : 'Em Votação'}
                        {law.forced_approval && ' (Forçada)'}
                      </span>
                    </div>
                    <p className="text-white text-xs font-bold">{law.law_catalog?.name || 'Lei Desconhecida'}</p>
                    <div className="flex justify-between text-[10px] text-white/60">
                      <span>A favor: <strong className="text-green-400">{law.votes_for}</strong></span>
                      <span>Contra: <strong className="text-red-400">{law.votes_against}</strong></span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: HISTÓRICO DE ELEIÇÕES ──────────────────────── */}
      {showElectionsHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1a2e] border border-surface-border rounded-xl w-full max-w-md flex flex-col shadow-2xl">
            <div className="flex justify-between items-center p-4 border-b border-surface-border">
              <h3 className="text-white font-bold text-lg flex items-center gap-2">
                <Vote size={20} className="text-primary" /> Histórico de Eleições
              </h3>
              <button onClick={() => setShowElectionsHistoryModal(false)} className="text-white/40 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-4 flex flex-col gap-3 custom-scrollbar max-h-[60vh] overflow-y-auto">
              {loadingElectionsHistory ? (
                <div className="flex justify-center py-6">
                  <Loader2 size={20} className="animate-spin text-primary" />
                </div>
              ) : electionsHistory.length === 0 ? (
                <p className="text-white/40 text-xs text-center py-6">Nenhuma eleição registrada ainda.</p>
              ) : (
                electionsHistory.map((e: any, i: number) => (
                  <div
                    key={e.id}
                    className={`bg-black/30 border rounded-lg p-3 flex flex-col gap-2 ${i === 0 ? 'border-primary/40' : 'border-surface-border'}`}
                  >
                    <div className="flex justify-between text-[10px] text-white/40 font-mono uppercase">
                      <span>
                        {new Date(e.held_at).toLocaleString('pt-BR', {
                          day: '2-digit', month: '2-digit', year: 'numeric',
                          hour: '2-digit', minute: '2-digit',
                        })}
                      </span>
                      <span className="text-primary">{e.election_type === 'random' ? 'Aleatória' : 'Normal'}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-green-400 text-xs font-bold">{e.coalition_name || 'Coalizão'}: {e.coalition_seats}</span>
                      <span className="text-red-400 text-xs font-bold">{e.opposition_name || 'Oposição'}: {e.opposition_seats}</span>
                    </div>
                    {i === 0 && <p className="text-[9px] text-primary/60 text-center italic">Eleição atual</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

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