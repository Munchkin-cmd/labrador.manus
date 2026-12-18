'use client'

import { useState, useEffect, useRef } from 'react'
import { useCountry } from '@/hooks/useCountry'
import { useAuthStore } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import { useParliament, type LawCatalog, type LawTarget } from '@/hooks/useParliament'
import type { Database } from '@/lib/database'

import {
  Landmark, Users, Scale, ShieldAlert, FileText, Pencil, X, Check,
  Loader2, Clock, ArrowLeft, Info, Vote
} from 'lucide-react'

type CountryRegimeRow = {
  regime: string | null
  state_structure: string | null
}

type RegionLite = { id: string; name: string }
type CountryLite = { id: number; name: string }

type ActiveWarLite = {
  id: string
  attacker?: { name?: string | null } | null
  defender?: { name?: string | null } | null
}

type ElectionRow = {
  id: string
  held_at: string
  election_type: string | null
  coalition_name: string | null
  coalition_seats: number | null
  opposition_name: string | null
  opposition_seats: number | null
}

type LawHistoryRow = {
  id: string
  status: string | null
  forced_approval: boolean | null
  votes_for: number | null
  votes_against: number | null
  created_at: string | null
  law_catalog?: { name?: string | null } | null
}

export default function ParliamentPage() {
  const { country } = useAuthStore()
  const { data: initialData, profile, loading: loadingCountry } = useCountry()

  const {
    parliament, catalog, loading, proposeLaw, forceLawApproval,
    runRandomElection, refetch, getForceCost
  } = useParliament()

  const [countryData, setCountryData] = useState<CountryRegimeRow | null>(null)
  const [fetchingCountry, setFetchingCountry] = useState(true)

  const [editingCoalition, setEditingCoalition] = useState(false)
  const [editingOpposition, setEditingOpposition] = useState(false)
  const [coalitionName, setCoalitionName] = useState('')
  const [oppositionName, setOppositionName] = useState('')

  const [showLawModal, setShowLawModal] = useState(false)
  const [showHistoryModal, setShowHistoryModal] = useState(false)
  const [showLawsHistoryModal, setShowLawsHistoryModal] = useState(false)

  const [selectedLaw, setSelectedLaw] = useState<LawCatalog | null>(null)
  const [proposingLawId, setProposingLawId] = useState<number | null>(null)

  const [elections, setElections] = useState<ElectionRow[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  const [lawsHistory, setLawsHistory] = useState<LawHistoryRow[]>([])
  const [loadingLawsHistory, setLoadingLawsHistory] = useState(false)

  const [lawTarget, setLawTarget] = useState<LawTarget>({})
  const [myRegions, setMyRegions] = useState<RegionLite[]>([])
  const [enemyRegions, setEnemyRegions] = useState<RegionLite[]>([])
  const [allCountries, setAllCountries] = useState<CountryLite[]>([])
  const [activeWars, setActiveWars] = useState<ActiveWarLite[]>([])
  const [hasSanctions, setHasSanctions] = useState(false)

  const [timeLeft, setTimeLeft] = useState('')
  const electionTriggeredRef = useRef(false)

  const currentSystem = countryData?.regime || countryData?.state_structure || 'Desconhecido'
  const isDemocracy = currentSystem.toLowerCase().includes('democr')
  const isAuthoritarian = currentSystem.toLowerCase().includes('autorit')

  useEffect(() => {
    async function fetchCountryData() {
      if (!country?.id) return
      const { data } = await supabase.from('countries').select('regime, state_structure').eq('id', country.id).single()
      setCountryData(data as CountryRegimeRow | null)
      setFetchingCountry(false)
    }
    fetchCountryData()
  }, [country?.id])

  useEffect(() => {
    async function fetchAuxData() {
      if (!country?.id || !showLawModal) return

      const [regionsRes, countriesRes, warsRes, diploRes] = await Promise.all([
        supabase.from('regions').select('id, name').eq('country_id', country.id),
        supabase.from('countries').select('id, name').neq('id', country.id),
        supabase.from('wars').select('id, status, attacker:countries!wars_attacker_id_fkey(name), defender:countries!wars_defender_id_fkey(name)').eq('status', 'active'),
        supabase.from('diplomacy').select('id').or(`country_a_id.eq.${country.id},country_b_id.eq.${country.id}`).eq('sanctions_active', true),
      ])

      setMyRegions((regionsRes.data || []) as RegionLite[])
      setAllCountries((countriesRes.data || []) as CountryLite[])
      setActiveWars((warsRes.data || []) as unknown as ActiveWarLite[])
      setHasSanctions((diploRes.data?.length || 0) > 0)
    }
    fetchAuxData()
  }, [showLawModal, country?.id])

  useEffect(() => {
    async function fetchEnemyRegions() {
      const targetCountryId = lawTarget.countryId ?? null
      if (!targetCountryId) {
        setEnemyRegions([])
        return
      }
      const { data } = await supabase.from('regions').select('id, name').eq('country_id', targetCountryId)
      setEnemyRegions((data || []) as RegionLite[])
    }
    fetchEnemyRegions()
  }, [lawTarget.countryId])

  useEffect(() => {
    if (parliament) {
      setCoalitionName(parliament.coalition_name || 'Coalizão')
      setOppositionName(parliament.opposition_name || 'Oposição')
    }
  }, [parliament])

  useEffect(() => {
    async function fetchLawsHistory() {
      if (!country?.id || !showLawsHistoryModal) return
      setLoadingLawsHistory(true)

      const { data: lawsData, error } = await supabase.from('laws').select(`
          id, status, forced_approval, votes_for, votes_against, created_at,
          law_catalog:law_catalog_id(name)
        `).eq('country_id', country.id).order('created_at', { ascending: false }).limit(30)

      if (error) console.error('Erro ao carregar histórico:', error)
      setLawsHistory((lawsData || []) as unknown as LawHistoryRow[])
      setLoadingLawsHistory(false)
    }
    fetchLawsHistory()
  }, [showLawsHistoryModal, country?.id])

  useEffect(() => {
    async function fetchHistory() {
      if (!country?.id || !showHistoryModal) return
      setLoadingHistory(true)
      const { data, error } = await supabase.from('parliament_elections').select('*').eq('country_id', country.id).order('held_at', { ascending: false }).limit(30)
      if (error) console.error('Erro ao carregar histórico:', error)
      setElections((data || []) as ElectionRow[])
      setLoadingHistory(false)
    }
    fetchHistory()
  }, [showHistoryModal, country?.id, parliament?.last_election_at])

  useEffect(() => {
    if (!parliament?.last_election_at || !isDemocracy || !countryData) {
      setTimeLeft('AUTORITÁRIO')
      return
    }

    const INTERVALO_ELEICAO_MS = 6 * 60 * 60 * 1000

    const interval = setInterval(async () => {
      const lastElection = new Date(parliament.last_election_at).getTime()
      const nextElection = lastElection + INTERVALO_ELEICAO_MS
      const now = new Date().getTime()
      const diff = nextElection - now

      if (diff <= 0) {
        setTimeLeft('00:00:00')
        if (!electionTriggeredRef.current) {
          electionTriggeredRef.current = true
          await runRandomElection()
          await refetch()
          electionTriggeredRef.current = false
        }
      } else {
        const h = Math.floor((diff / (1000 * 60 * 60)) % 24)
        const m = Math.floor((diff / 1000 / 60) % 60)
        const s = Math.floor((diff / 1000) % 60)
        setTimeLeft(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`)
      }
    }, 1000)

    return () => clearInterval(interval)
  }, [parliament?.last_election_at, isDemocracy, countryData, runRandomElection, refetch])

  async function savePartyName(type: 'coalition' | 'opposition') {
    if (!parliament?.id) return
    const value = type === 'coalition' ? coalitionName : oppositionName
    const updatePayload: Database['public']['Tables']['parliament']['Update'] =
      type === 'coalition' ? { coalition_name: value } : { opposition_name: value }

    await supabase.from('parliament').update(updatePayload).eq('id', parliament.id)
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
    } else {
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
          `🌾 ${cost.food} Comida/Água\n` +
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
    }
    setProposingLawId(null)
  }

  const filteredCatalog = catalog.filter(law => {
    if ([18, 19].includes(law.id)) return false
    return true
  })

  if (loading || loadingCountry || fetchingCountry) {
    return <div className="flex h-screen items-center justify-center"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
  }

  if (!parliament || !initialData) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4 pt-68">
        <Scale size={48} className="text-white/20" />
        <p className="text-white/50 font-mono text-sm uppercase">Seu país ainda não possui um parlamento.</p>
      </div>
    )
  }

  const totalSeats = Number(parliament.total_seats) || 100
  const coalitionSeats = Number(parliament.coalition_seats) || 0
  const oppositionSeats = Number(parliament.opposition_seats) || 0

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

  return (
    <div className="flex flex-col w-full max-w-[960px] mx-auto px-2 md:px-3 pb-12 pt-68 gap-2">

      {/* BANNER */}
      <div className="relative h-40 md:h-48 bg-[#0B1220] border border-[#1B2A44] rounded-sm overflow-hidden shadow-lg">
        {profile?.banner_urls?.[0] && (
          <img src={profile.banner_urls[0]} alt="" className="absolute inset-0 w-full h-full object-cover opacity-40" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/60 to-transparent" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-3">
          {profile?.flag_url ? (
            <div className="w-16 h-11 rounded-sm overflow-hidden border border-[#1B2A44] shadow-lg bg-black/50 flex items-center justify-center">
              <img src={profile.flag_url} alt="Bandeira" className="w-full h-full object-cover" />
            </div>
          ) : (
            <span className="text-4xl leading-none drop-shadow-lg">{initialData.flag_emoji}</span>
          )}
          <h2 className="text-white font-black text-lg md:text-xl text-center uppercase tracking-widest drop-shadow-md">
            {initialData.name}
          </h2>
          <p className="text-primary/80 text-[10px] font-mono font-bold uppercase tracking-widest">
            CAPITAL: {initialData.capital}
          </p>
        </div>
      </div>

      {/* TÍTULO E BOTÃO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
          <h1 className="text-[11px] font-bold text-white uppercase tracking-widest flex items-center gap-1.5">
            <Landmark size={13} className="text-primary" /> PARLAMENTO NACIONAL
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isDemocracy && (
            <div className="border border-[#1B2A44] bg-[#0B1220] rounded-sm px-2.5 py-1.5 flex items-center gap-2 shadow">
              <Clock size={13} className="text-primary shrink-0" />
              <div className="flex flex-col leading-tight">
                <span className="text-[8px] font-bold text-white/40 uppercase tracking-widest">Próxima Eleição</span>
                <span className="font-mono font-bold text-[11px] text-white">{timeLeft || 'Calculando...'}</span>
              </div>
            </div>
          )}

          <button
            onClick={() => { setShowLawModal(true); setSelectedLaw(null); setLawTarget({}); }}
            className="bg-primary hover:bg-primary-dark text-[#05202E] font-black px-3 py-2 rounded-sm transition-colors flex items-center gap-1.5 shadow-[0_0_10px_rgba(56,189,248,0.25)] shrink-0 text-[10px] uppercase tracking-wider"
          >
            <FileText size={14} /> Propor Nova Lei
          </button>
        </div>
      </div>

      {/* ASSENTOS */}
      <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg">
        <div className="flex items-center gap-1.5 mb-2">
          <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
          <h2 className="text-[11px] font-bold text-white uppercase tracking-widest flex items-center gap-1.5">
            <Users size={13} className="text-primary" /> COMPOSIÇÃO DA CASA ({totalSeats} ASSENTOS)
          </h2>
        </div>

        <div className="flex flex-col sm:flex-row justify-between text-[11px] font-mono font-bold mb-2.5 gap-2">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-sm bg-green-500 shrink-0" />
            {editingCoalition ? (
              <div className="flex items-center gap-1">
                <input type="text" value={coalitionName} onChange={e => setCoalitionName(e.target.value)} className="bg-[#101A2E] border border-green-500/50 rounded-sm px-2 py-1 text-white text-[11px] w-32 focus:outline-none focus:border-green-400" autoFocus />
                <button onClick={() => savePartyName('coalition')} className="text-green-400 hover:text-green-300"><Check size={14} /></button>
                <button onClick={() => setEditingCoalition(false)} className="text-white/40 hover:text-white"><X size={14} /></button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="text-green-400">{coalitionName}: {coalitionSeats}</span>
                <button onClick={() => setEditingCoalition(true)} className="text-white/30 hover:text-white"><Pencil size={11} /></button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {editingOpposition ? (
              <div className="flex items-center gap-1">
                <input type="text" value={oppositionName} onChange={e => setOppositionName(e.target.value)} className="bg-[#101A2E] border border-red-500/50 rounded-sm px-2 py-1 text-white text-[11px] w-32 focus:outline-none focus:border-red-400" autoFocus />
                <button onClick={() => savePartyName('opposition')} className="text-red-400 hover:text-red-300"><Check size={14} /></button>
                <button onClick={() => setEditingOpposition(false)} className="text-white/40 hover:text-white"><X size={14} /></button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="text-red-400">{oppositionName}: {oppositionSeats}</span>
                <button onClick={() => setEditingOpposition(true)} className="text-white/30 hover:text-white"><Pencil size={11} /></button>
              </div>
            )}
            <div className="w-2.5 h-2.5 rounded-sm bg-red-500 ml-2 shrink-0" />
          </div>
        </div>

        <div className="flex justify-center gap-4 sm:gap-10 py-4 bg-black/30 rounded-sm border border-[#1B2A44] overflow-x-auto">
          <div className="grid grid-cols-10 gap-1 sm:gap-1.5 shrink-0">
            {leftSeats.map((seat, idx) => (
              <div key={`L-${idx}`} className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full shadow-sm transition-colors ${seat === 'coalition' ? 'bg-green-500' : 'bg-red-500'}`} />
            ))}
          </div>
          <div className="w-px bg-[#1B2A44] shrink-0" />
          <div className="grid grid-cols-10 gap-1 sm:gap-1.5 shrink-0">
            {rightSeats.map((seat, idx) => (
              <div key={`R-${idx}`} className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full shadow-sm transition-colors ${seat === 'coalition' ? 'bg-green-500' : 'bg-red-500'}`} />
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px] text-white/50 font-mono uppercase tracking-wider">
          <button onClick={() => setShowHistoryModal(true)} className="hover:text-primary transition-colors flex items-center gap-1.5">
            <Vote size={12} /> Histórico de Eleições
          </button>
          <button onClick={() => setShowLawsHistoryModal(true)} className="hover:text-primary transition-colors flex items-center gap-1.5">
            <FileText size={12} /> Histórico de Votação
          </button>
        </div>
      </div>

      {/* MODAL DE LEIS */}
      {showLawModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl">

            <div className="flex justify-between items-center p-3 border-b border-[#1B2A44]">
              <div className="flex items-center gap-1.5 min-w-0">
                {selectedLaw ? (
                  <button onClick={() => setSelectedLaw(null)} className="mr-1 rounded-sm bg-[#101A2E] border border-[#1B2A44] p-1.5 text-white/60 hover:text-white transition-colors" aria-label="Voltar"><ArrowLeft size={15}/></button>
                ) : (
                  <FileText size={15} className="text-primary shrink-0" />
                )}
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-white truncate">
                  {selectedLaw ? selectedLaw.name : 'Catálogo de Leis'}
                </h3>
              </div>
              <button onClick={() => setShowLawModal(false)} className="rounded-sm bg-[#101A2E] border border-[#1B2A44] p-1.5 text-white/60 hover:text-white transition-colors" aria-label="Fechar">
                <X size={15} />
              </button>
            </div>

            <div className="p-3 overflow-y-auto flex flex-col gap-2">

              {!selectedLaw ? (
                filteredCatalog.length === 0 ? (
                  <p className="text-white/50 text-center text-[11px] font-mono uppercase tracking-widest">Nenhuma lei disponível no catálogo.</p>
                ) : (
                  filteredCatalog.map(law => (
                    <div key={law.id} className="bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                      <div className="min-w-0">
                        <p className="text-white font-bold text-[11px] uppercase tracking-wider">{law.name}</p>
                        <p className="text-white/50 text-[10px] mt-1 line-clamp-2">{law.description}</p>
                      </div>
                      <button
                        onClick={() => setSelectedLaw(law)}
                        className="bg-primary/15 hover:bg-primary/30 text-primary border border-primary/30 text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-sm transition-colors shrink-0"
                      >
                        Selecionar
                      </button>
                    </div>
                  ))
                )
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="bg-primary/10 border border-primary/20 rounded-sm p-2.5 flex gap-2 text-[11px] text-primary">
                    <Info size={15} className="shrink-0 mt-0.5" />
                    <p>{selectedLaw.description}</p>
                  </div>

                  {[2, 3].includes(selectedLaw.id) && (
                    <div>
                      <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">
                        {selectedLaw.id === 2 ? 'Novo Nome' : 'Nome da Nova Região'}
                      </label>
                      <input type="text" className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, text: e.target.value })} />
                    </div>
                  )}

                  {selectedLaw.id === 13 && (
                    <div>
                      <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Novo Regime de Governo</label>
                      <select className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, text: e.target.value })}>
                        <option value="">Selecione o novo regime...</option>
                        <option value="Democracia">Democracia</option>
                        <option value="Autoritário">Autoritário</option>
                      </select>
                    </div>
                  )}

                  {selectedLaw.id === 1 && (
                    <div>
                      <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Guerra Ativa</label>
                      <select className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, warId: e.target.value })}>
                        <option value="">Selecione...</option>
                        {activeWars.map(w => (
                          <option key={w.id} value={w.id}>{w.attacker?.name} vs {w.defender?.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {selectedLaw.id === 4 && (
                    <div>
                      <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Nova Capital (Sua Região)</label>
                      <select className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, regionId: e.target.value })}>
                        <option value="">Selecione...</option>
                        {myRegions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    </div>
                  )}

                  {selectedLaw.id === 8 && (
                    <div className="flex flex-col gap-2">
                      <div>
                        <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">País Alvo</label>
                        <select className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, countryId: Number(e.target.value), enemyRegionId: '' })}>
                          <option value="">Selecione o país...</option>
                          {allCountries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Sua Região Atacante (Origem)</label>
                        <select className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, regionId: e.target.value })}>
                          <option value="">Selecione sua região...</option>
                          {myRegions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Região do Inimigo (Alvo)</label>
                        <select disabled={!lawTarget.countryId} className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none disabled:opacity-50" onChange={e => setLawTarget({ ...lawTarget, enemyRegionId: e.target.value })}>
                          <option value="">Selecione a região inimiga...</option>
                          {enemyRegions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </select>
                      </div>
                    </div>
                  )}

                  {[9, 10, 12].includes(selectedLaw.id) && (
                    <div className="flex flex-col gap-2">
                      <div>
                        <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">País Alvo</label>
                        <select className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, countryId: Number(e.target.value) })}>
                          <option value="">Selecione o país...</option>
                          {allCountries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                      {selectedLaw.id === 12 && (
                        <div>
                          <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Sua Região a ser Transferida</label>
                          <select className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, regionId: e.target.value })}>
                            <option value="">Selecione sua região...</option>
                            {myRegions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                  {selectedLaw.id === 11 && (
                    <div className="flex flex-col gap-2">
                      <div>
                        <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Guerra</label>
                        <select className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, warId: e.target.value })}>
                          <option value="">Selecione...</option>
                          {activeWars.map(w => <option key={w.id} value={w.id}>{w.attacker?.name} vs {w.defender?.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Lado</label>
                        <select className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, text: e.target.value })}>
                          <option value="">Selecione...</option>
                          <option value="attacker">Atacante</option>
                          <option value="defender">Defensor</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {selectedLaw.id === 17 && (
                    <div className="flex flex-col gap-2">
                      <div>
                        <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Tipo de Imposto</label>
                        <select className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, taxType: e.target.value })}>
                          <option value="">Selecione...</option>
                          <option value="income_tax">Imposto de Renda</option>
                          <option value="property_tax">Imposto Predial</option>
                          <option value="manufacturing_tax">Imposto Manufatureiro</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-white/50 uppercase font-mono tracking-wider mb-1 block">Valor (%)</label>
                        <input
                          type="number" min={0} max={60} placeholder="Ex: 15"
                          className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none"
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

                  {selectedLaw.id === 16 && (
                    <div className="rounded-sm border border-yellow-500/20 bg-yellow-500/10 p-2.5 text-[11px] text-yellow-300">
                      A máquina de imprimir adicionará exatamente <strong>50.000</strong> à economia e aumentará a inflação em <strong>5 pontos percentuais</strong>.
                    </div>
                  )}

                  {isDemocracy && currentForceCost && (
                    <div className="bg-red-500/10 border border-red-500/20 rounded-sm p-2.5 text-[10px] text-red-400 mt-1">
                      <p className="font-bold mb-1 flex items-center gap-1 uppercase tracking-wider"><ShieldAlert size={12}/> Custo para Forçar (se a oposição tiver maioria)</p>
                      <ul className="list-disc pl-4 font-mono space-y-0.5">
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
                    className="mt-2 bg-primary hover:bg-primary-dark disabled:opacity-50 text-[#05202E] font-black py-2.5 rounded-sm transition-colors flex items-center justify-center gap-1.5 text-[11px] uppercase tracking-wider shadow-[0_0_10px_rgba(56,189,248,0.25)]"
                  >
                    {proposingLawId === selectedLaw.id ? <Loader2 size={15} className="animate-spin" /> : 'Confirmar e Propor'}
                  </button>

                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: HISTÓRICO DE VOTAÇÃO */}
      {showLawsHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm w-full max-w-md flex flex-col shadow-2xl">
            <div className="flex justify-between items-center p-3 border-b border-[#1B2A44]">
              <div className="flex items-center gap-1.5">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-white flex items-center gap-1.5">
                  <FileText size={13} className="text-primary" /> Histórico de Votação
                </h3>
              </div>
              <button onClick={() => setShowLawsHistoryModal(false)} className="rounded-sm bg-[#101A2E] border border-[#1B2A44] p-1.5 text-white/60 hover:text-white transition-colors" aria-label="Fechar">
                <X size={15} />
              </button>
            </div>

            <div className="p-3 flex flex-col gap-2 max-h-[60vh] overflow-y-auto">
              {loadingLawsHistory ? (
                <div className="flex justify-center py-6">
                  <Loader2 size={20} className="animate-spin text-primary" />
                </div>
              ) : lawsHistory.length === 0 ? (
                <p className="text-white/40 text-[11px] font-mono text-center py-6 uppercase tracking-widest">Nenhuma lei votada ainda.</p>
              ) : (
                lawsHistory.map(law => (
                  <div key={law.id} className="bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2.5 flex flex-col gap-1.5">
                    <div className="flex justify-between text-[9px] text-white/40 font-mono uppercase">
                      <span>
                        {law.created_at
                          ? new Date(law.created_at).toLocaleString('pt-BR', {
                              day: '2-digit', month: '2-digit', year: 'numeric',
                              hour: '2-digit', minute: '2-digit',
                            })
                          : '—'}
                      </span>
                      <span className={law.status === 'approved' ? 'text-green-400' : law.status === 'rejected' ? 'text-red-400' : 'text-yellow-400'}>
                        {law.status === 'approved' ? 'Aprovada' : law.status === 'rejected' ? 'Rejeitada' : 'Em Votação'}
                        {law.forced_approval && ' (Forçada)'}
                      </span>
                    </div>
                    <p className="text-white text-[11px] font-bold uppercase tracking-wider">{law.law_catalog?.name || 'Lei Desconhecida'}</p>
                    <div className="flex justify-between text-[10px] text-white/60 font-mono">
                      <span>A favor: <strong className="text-green-400">{law.votes_for ?? 0}</strong></span>
                      <span>Contra: <strong className="text-red-400">{law.votes_against ?? 0}</strong></span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: HISTÓRICO DE ELEIÇÕES */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm w-full max-w-md flex flex-col shadow-2xl">
            <div className="flex justify-between items-center p-3 border-b border-[#1B2A44]">
              <div className="flex items-center gap-1.5">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-white flex items-center gap-1.5">
                  <Vote size={13} className="text-primary" /> Histórico de Eleições
                </h3>
              </div>
              <button onClick={() => setShowHistoryModal(false)} className="rounded-sm bg-[#101A2E] border border-[#1B2A44] p-1.5 text-white/60 hover:text-white transition-colors" aria-label="Fechar">
                <X size={15} />
              </button>
            </div>

            <div className="p-3 flex flex-col gap-2 max-h-[60vh] overflow-y-auto">
              {loadingHistory ? (
                <div className="flex justify-center py-6">
                  <Loader2 size={20} className="animate-spin text-primary" />
                </div>
              ) : elections.length === 0 ? (
                <p className="text-white/40 text-[11px] font-mono text-center py-6 uppercase tracking-widest">Nenhuma eleição registrada ainda.</p>
              ) : (
                elections.map((e, i) => (
                  <div
                    key={e.id}
                    className={`bg-[#101A2E] border rounded-sm p-2.5 flex flex-col gap-1.5 ${i === 0 ? 'border-primary/40' : 'border-[#1B2A44]'}`}
                  >
                    <div className="flex justify-between text-[9px] text-white/40 font-mono uppercase">
                      <span>
                        {new Date(e.held_at).toLocaleString('pt-BR', {
                          day: '2-digit', month: '2-digit', year: 'numeric',
                          hour: '2-digit', minute: '2-digit',
                        })}
                      </span>
                      <span className="text-primary">{e.election_type === 'random' ? 'Aleatória' : 'Normal'}</span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-green-400 text-[11px] font-bold truncate">{e.coalition_name || 'Coalizão'}: {e.coalition_seats ?? 0}</span>
                      <span className="text-red-400 text-[11px] font-bold truncate text-right">{e.opposition_name || 'Oposição'}: {e.opposition_seats ?? 0}</span>
                    </div>
                    {i === 0 && <p className="text-[9px] text-primary/70 text-center italic uppercase tracking-wider">Eleição atual</p>}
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