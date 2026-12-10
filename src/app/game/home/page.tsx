'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useAuthStore } from '@/store/authStore'
import { useCountry } from '@/hooks/useCountry'
import { useWorldStats } from '@/hooks/useWorldStats'
import { useWar, War } from '@/hooks/useWar'
import { useBriefing } from '@/hooks/useMenu' 
import { formatTime } from '@/utils/format'
import { supabase } from '@/lib/supabase/client'
import { WorldStatsCarousel } from '@/components/home/StatsCarousel'
import GlobalChat from '@/components/home/GlobalChat'
import TrustBar from '@/components/home/TrustBar'
import { useRouter } from 'next/navigation'
import { 
  ShieldAlert, Handshake, Ban, Swords, ArrowRight, MapPin, 
  Bell, CheckCircle2, Check, X, BellRing, Settings // ✅ Importação do Settings
} from 'lucide-react'

// ✅ Configuração visual das notificações
const TYPE_CONFIG: Record<string, { emoji: string; color: string }> = {
  war:      { emoji: '⚔️', color: 'border-red-500/30 bg-red-500/10 text-red-400' },
  alliance: { emoji: '🤝', color: 'border-green-500/30 bg-green-500/10 text-green-400' },
  embargo:  { emoji: '🚢', color: 'border-orange-500/30 bg-orange-500/10 text-orange-400' },
  sanction: { emoji: '🚫', color: 'border-orange-400/30 bg-orange-400/10 text-orange-300' },
  market:   { emoji: '📦', color: 'border-blue-500/30 bg-blue-500/10 text-blue-400' },
  system:   { emoji: '⚙️', color: 'border-surface-border bg-surface-input text-white/80' },
  article:  { emoji: '📰', color: 'border-purple-500/30 bg-purple-500/10 text-purple-400' },
  law:      { emoji: '⚖️', color: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-400' },
  sabotage: { emoji: '🕵️', color: 'border-red-400/30 bg-red-400/10 text-red-300' },
  diplomacy: { emoji: '📨', color: 'border-blue-400/30 bg-blue-400/10 text-blue-300' },
  message:   { emoji: '✉️', color: 'border-blue-400/30 bg-blue-400/10 text-blue-300' },
}

type CountryInfo = {
  id: number
  name: string
  flag_emoji: string
  slug: string | null
}

export default function HomePage() {
  const { user } = useAuthStore()
  const router = useRouter()
  
  const { data: country, economy, profile, loading: loadingCountry } = useCountry()
  const { stats, loading: loadingWorld } = useWorldStats()
  const { myWars, loading: loadingWars } = useWar()
  
  const { notifications, markRead, markAllRead, handleProposalAction, loading: loadingBriefing } = useBriefing()

  const [allies, setAllies] = useState<CountryInfo[]>([])
  const [sanctionsApplied, setSanctionsApplied] = useState<CountryInfo[]>([])
  const [sanctionsReceived, setSanctionsReceived] = useState<CountryInfo[]>([])
  const [loadingDiplomacy, setLoadingDiplomacy] = useState(true)

  const [showBriefingModal, setShowBriefingModal] = useState(false)
  const [processingId, setProcessingId] = useState<string | null>(null)

  const unreadCount = notifications.filter((n: any) => !n.is_read).length

  useEffect(() => {
    if (!user) router.replace('/auth/login')
  }, [user, router])

  const fetchDiplomacy = useCallback(async () => {
    if (!country?.id) return
    const currentId = country.id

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
        const alliedList: CountryInfo[] = []
        const appliedSanctions: CountryInfo[] = []
        const receivedSanctions: CountryInfo[] = []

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
  }, [country?.id])

  useEffect(() => {
    fetchDiplomacy()
  }, [fetchDiplomacy])

  const handleAction = async (e: React.MouseEvent, notification: any, action: 'accept' | 'reject') => {
    e.stopPropagation()
    setProcessingId(notification.id)
    
    const result = await handleProposalAction(notification.id, action)
    
    setProcessingId(null)

    if (result.success) {
      window.location.reload()
    } else {
      alert(result.error || 'Erro ao processar proposta')
    }
  }

  if (loadingCountry) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-white/40 text-xs font-mono tracking-widest uppercase">Carregando...</p>
        </div>
      </div>
    )
  }

  if (!country || !economy || !profile) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-center min-h-[60vh]">
        <div>
          <p className="text-white/60 text-xs font-mono uppercase tracking-widest mb-4">Não foi possível carregar os dados do país.</p>
          <button onClick={() => window.location.reload()} className="btn-primary text-sm py-2 px-6 w-auto mx-auto block">
            Tentar novamente
          </button>
        </div>
      </div>
    )
  }

  const bannerUrl = profile?.banner_urls?.[0] || 'https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?q=80&w=2000&auto=format&fit=crop'
  const leaderUrl = profile?.leader_url

  const NotificationCard = ({ n, isCompact = false }: { n: any, isCompact?: boolean }) => {
    const cfg = TYPE_CONFIG[n.type] ?? TYPE_CONFIG.system
    const isRead = n.is_read

    return (
      <div
        onClick={() => !isRead && n.type !== 'diplomacy' && markRead(n.id)}
        className={`border rounded-xl p-4 transition-all duration-300 cursor-pointer ${
          isRead
            ? 'opacity-50 border-surface-border bg-surface-card grayscale-[40%]'
            : 'opacity-100 border-primary bg-primary/10 shadow-lg hover:border-primary/80'
        } ${cfg.color}`}
      >
        <div className="flex items-start gap-3">
          <span className="text-xl flex-shrink-0 mt-0.5">{cfg.emoji}</span>
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <p className={`font-bold text-xs uppercase tracking-wider truncate ${isRead ? 'text-white/70' : 'text-white'}`}>
                {n.title}
              </p>
              <span className="text-white/30 text-[10px] font-mono flex-shrink-0">{formatTime(n.created_at)}</span>
            </div>
            
            <p className={`text-xs leading-relaxed ${isCompact ? 'line-clamp-2' : ''} ${isRead ? 'text-white/40' : 'text-white/80'}`}>
              {n.message}
            </p>

            {n.type === 'diplomacy' && !isRead && !isCompact && (
              <div className="flex gap-3 mt-4 pt-3 border-t border-surface-border/50">
                <button
                  onClick={(e) => handleAction(e, n, 'accept')}
                  disabled={processingId === n.id}
                  className="flex-1 bg-green-500/10 hover:bg-green-500/20 text-green-400 border border-green-500/30 font-bold py-2 rounded-md text-[10px] uppercase tracking-widest transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {processingId === n.id ? 'Processando...' : <><Check size={14} /> Aceitar</>}
                </button>
                <button
                  onClick={(e) => handleAction(e, n, 'reject')}
                  disabled={processingId === n.id}
                  className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 font-bold py-2 rounded-md text-[10px] uppercase tracking-widest transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {processingId === n.id ? 'Processando...' : <><X size={14} /> Recusar</>}
                </button>
              </div>
            )}
          </div>
          
          {!isRead && n.type !== 'diplomacy' && (
            <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0 mt-2 animate-pulse shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
          )}
          {isRead && (
            <CheckCircle2 size={16} className="text-white/20 flex-shrink-0 mt-1.5" />
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col w-full pb-10">
      
      {/* BANNER FULL WIDTH */}
      <div className="relative w-full h-56 md:h-72">
        <img 
          src={bannerUrl} 
          alt="Banner" 
          className="w-full h-full object-cover" 
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-transparent to-transparent opacity-90" />
      </div>

      {/* ÁREA DO AVATAR E BALÃO */}
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 relative z-10 -mt-16 sm:-mt-20 mb-6">
        <div className="flex items-start gap-4">
          
          <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full border-4 border-[#0a0f18] bg-surface-card overflow-hidden shadow-2xl shrink-0 z-10">
            {leaderUrl ? (
              <img src={leaderUrl} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-5xl sm:text-6xl bg-black/40">
                {country.flag_emoji}
              </div>
            )}
          </div>

          <div className="bg-white text-slate-800 px-5 py-4 rounded-2xl shadow-xl mt-8 sm:mt-12 relative max-w-sm sm:max-w-md w-full">
            <div className="absolute -left-2 top-4 w-4 h-4 bg-white rotate-45" />
            
            <div className="flex justify-between items-end border-b border-slate-200 pb-2 mb-2">
              <h2 className="font-black text-lg text-slate-900 leading-tight uppercase truncate">
                {country.name}
              </h2>
              <span className="text-xs font-bold text-slate-500 uppercase tracking-widest shrink-0 ml-2">
                {country.capital}
              </span>
            </div>

            {country.motto ? (
              <p className="text-sm font-bold italic text-blue-600 leading-snug">
                "{country.motto}"
              </p>
            ) : (
              <p className="text-sm font-bold italic text-slate-400 leading-snug">
                Sem lema definido
              </p>
            )}
          </div>
          
        </div>
      </div>

      {/* CONTEÚDO DA PÁGINA */}
      <div className="flex flex-col gap-6 w-full max-w-5xl mx-auto px-4 sm:px-6">

        <div className="flex items-center gap-3 px-1 animate-in fade-in slide-in-from-left-4 duration-500">
          <div className="w-1.5 h-10 bg-primary rounded-full shadow-[0_0_10px_rgba(59,130,246,0.6)]" />
          <div className="flex flex-col">
            <h1 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight flex items-center gap-2">
              Bem-vindo, <span className="text-primary drop-shadow-[0_0_8px_rgba(59,130,246,0.4)]">{country.name}</span> 👋
            </h1>
            <p className="text-[10px] text-white/40 font-mono tracking-widest uppercase mt-0.5">
              Painel de Controle • Visão Geral
            </p>
          </div>
        </div>

        <div className="bg-surface-card border border-surface-border rounded-lg p-4 shadow-lg flex flex-col gap-3">
          <TrustBar 
            trust={(country as any).governability ?? 50} 
            label="Governabilidade" 
            color="bg-green-500" 
          />
        </div>

        <Divider />

        {stats && !loadingWorld ? (
          <WorldStatsCarousel stats={stats} />
        ) : (
          <StatsSkeleton />
        )}

        <Divider />

        {/* ✅ NOVO BOTÃO DE CONFIGURAÇÕES ADICIONADO AQUI */}
        <Link 
          href="/game/configuracoes" 
          className="flex items-center justify-between bg-surface-card border border-surface-border hover:border-primary/50 hover:bg-white/5 transition-all rounded-lg p-4 shadow-lg group"
        >
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary border border-primary/20 group-hover:scale-110 transition-transform shrink-0">
              <Settings size={20} />
            </div>
            <div className="flex flex-col text-left">
              <span className="text-white font-bold text-sm uppercase tracking-wider mb-0.5">Configurações</span>
              <span className="text-white/40 text-[10px] font-mono uppercase tracking-widest">Gerencie seu país, perfil e preferências</span>
            </div>
          </div>
          <ArrowRight size={18} className="text-white/30 group-hover:text-primary transition-colors group-hover:translate-x-1 shrink-0" />
        </Link>

        <Divider />

        <div className="flex flex-col">
          <div className="flex items-center justify-between mb-2 pl-1">
            <div className="flex items-center gap-2">
              <div className="w-1 h-3 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)] shrink-0" />
              <p className="text-[10px] font-bold tracking-widest text-white uppercase font-mono flex items-center gap-1.5">
                <BellRing size={14} className="text-primary" /> Briefing
              </p>
              {unreadCount > 0 && (
                <span className="bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full animate-pulse">
                  {unreadCount} novas
                </span>
              )}
            </div>
            
            <button 
              onClick={() => setShowBriefingModal(true)}
              className="text-[10px] font-bold text-primary hover:text-primary-light transition-colors flex items-center gap-1 bg-primary/10 hover:bg-primary/20 px-3 py-1.5 rounded-full uppercase tracking-wider"
            >
              Ver Todas <ArrowRight size={12} />
            </button>
          </div>

          <div className="bg-surface-card border border-surface-border rounded-lg p-4 shadow-lg">
            {loadingBriefing ? (
              <div className="h-20 animate-pulse bg-surface-input rounded-lg" />
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <Bell size={32} className="text-white/10 mb-2" />
                <p className="text-white/40 text-xs font-mono uppercase tracking-widest">Nenhuma notificação pendente</p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {notifications.slice(0, 1).map((n: any) => (
                  <NotificationCard key={n.id} n={n} isCompact={true} />
                ))}
              </div>
            )}
          </div>
        </div>

        <Divider />

        <div className="flex flex-col">
          <div className="flex items-center gap-2 mb-2 pl-1">
            <div className="w-1 h-3 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)] shrink-0" />
            <p className="text-[10px] font-bold tracking-widest text-white uppercase font-mono">Situação Diplomática</p>
          </div>

          <div className="bg-surface-card border border-surface-border rounded-lg p-4 shadow-lg grid grid-cols-1 sm:grid-cols-3 gap-4">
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
        </div>

        <Divider />

        <GlobalChat />

        <Divider />

        <div className="flex flex-col mt-2">
          <div className="flex items-center justify-between mb-3 pl-1">
            <div className="flex items-center gap-2">
              <div className="w-1 h-3 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)] shrink-0" />
              <p className="text-[10px] font-bold tracking-widest text-white uppercase font-mono">Minhas Guerras Ativas</p>
            </div>
            <Link href="/game/war" className="text-[10px] font-bold text-primary hover:text-primary-light transition-colors flex items-center gap-1 bg-primary/10 hover:bg-primary/20 px-3 py-1.5 rounded-full uppercase tracking-wider">
              Ver Todas <ArrowRight size={12} />
            </Link>
          </div>

          <div className="bg-surface-card border border-surface-border rounded-lg p-4 shadow-lg">
            {loadingWars ? (
              <div className="h-20 animate-pulse bg-surface-input rounded-lg" />
            ) : myWars.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <Swords size={32} className="text-white/10 mb-2" />
                <p className="text-white/40 text-xs font-mono uppercase tracking-widest">Em paz com todas as nações</p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {myWars.slice(0, 3).map((war: War) => {
                  const attDmg = war.damage_to_attacker || 0
                  const defDmg = war.damage_to_defender || 0
                  const totalDmg = attDmg + defDmg
                  const attPct = totalDmg === 0 ? 50 : Math.round((attDmg / totalDmg) * 100)
                  const defPct = totalDmg === 0 ? 50 : 100 - attPct

                  return (
                    <Link key={war.id} href="/game/war">
                      <div className="bg-surface-input border border-surface-border rounded-lg p-3 hover:border-primary/50 transition-colors flex flex-col gap-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <MapPin size={14} className="text-emerald-400" />
                            <span className="text-white font-bold text-xs uppercase tracking-wider">
                              Invasão: {war.defender_region?.name || 'Região Alvo'}
                            </span>
                          </div>
                          <span className="text-[9px] font-mono text-white/40 bg-black/40 px-2 py-0.5 rounded border border-white/5">
                            {war.terrain || 'Desconhecido'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4 text-[10px] font-mono mt-1">
                          <div className="flex items-center gap-1.5 flex-1 justify-end">
                            <span className="text-red-400 font-bold">{attPct}%</span>
                            <span className="text-white/60">{war.attacker?.name}</span>
                          </div>
                          <div className="w-1/3 h-1.5 bg-black/50 rounded-full overflow-hidden flex shrink-0">
                            <div style={{ width: `${attPct}%` }} className="h-full bg-red-500" />
                            <div style={{ width: `${defPct}%` }} className="h-full bg-blue-500" />
                          </div>
                          <div className="flex items-center gap-1.5 flex-1 justify-start">
                            <span className="text-white/60">{war.defender?.name}</span>
                            <span className="text-blue-400 font-bold">{defPct}%</span>
                          </div>
                        </div>
                      </div>
                    </Link>
                  )
                })}
                {myWars.length > 3 && (
                  <Link href="/game/war" className="text-center text-[10px] text-white/40 hover:text-white font-mono uppercase mt-1 transition-colors">
                    + {myWars.length - 3} outras guerras...
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>

      </div>

      {showBriefingModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1a2e] border border-surface-border rounded-xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-5 border-b border-surface-border bg-surface-card">
              <div className="flex items-center gap-2">
                <BellRing className="text-primary" size={24} />
                <h2 className="text-white font-bold text-xl">Briefing</h2> 
                {unreadCount > 0 && (
                  <span className="bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold ml-2">
                    {unreadCount} novas
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                {unreadCount > 0 && (
                  <button
                    onClick={markAllRead}
                    className="flex items-center justify-center gap-2 text-white/80 hover:text-white text-xs font-bold uppercase tracking-wider transition-colors bg-white/10 hover:bg-white/20 px-4 py-2 rounded-lg border border-white/10"
                  >
                    <Check size={16} /> Marcar todas como lidas
                  </button>
                )}
                <button onClick={() => setShowBriefingModal(false)} className="text-white/40 hover:text-white transition-colors bg-black/20 p-2 rounded-full shrink-0">
                  <X size={20} />
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto custom-scrollbar flex flex-col gap-4">
              {notifications.length === 0 ? (
                <div className="text-center py-16">
                  <Bell size={48} className="text-white/10 mx-auto mb-4" />
                  <p className="text-white/40 font-mono text-sm uppercase tracking-widest">Nenhuma notificação</p>
                </div>
              ) : (
                notifications.map((n: any) => (
                  <NotificationCard key={n.id} n={n} isCompact={false} />
                ))
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

function Divider() {
  return <div className="h-px bg-surface-border mx-2" />
}

function StatsSkeleton() {
  return (
    <div className="px-1">
      <div className="h-3 w-32 bg-surface-input border border-surface-border rounded mb-3 animate-pulse" />
      <div className="bg-surface-card border border-surface-border rounded-lg p-4 grid grid-cols-3 gap-2 shadow-lg">
        {[1,2,3].map(i => (
          <div key={i} className="flex flex-col items-center gap-2">
            <div className="h-5 w-12 bg-surface-input rounded animate-pulse" />
            <div className="h-2 w-8 bg-surface-border rounded animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  )
}