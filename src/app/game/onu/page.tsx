'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import {
  Landmark, Plus, Clock, Shield, AlertTriangle, History,
  CheckCircle2, XCircle, Minus, Flag, Ban, Settings, Search, UserPlus, UserMinus, X
} from 'lucide-react'
import {
  parseResolutionList, parseVoteCountRows, parseMyStatus, parseCouncilRows,
  parseRpcResult, parseCountryLite,
  isVoteValue, isValidEmoji, formatResolutionNumber, formatTimeLeft,
  type CountryLite, type Resolution, type Status, type MyStatus
} from './parsers'

interface Counts { in_favour: number; against: number; abstention: number }

interface CountrySearchRow {
  id: number
  name: string
  slug: string | null
  flag_emoji: string | null
  flag_url: string | null
}

function StatusBadge({ status, vetoedBy }: { status: Status; vetoedBy?: CountryLite | null }) {
  if (status === 'open') return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[9px] font-bold uppercase tracking-wider bg-primary/15 text-primary border border-primary/30">
      <Clock size={10} /> Em votação
    </span>
  )
  if (status === 'approved') return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[9px] font-bold uppercase tracking-wider bg-green-500/15 text-green-400 border border-green-500/30">
      <CheckCircle2 size={10} /> Aprovada
    </span>
  )
  if (status === 'rejected') return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[9px] font-bold uppercase tracking-wider bg-red-500/15 text-red-400 border border-red-500/30">
      <XCircle size={10} /> Rejeitada
    </span>
  )
  if (status === 'vetoed') return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[9px] font-bold uppercase tracking-wider bg-red-900/30 text-red-300 border border-red-500/50">
      <Ban size={10} /> Vetada{vetoedBy ? ` por ${vetoedBy.name}` : ''}
    </span>
  )
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[9px] font-bold uppercase tracking-wider bg-yellow-500/15 text-yellow-400 border border-yellow-500/30">
      <Minus size={10} /> Empate
    </span>
  )
}

function FlagBadge({ country }: { country: CountryLite | null }) {
  if (!country) return <Flag size={10} className="text-white/40" />
  if (country.flag_url) {
    return <img src={country.flag_url} alt={country.name} className="w-3.5 h-2.5 object-cover rounded-[1px] shrink-0" />
  }
  if (isValidEmoji(country.flag_emoji)) {
    return <span className="text-xs leading-none">{country.flag_emoji}</span>
  }
  return <Flag size={10} className="text-white/40" />
}

function parseCountrySearchRow(raw: unknown): CountrySearchRow | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const id = typeof r.id === 'number' ? r.id : null
  const name = typeof r.name === 'string' ? r.name : null
  if (id === null || name === null) return null
  return {
    id,
    name,
    slug: typeof r.slug === 'string' ? r.slug : null,
    flag_emoji: typeof r.flag_emoji === 'string' ? r.flag_emoji : null,
    flag_url: typeof r.flag_url === 'string' ? r.flag_url : null,
  }
}

