'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useCountry } from '@/hooks/useCountry'
import { useAuthStore } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import { formatMoney, formatNumber } from '@/utils/format'
import { useParliament, LawCatalog } from '@/hooks/useParliament'

import {
  Landmark, Users, Scale, ShieldAlert, FileText, Pencil, X, Check, 
  Loader2, Clock, ArrowLeft, Info, History, Vote
} from 'lucide-react'

export default function ParliamentPage() {
  const { country } = useAuthStore()
  const { data: initialData, profile, loading: loadingCountry } = useCountry()
  
  const { 
    parliament, catalog, loading, proposeLaw, forceLawApproval, runRandomElection, hasCoalitionMajority, refetch, getForceCost
  } = useParliament()
  
  const [countryData, setCountryData] = useState<any>(null)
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

  const [elections, setElections] = useState<any[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  const [lawsHistory, setLawsHistory] = useState<any[]>([])
  const [loadingLawsHistory, setLoadingLawsHistory] = useState(false)
  
  const [lawTarget, setLawTarget] = useState<any>({})
  const [myRegions, setMyRegions] = useState<any[]>([])
  const [enemyRegions, setEnemyRegions] = useState<any[]>([])
  const [allCountries, setAllCountries] = useState<any[]>([])
  const [activeWars, setActiveWars] = useState<any[]>([])
  const [hasSanctions, setHasSanctions] = useState(false)

  const [buildingCatalog, setBuildingCatalog] = useState<any[]>([])
  const [regionBuildings, setRegionBuildings] = useState<any[]>([])
  const [buildingPreview, setBuildingPreview] = useState<any>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)

  const [timeLeft, setTimeLeft] = useState('')
  const electionTriggeredRef = useRef(false)

  const currentSystem = countryData?.regime || countryData?.state_structure || 'Desconhecido'
  const isDemocracy = currentSystem.toLowerCase().includes('democr')
  const isAuthoritarian = currentSystem.toLowerCase().includes('autorit')

  useEffect(() => {
    async function fetchCountryData() {
      if (!country?.id) return
      const { data } = await supabase.from('countries').select('regime, state_structure').eq('id', country.id).single()
      setCountryData(data)
      setFetchingCountry(false)
    }
    fetchCountryData()
  }, [country?.id])

  useEffect(() => {
    async function fetchAuxData() {
      if (!country?.id || !showLawModal) return
      
      const [regionsRes, countriesRes, warsRes, diploRes, catRes] = await Promise.all([
        supabase.from('regions').select('id, name').eq('country_id', country.id),
        supabase.from('countries').select('id, name').neq('id', country.id),
        supabase.from('wars').select('id, status, attacker:countries!wars_attacker_id_fkey(name), defender:countries!wars_defender_id_fkey(name)').eq('status', 'active'),
        supabase.from('diplomacy').select('id').or(`country_a_id.eq.${country.id},country_b_id.eq.${country.id}`).eq('sanctions_active', true),
        supabase.from('building_catalog').select('*')
      ])
      
      setMyRegions(regionsRes.data || [])
      setAllCountries(countriesRes.data || [])
      setActiveWars(warsRes.data || [])
      setHasSanctions((diploRes.data?.length || 0) > 0)
      setBuildingCatalog(catRes.data || [])
    }
    fetchAuxData()
  }, [showLawModal, country?.id])

  useEffect(() => {
    async function fetchRegionBuildings() {
      if (!lawTarget.regionId) {
        setRegionBuildings([])
        return
      }
      const { data } = await supabase
        .from('buildings')
        .select('building_type, quantity')
        .eq('region_id', lawTarget.regionId)
      setRegionBuildings(data || [])
    }
    fetchRegionBuildings()
  }, [lawTarget.regionId])

  // ✅ BUSCA O PREVIEW (AGORA O BANCO RETORNA TUDO, NÃO PRECISA DO BASE)
  useEffect(() => {
    async function fetchPreview() {
      if (!country?.id || !lawTarget.regionId || !lawTarget.buildingType) {
        setBuildingPreview(null);
        return;
      }
      
      setLoadingPreview(true);
      const qty = Number(lawTarget.quantity) || 1;
      
      const { data, error } = await supabase.rpc('get_building_cost_preview', {
        p_country_id: country.id,
        p_region_id: lawTarget.regionId,
        p_building_type: lawTarget.buildingType,
        p_quantity: qty
      });

      const result = data as unknown as { success: boolean; [key: string]: any };

      if (!error && result?.success) {
        setBuildingPreview(result);
      } else {
        setBuildingPreview(null);
      }
      setLoadingPreview(false);
    }
    
    if (showLawModal && selectedLaw?.id === 18) {
      fetchPreview();
    }
  }, [lawTarget.regionId, lawTarget.buildingType, lawTarget.quantity, country?.id, showLawModal, selectedLaw]);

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

  useEffect(() => {
    if (parliament) {
      setCoalitionName((parliament as any).coalition_name || 'Coalizão')
      setOppositionName((parliament as any).opposition_name || 'Oposição')
    }
  }, [parliament])

  // Buscar Histórico de Leis
  useEffect(() => {
    async function fetchLawsHistory() {
      if (!country?.id || !showLawsHistoryModal) return
      setLoadingLawsHistory(true)
      
      const { data: lawsData, error } = await supabase
        .from('laws')
        .select(`
          id, status, forced_approval, votes_for, votes_against, created_at,
          law_catalog:law_catalog_id(name)
        `)
        .eq('country_id', country.id)
        .order('created_at', { ascending: false })
        .limit(30)

      if (error) console.error('Erro ao carregar histórico:', error)
      setLawsHistory(lawsData || [])
      setLoadingLawsHistory(false)
    }
    fetchLawsHistory()
  }, [showLawsHistoryModal, country?.id])

  // Buscar Histórico de Eleições
  useEffect(() => {
    async function fetchHistory() {
      if (!country?.id || !showHistoryModal) return
      setLoadingHistory(true)
      const { data, error } = await supabase
        .from('parliament_elections')
        .select('*')
        .eq('country_id', country.id)
        .order('held_at', { ascending: false })
        .limit(30)
      if (error) console.error('Erro ao carregar histórico:', error)
      setElections(data || [])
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
    if (law.id === 9 && !hasSanctions) return false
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
    <div className="flex flex-col gap-6 pb-10 pt-68 max-w-5xl mx-auto w-full px-4">
      
      {/* BANNER */}
      <div className="relative h-56 bg-surface-card border border-surface-border rounded-xl overflow-hidden shadow-2xl mb-2">
        {profile?.banner_urls?.[0] && (
          <img src={profile.banner_urls[0]} alt="" className="absolute inset-0 w-full h-full object-cover opacity-40" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-surface-card via-surface-card/60 to-transparent" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4">
          {profile?.flag_url ? (
            <div className="w-20 h-14 rounded-md overflow-hidden border border-surface-border shadow-lg bg-surface-input flex items-center justify-center">
              <img src={profile.flag_url} alt="Bandeira" className="w-full h-full object-cover" />
            </div>
          ) : (
            <span className="text-5xl drop-shadow-lg">{initialData.flag_emoji}</span>
          )}
          <h2 className="text-white font-black text-2xl text-center uppercase tracking-widest drop-shadow-md">
            {initialData.name}
          </h2>
          <p className="text-primary/80 text-[11px] font-mono font-bold uppercase tracking-widest">
            CAPITAL: {initialData.capital}
          </p>
        </div>
      </div>

      {/* ✅ TÍTULO PADRONIZADO E BOTÃO NO TOPO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
        <div className="flex items-center gap-2">
          <div className="w-1 h-6 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)] shrink-0" />
          <h1 className="text-2xl font-black text-white uppercase tracking-wider flex items-center gap-2">
            <Landmark className="text-primary" /> Parlamento Nacional
          </h1>
        </div>
        
        <div className="flex items-center gap-3">
          {isDemocracy && (
            <div className="border border-surface-border bg-black/30 rounded-lg px-4 py-2 flex items-center gap-3 shadow-inner">
              <Clock size={16} className="text-primary" />
              <div>
                <p className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Próxima Eleição</p>
                <p className="font-mono font-bold text-sm text-white">{timeLeft || 'Calculando...'}</p>
              </div>
            </div>
          )}
          
          <button 
            onClick={() => { setShowLawModal(true); setSelectedLaw(null); setLawTarget({}); }}
            className="bg-primary hover:bg-primary-light text-white font-bold px-4 py-2.5 rounded-lg transition-colors flex items-center gap-2 shadow-lg shrink-0 text-sm"
          >
            <FileText size={18} /> Propor Nova Lei
          </button>
        </div>
      </div>

      {/* ASSENTOS VISUAIS */}
      <div className="bg-surface-card border border-surface-border rounded-xl p-6 shadow-lg">
        <h2 className="text-xs font-bold text-white/50 uppercase tracking-widest mb-4 flex items-center gap-2">
          <Users size={16} /> Composição da Casa ({totalSeats} assentos)
        </h2>
        
        <div className="flex flex-col sm:flex-row justify-between text-sm font-mono font-bold mb-4 gap-4">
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
        
        {/* ✅ TIRADO O "TIPO: TRUST" */}
        <div className="mt-4 flex justify-between items-center text-[10px] text-white/40 font-mono">
          <div className="flex items-center gap-4">
            <button onClick={() => setShowHistoryModal(true)} className="hover:text-primary transition-colors flex items-center gap-1.5">
              <Vote size={12} /> Histórico de Eleições
            </button>
            <button onClick={() => setShowLawsHistoryModal(true)} className="hover:text-primary transition-colors flex items-center gap-1.5">
              <FileText size={12} /> Histórico de Votação
            </button>
          </div>
        </div>
      </div>

      {/* MODAL DE LEIS */}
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

                  {/* CONSTRUIR (18) */}
                  {selectedLaw.id === 18 && (
                    <div className="flex flex-col gap-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-3">
                          <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Região de Construção</label>
                          <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, regionId: e.target.value, buildingType: '' })}>
                            <option value="">Selecione a região...</option>
                            {myRegions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Edifício</label>
                          <select disabled={!lawTarget.regionId} className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none disabled:opacity-50" onChange={e => setLawTarget({ ...lawTarget, buildingType: e.target.value })}>
                            <option value="">Selecione o edifício...</option>
                            {buildingCatalog.map(b => (
                              <option key={b.type} value={b.type}>{b.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Qtd.</label>
                          <input 
                            type="number" min={1} placeholder="1" 
                            className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" 
                            onChange={e => setLawTarget({ ...lawTarget, quantity: Number(e.target.value) })}
                          />
                        </div>
                      </div>

                      {loadingPreview ? (
                        <div className="flex justify-center py-6"><Loader2 size={24} className="animate-spin text-primary" /></div>
                      ) : buildingPreview && (
                        <div className="bg-black/40 border border-white/10 rounded-xl p-4 flex flex-col md:flex-row gap-4 mt-2">
                          {buildingPreview.image_url && (
                            <div className="w-full md:w-1/3 h-32 rounded-lg overflow-hidden shrink-0 bg-black/50 border border-white/5">
                              <img src={buildingPreview.image_url} alt={buildingPreview.name} className="w-full h-full object-cover" />
                            </div>
                          )}
                          <div className="flex flex-col flex-1">
                            <h4 className="text-white font-bold text-lg mb-1">{buildingPreview.name}</h4>
                            <div className="text-[10px] text-primary/80 font-mono uppercase tracking-wider mb-3">
                              {buildingPreview.category} • Já construídos: {buildingPreview.existing_qty}
                            </div>
                            
                            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono">
                              {buildingPreview.cost_money > 0 && (
                                <div className="flex justify-between text-white/60 col-span-2 sm:col-span-1">
                                  <span>Dinheiro:</span>
                                  <span className="flex items-center gap-1">
                                    {buildingPreview.multiplier > 1 ? (
                                      <>
                                        <span className="line-through text-red-400/50">{formatMoney(buildingPreview.cost_money)}</span>
                                        <span className="text-green-400 font-bold">{formatMoney(buildingPreview.final_money)}</span>
                                      </>
                                    ) : (
                                      <span className="text-green-400 font-bold">{formatMoney(buildingPreview.cost_money)}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                              {buildingPreview.cost_gold > 0 && (
                                <div className="flex justify-between text-white/60">
                                  <span>Ouro:</span>
                                  <span className="flex items-center gap-1">
                                    {buildingPreview.multiplier > 1 ? (
                                      <>
                                        <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_gold)}</span>
                                        <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_gold)}</span>
                                      </>
                                    ) : (
                                      <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_gold)}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                              {buildingPreview.cost_food > 0 && (
                                <div className="flex justify-between text-white/60">
                                  <span>Comida:</span>
                                  <span className="flex items-center gap-1">
                                    {buildingPreview.multiplier > 1 ? (
                                      <>
                                        <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_food)}</span>
                                        <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_food)}</span>
                                      </>
                                    ) : (
                                      <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_food)}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                              {buildingPreview.cost_water > 0 && (
                                <div className="flex justify-between text-white/60">
                                  <span>Água:</span>
                                  <span className="flex items-center gap-1">
                                    {buildingPreview.multiplier > 1 ? (
                                      <>
                                        <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_water)}</span>
                                        <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_water)}</span>
                                      </>
                                    ) : (
                                      <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_water)}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                              {buildingPreview.cost_wood > 0 && (
                                <div className="flex justify-between text-white/60">
                                  <span>Madeira:</span>
                                  <span className="flex items-center gap-1">
                                    {buildingPreview.multiplier > 1 ? (
                                      <>
                                        <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_wood)}</span>
                                        <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_wood)}</span>
                                      </>
                                    ) : (
                                      <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_wood)}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                              {buildingPreview.cost_steel > 0 && (
                                <div className="flex justify-between text-white/60">
                                  <span>Aço:</span>
                                  <span className="flex items-center gap-1">
                                    {buildingPreview.multiplier > 1 ? (
                                      <>
                                        <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_steel)}</span>
                                        <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_steel)}</span>
                                      </>
                                    ) : (
                                      <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_steel)}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                              {buildingPreview.cost_iron > 0 && (
                                <div className="flex justify-between text-white/60">
                                  <span>Ferro:</span>
                                  <span className="flex items-center gap-1">
                                    {buildingPreview.multiplier > 1 ? (
                                      <>
                                        <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_iron)}</span>
                                        <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_iron)}</span>
                                      </>
                                    ) : (
                                      <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_iron)}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                              {buildingPreview.cost_coal > 0 && (
                                <div className="flex justify-between text-white/60">
                                  <span>Carvão:</span>
                                  <span className="flex items-center gap-1">
                                    {buildingPreview.multiplier > 1 ? (
                                      <>
                                        <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_coal)}</span>
                                        <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_coal)}</span>
                                      </>
                                    ) : (
                                      <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_coal)}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                              {buildingPreview.cost_oil > 0 && (
                                <div className="flex justify-between text-white/60">
                                  <span>Petróleo:</span>
                                  <span className="flex items-center gap-1">
                                    {buildingPreview.multiplier > 1 ? (
                                      <>
                                        <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_oil)}</span>
                                        <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_oil)}</span>
                                      </>
                                    ) : (
                                      <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_oil)}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                              {buildingPreview.cost_concrete > 0 && (
                                <div className="flex justify-between text-white/60">
                                  <span>Concreto:</span>
                                  <span className="flex items-center gap-1">
                                    {buildingPreview.multiplier > 1 ? (
                                      <>
                                        <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_concrete)}</span>
                                        <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_concrete)}</span>
                                      </>
                                    ) : (
                                      <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_concrete)}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                              {buildingPreview.cost_uranium > 0 && (
                                <div className="flex justify-between text-white/60">
                                  <span>Urânio:</span>
                                  <span className="flex items-center gap-1">
                                    {buildingPreview.multiplier > 1 ? (
                                      <>
                                        <span className="line-through text-red-400/50">{formatNumber(buildingPreview.cost_uranium)}</span>
                                        <span className="text-green-400 font-bold">{formatNumber(buildingPreview.final_uranium)}</span>
                                      </>
                                    ) : (
                                      <span className="text-green-400 font-bold">{formatNumber(buildingPreview.cost_uranium)}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* ✅ INFORMAÇÕES DE PRODUÇÃO E MANUTENÇÃO */}
                            <div className="mt-3 pt-3 border-t border-white/10 grid grid-cols-2 gap-2 text-[10px] font-mono text-white/50">
                              {buildingPreview.produces && buildingPreview.produces_qty > 0 && (
                                <div className="col-span-2 text-blue-400">
                                  Produz: {buildingPreview.produces_qty}x {buildingPreview.produces}
                                </div>
                              )}
                              {buildingPreview.profit_money > 0 && (
                                <div className="text-green-400">
                                  Lucro: {formatMoney(buildingPreview.profit_money)}/turno
                                </div>
                              )}
                              {buildingPreview.maint_money > 0 && (
                                <div className="text-red-400">
                                  Manut.: {formatMoney(buildingPreview.maint_money)}/turno
                                </div>
                              )}
                              {buildingPreview.pollution_add > 0 && (
                                <div className="text-orange-400 col-span-2">
                                  Poluição Adicionada: +{buildingPreview.pollution_add}
                                </div>
                              )}
                              {buildingPreview.pollution_reduce > 0 && (
                                <div className="text-emerald-400 col-span-2">
                                  Poluição Reduzida: -{buildingPreview.pollution_reduce}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* DEMOLIR (19) */}
                  {selectedLaw.id === 19 && (
                    <div className="flex flex-col gap-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-3">
                          <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Região de Demolição</label>
                          <select className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" onChange={e => setLawTarget({ ...lawTarget, regionId: e.target.value, buildingType: '' })}>
                            <option value="">Selecione a região...</option>
                            {myRegions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Edifício a Demolir</label>
                          <select disabled={!lawTarget.regionId} className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none disabled:opacity-50" onChange={e => setLawTarget({ ...lawTarget, buildingType: e.target.value })}>
                            <option value="">Selecione o edifício...</option>
                            {regionBuildings.map(b => (
                              <option key={b.building_type} value={b.building_type}>{buildingCatalog.find(c => c.type === b.building_type)?.name || b.building_type} (Qtd: {b.quantity})</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Qtd.</label>
                          <input 
                            type="number" min={1} placeholder="1" 
                            className="w-full bg-black/50 border border-white/10 rounded p-2 text-white text-sm focus:border-primary focus:outline-none" 
                            onChange={e => setLawTarget({ ...lawTarget, quantity: Number(e.target.value) })}
                          />
                        </div>
                      </div>
                      <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 text-xs text-red-400 mt-2">
                        <p className="font-bold mb-1 flex items-center gap-1"><Info size={14}/> Aviso</p>
                        <p>Atenção: Ao demolir um edifício, <strong>nenhum recurso será reembolsado</strong>. A estrutura será completamente destruída.</p>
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

      {/* MODAL: HISTÓRICO DE VOTAÇÃO */}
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

      {/* MODAL: HISTÓRICO DE ELEIÇÕES */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1a2e] border border-surface-border rounded-xl w-full max-w-md flex flex-col shadow-2xl">
            <div className="flex justify-between items-center p-4 border-b border-surface-border">
              <h3 className="text-white font-bold text-lg flex items-center gap-2">
                <Vote size={20} className="text-primary" /> Histórico de Eleições
              </h3>
              <button onClick={() => setShowHistoryModal(false)} className="text-white/40 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-4 flex flex-col gap-3 custom-scrollbar max-h-[60vh] overflow-y-auto">
              {loadingHistory ? (
                <div className="flex justify-center py-6">
                  <Loader2 size={20} className="animate-spin text-primary" />
                </div>
              ) : elections.length === 0 ? (
                <p className="text-white/40 text-xs text-center py-6">Nenhuma eleição registrada ainda.</p>
              ) : (
                elections.map((e: any, i: number) => (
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