export default function OnuPage() {
  const router = useRouter()
  const [open, setOpen] = useState<Resolution[]>([])
  const [closed, setClosed] = useState<Resolution[]>([])
  const [counts, setCounts] = useState<Record<string, Counts>>({})
  const [council, setCouncil] = useState<CountryLite[]>([])
  const [myStatus, setMyStatus] = useState<MyStatus>({ is_p5: false, cooldown_until: null })
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [now, setNow] = useState(Date.now())

  // Conselho modal
  const [showCouncilModal, setShowCouncilModal] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<CountrySearchRow[]>([])
  const [searching, setSearching] = useState(false)
  const [councilBusyId, setCouncilBusyId] = useState<number | null>(null)
  const [councilFeedback, setCouncilFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(i)
  }, [])

  const fetchAll = useCallback(async () => {
    await supabase.rpc('un_finalize_expired')

    const [openRes, closedRes, councilRes, myStatusRes, adminRes] = await Promise.all([
      supabase.from('un_resolutions')
        .select(`*, author:countries!author_country_id(id,name,flag_emoji,flag_url,slug)`)
        .eq('status', 'open')
        .order('created_at', { ascending: false }),
      supabase.from('un_resolutions')
        .select(`*, author:countries!author_country_id(id,name,flag_emoji,flag_url,slug), vetoed_by:countries!vetoed_by_country_id(id,name,flag_emoji,flag_url,slug)`)
        .in('status', ['approved', 'rejected', 'vetoed', 'tied'])
        .order('closed_at', { ascending: false })
        .limit(10),
      supabase.from('un_security_council').select('country:countries(id,name,flag_emoji,flag_url,slug)'),
      supabase.rpc('un_my_status'),
      supabase.rpc('is_admin'),
    ])

    if (openRes.error) console.error('[ONU] openRes error:', openRes.error)
    if (closedRes.error) console.error('[ONU] closedRes error:', closedRes.error)
    if (councilRes.error) console.error('[ONU] councilRes error:', councilRes.error)
    if (myStatusRes.error) console.error('[ONU] myStatusRes error:', myStatusRes.error)
    if (adminRes.error) console.error('[ONU] adminRes error:', adminRes.error)

    const openList = parseResolutionList(openRes.data)
    const closedList = parseResolutionList(closedRes.data)
    setOpen(openList)
    setClosed(closedList)
    setCouncil(parseCouncilRows(councilRes.data))
    setMyStatus(parseMyStatus(myStatusRes.data))
    setIsAdmin(adminRes.data === true)

    const allIds = [...openList, ...closedList].map(r => r.id)
    if (allIds.length > 0) {
      const { data: votesRaw, error: votesErr } = await supabase
        .from('un_votes')
        .select('resolution_id, vote')
        .in('resolution_id', allIds)
      if (votesErr) console.error('[ONU] votes error:', votesErr)

      const voteRows = parseVoteCountRows(votesRaw)
      const cMap: Record<string, Counts> = {}
      allIds.forEach(id => { cMap[id] = { in_favour: 0, against: 0, abstention: 0 } })
      for (const row of voteRows) {
        if (!isVoteValue(row.vote)) continue
        if (cMap[row.resolution_id]) cMap[row.resolution_id][row.vote]++
      }
      setCounts(cMap)
    }

    setLoading(false)
  }, [])

  useEffect(() => { void fetchAll() }, [fetchAll])

  useEffect(() => {
    if (open.length === 0) return
    const i = setInterval(() => void fetchAll(), 10000)
    return () => clearInterval(i)
  }, [open.length, fetchAll])

  // Busca de país pra adicionar ao conselho
  useEffect(() => {
    if (!showCouncilModal) return
    const q = searchQuery.trim()
    if (q.length < 2) { setSearchResults([]); return }

    let cancelled = false
    setSearching(true)
    const t = setTimeout(async () => {
      const { data, error } = await supabase
        .from('countries')
        .select('id, name, slug, flag_emoji, flag_url')
        .ilike('name', `%${q}%`)
        .order('name')
        .limit(15)
      if (cancelled) return
      if (error) console.error('[ONU] country search error:', error)
      const parsed: CountrySearchRow[] = []
      if (Array.isArray(data)) {
        for (const row of data) {
          const p = parseCountrySearchRow(row)
          if (p) parsed.push(p)
        }
      }
      setSearchResults(parsed)
      setSearching(false)
    }, 250)
    return () => { cancelled = true; clearTimeout(t) }
  }, [searchQuery, showCouncilModal])

  async function handleCouncilAction(countryId: number, action: 'add' | 'remove', countryName: string) {
    if (action === 'remove' && !confirm(`Remover ${countryName} do Conselho de Segurança?`)) return
    setCouncilBusyId(countryId)
    setCouncilFeedback(null)
    const { data, error } = await supabase.rpc('un_set_council_member', {
      p_country_id: countryId,
      p_action: action,
    })
    if (error) {
      setCouncilFeedback({ type: 'error', message: error.message })
    } else {
      const res = parseRpcResult(data)
      if (res.success) {
        setCouncilFeedback({ type: 'success', message: res.message || 'Conselho atualizado.' })
        await fetchAll()
        if (action === 'add') {
          setSearchQuery('')
          setSearchResults([])
        }
      } else {
        setCouncilFeedback({ type: 'error', message: res.error || 'Erro ao atualizar conselho.' })
      }
    }
    setCouncilBusyId(null)
    setTimeout(() => setCouncilFeedback(null), 4000)
  }

  const councilIds = useMemo(() => new Set(council.map(c => c.id)), [council])

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
            <h1 className="text-[11px] font-bold text-white uppercase tracking-widest flex items-center gap-1.5">
              <Landmark size={13} className="text-primary" /> ONU · ASSEMBLEIA GERAL
            </h1>
          </div>
          <Link
            href="/game/onu/historico"
            className="flex items-center gap-1.5 bg-[#0B1220] border border-[#1B2A44] hover:border-primary/50 hover:text-white px-2.5 py-1.5 rounded-sm text-[10px] font-bold text-white/70 transition-colors uppercase tracking-wider"
          >
            <History size={12} className="text-primary" /> Histórico
          </Link>
        </div>

        {/* CONSELHO */}
        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 shadow-lg">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[10px] font-bold text-white/60 uppercase tracking-widest font-mono flex items-center gap-1">
              <Shield size={12} className="text-primary" /> CONSELHO DE SEGURANÇA
            </span>
            <div className="flex items-center gap-1.5">
              {myStatus.is_p5 && (
                <span className="text-[9px] font-bold uppercase tracking-wider text-primary bg-primary/15 border border-primary/30 px-1.5 py-0.5 rounded-sm">
                  Você tem poder de veto
                </span>
              )}
              {isAdmin && (
                <button
                  onClick={() => setShowCouncilModal(true)}
                  className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-white/70 hover:text-primary bg-[#101A2E] border border-[#1B2A44] hover:border-primary/40 px-1.5 py-0.5 rounded-sm transition-colors"
                >
                  <Settings size={10} /> Gerenciar
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {council.length === 0 && (
              <span className="text-[10px] font-mono text-white/40 italic">Nenhum membro definido.</span>
            )}
            {council.map(c => (
              <Link
                key={c.id}
                href={`/game/pais/${c.slug || c.id}`}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-[#1B2A44] bg-[#101A2E] text-[10px] font-mono text-white/70 hover:text-primary hover:border-primary/40 transition-colors"
              >
                <FlagBadge country={c} />
                <span className="truncate max-w-[90px]">{c.name}</span>
              </Link>
            ))}
          </div>
          {myStatus.is_p5 && myStatus.cooldown_until && (
            <div className="mt-2 flex items-center gap-1.5 text-[10px] font-mono text-yellow-400 bg-yellow-500/10 border border-yellow-500/30 px-2 py-1 rounded-sm">
              <AlertTriangle size={11} /> Veto em cooldown — libera às {new Date(myStatus.cooldown_until).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
            </div>
          )}
        </div>

        <button
          onClick={() => router.push('/game/onu/criar')}
          className="w-full bg-primary hover:bg-primary-dark text-[#05202E] font-black py-2.5 rounded-sm transition-colors flex items-center justify-center gap-1.5 shadow-[0_0_10px_rgba(56,189,248,0.25)] text-[11px] uppercase tracking-wider"
        >
          <Plus size={14} /> Propor Nova Resolução
        </button>

        {/* EM VOTAÇÃO */}
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
            <div className="w-1 h-3 bg-primary/60 rounded-sm shrink-0" />
            <div className="text-[10px] font-bold text-white/60 uppercase tracking-widest flex-1">
              EM VOTAÇÃO ({open.length})
            </div>
          </div>
          {open.length === 0 ? (
            <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-6 text-center shadow-lg">
              <Landmark size={32} className="mx-auto mb-2 text-white/20" />
              <p className="text-[11px] font-mono uppercase tracking-widest text-white/40">
                Nenhuma resolução em votação.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {open.map(r => {
                const c = counts[r.id] ?? { in_favour: 0, against: 0, abstention: 0 }
                const timeLeft = new Date(r.voting_ends_at).getTime() - now
                return (
                  <Link
                    key={r.id}
                    href={`/game/onu/resolucao/${r.id}`}
                    className="bg-[#0B1220] border border-[#1B2A44] hover:border-primary/50 rounded-sm p-2.5 shadow-lg transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-wider">
                        {formatResolutionNumber(r.number)}
                      </span>
                      <span className="text-[10px] font-mono text-primary flex items-center gap-1">
                        <Clock size={10} /> {timeLeft > 0 ? formatTimeLeft(timeLeft) : '00:00'}
                      </span>
                    </div>
                    <p className="text-white font-bold text-[12px] mb-1 leading-snug">{r.title}</p>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-white/50 mb-2">
                      <FlagBadge country={r.author} />
                      <span className="truncate">{r.author?.name ?? '—'}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-mono">
                      <span className="text-green-400 font-bold">A favor: {c.in_favour}</span>
                      <span className="text-white/30">·</span>
                      <span className="text-red-400 font-bold">Contra: {c.against}</span>
                      <span className="text-white/30">·</span>
                      <span className="text-yellow-400 font-bold">Abst.: {c.abstention}</span>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>

        {/* ENCERRADAS */}
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
            <div className="w-1 h-3 bg-primary/60 rounded-sm shrink-0" />
            <div className="text-[10px] font-bold text-white/60 uppercase tracking-widest flex-1">
              ÚLTIMAS ENCERRADAS
            </div>
          </div>
          {closed.length === 0 ? (
            <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-6 text-center shadow-lg">
              <p className="text-[11px] font-mono uppercase tracking-widest text-white/40">
                Nenhuma resolução encerrada ainda.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {closed.map(r => {
                const c = counts[r.id] ?? { in_favour: 0, against: 0, abstention: 0 }
                return (
                  <Link
                    key={r.id}
                    href={`/game/onu/resolucao/${r.id}`}
                    className="bg-[#0B1220] border border-[#1B2A44] hover:border-primary/50 rounded-sm p-2.5 shadow-lg transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-wider">
                        {formatResolutionNumber(r.number)}
                      </span>
                      <StatusBadge status={r.status} vetoedBy={r.vetoed_by} />
                    </div>
                    <p className="text-white font-bold text-[12px] mb-1 leading-snug">{r.title}</p>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-white/50 mb-1.5">
                      <FlagBadge country={r.author} />
                      <span className="truncate">Proposta por {r.author?.name ?? '—'}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-mono">
                      <span className="text-green-400 font-bold">A favor: {c.in_favour}</span>
                      <span className="text-white/30">·</span>
                      <span className="text-red-400 font-bold">Contra: {c.against}</span>
                      <span className="text-white/30">·</span>
                      <span className="text-yellow-400 font-bold">Abst.: {c.abstention}</span>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>

      </div>

      {/* MODAL GERENCIAR CONSELHO */}
      {showCouncilModal && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-sm border border-[#1B2A44] bg-[#0B1220] shadow-2xl">

            <div className="flex items-center justify-between border-b border-[#1B2A44] p-3">
              <div className="flex items-center gap-1.5">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-white flex items-center gap-1.5">
                  <Shield size={13} className="text-primary" /> Gerenciar Conselho de Segurança
                </h3>
              </div>
              <button
                onClick={() => { setShowCouncilModal(false); setSearchQuery(''); setSearchResults([]); setCouncilFeedback(null) }}
                className="rounded-sm bg-[#101A2E] border border-[#1B2A44] p-1.5 text-white/60 hover:text-white transition-colors"
                aria-label="Fechar"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">

              {councilFeedback && (
                <div className={`flex items-start gap-2 rounded-sm border px-2.5 py-2 text-[11px] ${
                  councilFeedback.type === 'success'
                    ? 'border-green-500/20 bg-green-500/10 text-green-400'
                    : 'border-red-500/20 bg-red-500/10 text-red-400'
                }`}>
                  {councilFeedback.type === 'success' ? <CheckCircle2 size={14} className="shrink-0 mt-0.5" /> : <AlertTriangle size={14} className="shrink-0 mt-0.5" />}
                  <span>{councilFeedback.message}</span>
                </div>
              )}

              {/* Membros atuais */}
              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <div className="w-1 h-3 bg-primary/60 rounded-sm shrink-0" />
                  <div className="text-[10px] font-bold text-white/60 uppercase tracking-widest">
                    Membros atuais · {council.length}
                  </div>
                </div>
                {council.length === 0 ? (
                  <p className="text-[10px] font-mono text-white/40 italic py-2">Nenhum membro.</p>
                ) : (
                  <div className="flex flex-col gap-1">
                    {council.map(c => (
                      <div key={c.id} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-sm bg-[#101A2E] border border-[#1B2A44]">
                        <Link href={`/game/pais/${c.slug || c.id}`} className="flex items-center gap-2 min-w-0 hover:text-primary transition-colors">
                          <FlagBadge country={c} />
                          <span className="text-[11px] font-mono text-white/80 truncate">{c.name}</span>
                        </Link>
                        <button
                          onClick={() => void handleCouncilAction(c.id, 'remove', c.name)}
                          disabled={councilBusyId === c.id}
                          className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 px-1.5 py-0.5 rounded-sm transition-colors disabled:opacity-50 shrink-0"
                        >
                          <UserMinus size={11} /> Remover
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Buscar país para adicionar */}
              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <div className="w-1 h-3 bg-primary/60 rounded-sm shrink-0" />
                  <div className="text-[10px] font-bold text-white/60 uppercase tracking-widest">
                    Adicionar país
                  </div>
                </div>
                <div className="flex items-center gap-1.5 bg-[#101A2E] border border-[#1B2A44] rounded-sm px-2">
                  <Search size={12} className="text-white/40 shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Digite o nome do país (mín. 2 letras)..."
                    className="flex-1 bg-transparent py-2 text-[11px] text-white outline-none placeholder:text-white/30"
                  />
                  {searching && <span className="text-[9px] font-mono text-white/40">buscando...</span>}
                </div>

                {searchQuery.trim().length >= 2 && !searching && (
                  <div className="mt-1.5 flex flex-col gap-1">
                    {searchResults.length === 0 ? (
                      <p className="text-[10px] font-mono text-white/40 italic py-1">Nenhum país encontrado.</p>
                    ) : (
                      searchResults.map(r => {
                        const inCouncil = councilIds.has(r.id)
                        return (
                          <div key={r.id} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-sm bg-[#101A2E] border border-[#1B2A44]">
                            <div className="flex items-center gap-2 min-w-0">
                              {r.flag_url ? (
                                <img src={r.flag_url} alt={r.name} className="w-4 h-3 object-cover rounded-[1px] shrink-0" />
                              ) : isValidEmoji(r.flag_emoji) ? (
                                <span className="text-xs leading-none">{r.flag_emoji}</span>
                              ) : (
                                <Flag size={11} className="text-white/40" />
                              )}
                              <span className="text-[11px] font-mono text-white/80 truncate">{r.name}</span>
                            </div>
                            {inCouncil ? (
                              <span className="text-[9px] font-bold uppercase tracking-wider text-primary/70 shrink-0">
                                já é membro
                              </span>
                            ) : (
                              <button
                                onClick={() => void handleCouncilAction(r.id, 'add', r.name)}
                                disabled={councilBusyId === r.id}
                                className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-primary hover:text-primary-light bg-primary/10 hover:bg-primary/20 border border-primary/20 px-1.5 py-0.5 rounded-sm transition-colors disabled:opacity-50 shrink-0"
                              >
                                <UserPlus size={11} /> Adicionar
                              </button>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                )}
              </div>

            </div>
          </div>
        </div>
      )}
    </div>
  )
}