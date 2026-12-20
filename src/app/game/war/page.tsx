'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { useWar, War, WarParticipant } from '@/hooks/useWar'
import { useAuthStore } from '@/store/authStore'
import { formatNumber } from '@/utils/format'
import { supabase } from '@/lib/supabase/client'
import {
  Swords, X, Clock, MapPin, Users, ChevronDown, ChevronUp,
  Handshake, History, Trophy, ShieldAlert, Map as MapIcon, Shield, Flag
} from 'lucide-react'
import { AttackModal } from '@/components/war/AttackModal'

interface WarCardProps {
  war: War
  myCountryId: number
  defenderCoatUrl?: string | null
  onAttack: () => void
  onProposePeace: () => void
  onAcceptPeace: () => void
  onRejectPeace: () => void
  onLeaveWar: () => void
  onResolveWar: () => void
  peaceLoading: boolean
  contributions?: Record<string, number>
}

const FALLBACK_WAR_BANNER = 'https://beam-images.warnermediacdn.com/BEAM_LWM_DELIVERABLES/e93eb09f-ccbc-4f85-9b69-7655af5caccf/4cc5e40f44129249670d753e548ec5143b0c50d1.jpg?host=wbd-images.prod-vod.h264.io&partner=beamcom'

function formatTerrain(war: War): string {
  const region = war.defender_region
  if (!region) return 'Terreno não informado'
  const parts = [region.biome, region.relief]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
  if (region.is_coast === true) parts.push('costeiro')
  return parts.length > 0 ? parts.join(' · ') : 'Terreno não informado'
}

const participantDamage = (participant: WarParticipant): number =>
  Number(participant.damage_dealt ?? 0)

function isValidEmoji(value?: string | null): boolean {
  if (!value) return false
  return /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(value)
}

export default function WarPage() {
  const {
    myWars,
    worldWars,
    endedWars,
    combatXP,
    loading,
    proposePeace,
    respondPeace,
    leaveWar,
    annexRegion,
  } = useWar()

  const { country: myCountry } = useAuthStore()
  const [attackWar, setAttackWar] = useState<War | null>(null)
  const [feedback, setFeedback] = useState('')
  const [peaceLoading, setPeaceLoading] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [winnerWar, setWinnerWar] = useState<War | null>(null)
  const [resolving, setResolving] = useState(false)

  const [regionCoats, setRegionCoats] = useState<Record<string, string | null>>({})
  const [contributions, setContributions] = useState<Record<string, Record<string, number>>>({})

  const allWars = useMemo<War[]>(() => {
    const map = new Map<string, War>()
    const lists: War[][] = [myWars, worldWars, endedWars].filter(
      (list): list is War[] => Array.isArray(list)
    )
    for (const list of lists) {
      for (const w of list) {
        if (w?.id) map.set(w.id, w)
      }
    }
    return Array.from(map.values())
  }, [myWars, worldWars, endedWars])

  useEffect(() => {
    const ids = new Set<string>()
    for (const w of allWars) {
      if (w.defender_region_id) ids.add(w.defender_region_id)
      if (w.attacker_region_id) ids.add(w.attacker_region_id)
      const anyW = w as any
      if (anyW.region_id) ids.add(anyW.region_id)
      if (anyW.pledged_region_id) ids.add(anyW.pledged_region_id)
    }
    if (ids.size === 0) return

    let cancelled = false
    async function loadCoats() {
      const { data } = await supabase
        .from('regions')
        .select('id, coat_of_arms_source_url')
        .in('id', Array.from(ids))

      if (cancelled || !data) return
      const map: Record<string, string | null> = {}
      for (const r of data as { id: string; coat_of_arms_source_url: string | null }[]) {
        map[r.id] = r.coat_of_arms_source_url ?? null
      }
      setRegionCoats(map)
    }
    void loadCoats()
    return () => { cancelled = true }
  }, [allWars])

  useEffect(() => {
    const warIds = allWars.map(w => w.id).filter(Boolean)
    if (warIds.length === 0) return

    let cancelled = false
    async function loadContributions() {
      const { data } = await supabase
        .from('war_attacks')
        .select('war_id, participant_id, total_damage')
        .in('war_id', warIds)

      if (cancelled || !data) return
      const acc: Record<string, Record<string, number>> = {}
      for (const row of data as { war_id: string; participant_id: string | null; total_damage: number | null }[]) {
        if (!row.participant_id) continue
        if (!acc[row.war_id]) acc[row.war_id] = {}
        acc[row.war_id][row.participant_id] = (acc[row.war_id][row.participant_id] ?? 0) + Number(row.total_damage ?? 0)
      }
      setContributions(acc)
    }
    void loadContributions()
    return () => { cancelled = true }
  }, [allWars])

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  async function handleProposePeace(warId: string) {
    setPeaceLoading(warId)
    const result = await proposePeace(warId)
    setFeedback(result.success ? 'Proposta de paz enviada.' : (result.error ?? 'Erro ao propor paz.'))
    setPeaceLoading(null)
  }

  async function handleAcceptPeace(warId: string) {
    setPeaceLoading(warId)
    const result = await respondPeace(warId, true)
    setFeedback(result.success ? 'Paz aceita. Guerra encerrada.' : (result.error ?? 'Erro ao aceitar paz.'))
    setPeaceLoading(null)
  }

  async function handleRejectPeace(warId: string) {
    setPeaceLoading(warId)
    const result = await respondPeace(warId, false)
    setFeedback(result.success ? 'Paz recusada. A guerra continua.' : (result.error ?? 'Erro ao recusar paz.'))
    setPeaceLoading(null)
  }

  async function handleLeaveWar(warId: string) {
    setPeaceLoading(warId)
    const result = await leaveWar(warId)
    setFeedback(result.success ? (result.message ?? 'Você saiu da guerra.') : (result.error ?? 'Erro ao sair da guerra.'))
    setPeaceLoading(null)
  }

  async function handleAnnexWar() {
    if (!winnerWar) return
    setResolving(true)
    const result = await annexRegion(winnerWar.id)
    setFeedback(result.success ? 'Região anexada com sucesso.' : (result.error ?? 'Erro ao anexar a região.'))
    if (result.success) setWinnerWar(null)
    setResolving(false)
  }

  const renderWarCard = (war: War) => (
    <WarCard
      key={war.id}
      war={war}
      myCountryId={Number(myCountry?.id ?? 0)}
      defenderCoatUrl={
        regionCoats[war.defender_region_id] ??
        war.defender_region?.coat_of_arms_source_url ??
        null
      }
      contributions={contributions[war.id]}
      onAttack={() => setAttackWar(war)}
      onProposePeace={() => void handleProposePeace(war.id)}
      onAcceptPeace={() => void handleAcceptPeace(war.id)}
      onRejectPeace={() => void handleRejectPeace(war.id)}
      onLeaveWar={() => void handleLeaveWar(war.id)}
      onResolveWar={() => setWinnerWar(war)}
      peaceLoading={peaceLoading === war.id}
    />
  )

  const myWarsIds = new Set(myWars.map(w => w.id))
  const otherWorldWars = worldWars.filter(w => !myWarsIds.has(w.id))

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* CABEÇALHO */}
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
            <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
            <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Swords size={13} className="text-primary" /> GUERRA
              </span>
              {combatXP && (
                <span className="text-[10px] font-mono text-white/50 normal-case tracking-normal">
                  XP Militar: <span className="font-bold text-primary">{combatXP.experience ?? 0}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {feedback && (
          <div className="flex items-center justify-between rounded-sm border border-[#1B2A44] bg-[#0B1220] px-3 py-2 text-xs text-white shadow-lg">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback('')} className="ml-3 text-white/50 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {/* SUAS GUERRAS (inclui awaiting_resolution onde você é vencedor) */}
        {myWars.length > 0 && (
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
              <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
              <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1">
                SUAS GUERRAS ({myWars.length})
              </div>
            </div>
            <div className="flex flex-col gap-2">
              {myWars.map(renderWarCard)}
            </div>
          </div>
        )}

        {/* GUERRAS NO MUNDO (excluindo as suas para não duplicar) */}
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
            <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
            <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1">
              GUERRAS NO MUNDO ({otherWorldWars.length})
            </div>
          </div>

          {otherWorldWars.length === 0 ? (
            <div className="rounded-sm border border-[#1B2A44] bg-[#0B1220] p-6 text-center shadow-lg">
              <Shield size={40} className="mx-auto mb-2 text-white/20" />
              <p className="text-xs font-mono uppercase tracking-widest text-white/40">
                Nenhuma outra guerra ativa no momento.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {otherWorldWars.map(renderWarCard)}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowHistory(true)}
          className="mt-1 flex w-full items-center justify-center gap-2 rounded-sm border border-[#1B2A44] bg-[#0B1220] py-2.5 text-[11px] font-bold uppercase tracking-widest text-white/80 transition-colors hover:border-primary/50 hover:text-white shadow-lg"
        >
          <History size={15} className="text-primary" /> HISTÓRICO DE GUERRA
        </button>

      </div>

      {attackWar && (
        <AttackModal
          warId={attackWar.id}
          countryId={Number(myCountry?.id ?? 0)}
          originRegionId={Number(attackWar.attacker_id) === Number(myCountry?.id) ? attackWar.attacker_region_id : attackWar.defender_region_id}
          targetRegionId={Number(attackWar.attacker_id) === Number(myCountry?.id) ? attackWar.defender_region_id : attackWar.attacker_region_id}
          onClose={() => setAttackWar(null)}
          onSuccess={() => {
            setAttackWar(null)
            setFeedback('Ataque enviado com sucesso.')
          }}
        />
      )}

      {winnerWar && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md">
          <div className="w-full max-w-md overflow-hidden rounded-sm border border-yellow-500/30 bg-[#0B1220] text-center shadow-2xl">
            <div className="relative bg-gradient-to-b from-yellow-900/30 to-transparent p-6 pb-4">
              <button type="button" onClick={() => setWinnerWar(null)} className="absolute right-3 top-3 text-white/40 hover:text-white">
                <X size={18} />
              </button>
              <Trophy size={48} className="mx-auto mb-3 text-yellow-400" />
              <h2 className="text-lg font-black uppercase tracking-widest text-white">Vitória Absoluta!</h2>
              <p className="mt-1 text-xs text-yellow-200/60">O seu país dominou o campo de batalha.</p>
            </div>
            <div className="p-4 pt-2">
              <div className="mb-4 rounded-sm border border-[#1B2A44] bg-black/40 p-3">
                <p className="mb-1 text-[10px] uppercase tracking-widest text-white/50">Região conquistada</p>
                <p className="flex items-center justify-center gap-2 text-base font-bold text-white">
                  <MapPin className="text-primary" size={18} />
                  {winnerWar.winner_side === 'attacker'
                    ? winnerWar.defender_region?.name
                    : winnerWar.attacker_region?.name ?? 'Região em disputa'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleAnnexWar()}
                disabled={resolving}
                className="flex w-full items-center justify-center gap-2 rounded-sm bg-yellow-600 py-3 text-sm font-black uppercase tracking-wider text-black hover:bg-yellow-500 disabled:opacity-50"
              >
                {resolving ? 'Anexando...' : <><MapIcon size={18} /> ANEXAR TERRITÓRIO</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {showHistory && (
        <HistoryModal wars={endedWars} onClose={() => setShowHistory(false)} />
      )}
    </div>
  )
}

function WarCard({
  war,
  myCountryId,
  defenderCoatUrl,
  contributions,
  onAttack,
  onProposePeace,
  onAcceptPeace,
  onRejectPeace,
  onLeaveWar,
  onResolveWar,
  peaceLoading,
}: WarCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [timeLeft, setTimeLeft] = useState('')
  const [cooldownLeft, setCooldownLeft] = useState('')
  const [canAttack, setCanAttack] = useState(true)

  const isAttacker = Number(war.attacker_id) === myCountryId
  const isDefender = Number(war.defender_id) === myCountryId
  const participant = war.participants?.find((item) => Number(item.country_id) === myCountryId)
  const isAllyAttacker = participant?.side === 'attacker' && participant.role === 'ally'
  const isAllyDefender = participant?.side === 'defender' && participant.role === 'ally'
  const isAttackerSide = isAttacker || isAllyAttacker
  const isDefenderSide = isDefender || isAllyDefender
  const isPrimary = isAttacker || isDefender
  const isFighting = isPrimary || isAllyAttacker || isAllyDefender
  const isWinner = war.status === 'awaiting_resolution' && Number(war.winner_id) === myCountryId
  const isResolving = war.status === 'awaiting_resolution' && !isWinner

  const pendingPeaceFrom = war.pending_peace_from ?? null
  const hasPendingPeace = pendingPeaceFrom != null
  const enemyProposedPeace = hasPendingPeace && Number(pendingPeaceFrom) !== myCountryId
  const weProposedPeace = hasPendingPeace && Number(pendingPeaceFrom) === myCountryId

  useEffect(() => {
    if (!war.ends_at || war.status !== 'active') return
    const interval = window.setInterval(() => {
      const difference = new Date(war.ends_at as string).getTime() - Date.now()
      if (difference <= 0) {
        setTimeLeft('ENCERRANDO...')
        window.clearInterval(interval)
        return
      }
      const hours = Math.floor(difference / (1000 * 60 * 60))
      const minutes = Math.floor((difference / 1000 / 60) % 60)
      const seconds = Math.floor((difference / 1000) % 60)
      setTimeLeft(`${hours}h ${minutes}m ${seconds}s`)
    }, 1000)
    return () => window.clearInterval(interval)
  }, [war.ends_at, war.status])

  useEffect(() => {
    if (!participant?.last_attack_at || war.status !== 'active') {
      setCanAttack(true)
      setCooldownLeft('')
      return
    }
    const interval = window.setInterval(() => {
      const nextAttack = new Date(participant.last_attack_at as string).getTime() + 60 * 60 * 1000
      const difference = nextAttack - Date.now()
      if (difference <= 0) {
        setCanAttack(true)
        setCooldownLeft('')
        window.clearInterval(interval)
        return
      }
      setCanAttack(false)
      const minutes = Math.floor((difference / 1000 / 60) % 60)
      const seconds = Math.floor((difference / 1000) % 60)
      setCooldownLeft(`${minutes}m ${seconds}s`)
    }, 1000)
    return () => window.clearInterval(interval)
  }, [participant?.last_attack_at, war.status])

  const attackerDamage = war.damage_to_attacker ?? 0
  const defenderDamage = war.damage_to_defender ?? 0
  const totalDamage = attackerDamage + defenderDamage
  const attackerPercentage = totalDamage === 0 ? 50 : Math.round((attackerDamage / totalDamage) * 100)
  const defenderPercentage = 100 - attackerPercentage
  const region = war.defender_region
  const regionImage = region?.image_url ?? FALLBACK_WAR_BANNER
  const coatOfArmsUrl = defenderCoatUrl ?? region?.coat_of_arms_source_url ?? null

  const contribEntries = useMemo(() => {
    if (!contributions || !war.participants) return []
    const map = new Map<string, { name: string; side: string; damage: number; participantId: string }>()
    for (const p of war.participants) {
      const pid = p.id ?? ''
      const dmg = contributions[pid] ?? 0
      map.set(pid, {
        participantId: pid,
        name: p.country?.name ?? `País ${p.country_id}`,
        side: p.side ?? '—',
        damage: dmg,
      })
    }
    return Array.from(map.values()).sort((a, b) => b.damage - a.damage)
  }, [contributions, war.participants])

  const showContrib = contribEntries.some(e => e.damage > 0)

  return (
    <article className={`relative overflow-hidden rounded-sm border bg-[#0B1220] shadow-lg ${isWinner ? 'border-yellow-500/50' : 'border-[#1B2A44]'}`}>
      {/* BANNER DA REGIÃO */}
      <div className="relative h-36 md:h-40 w-full">
        <img
          src={regionImage}
          alt={`Região ${region?.name ?? 'sob ataque'}`}
          className="h-full w-full object-cover opacity-75"
          onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_WAR_BANNER }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-black/30 to-transparent" />

        <div className="absolute inset-x-0 top-2.5 flex items-start justify-between gap-2 px-3">
          <div className="flex items-center gap-2.5 rounded-sm border border-white/10 bg-black/65 px-2.5 py-1.5 backdrop-blur-sm">
            {region?.id ? (
              <Link
                href={`/game/regiao/${region.id}`}
                className="w-9 h-9 rounded-full border border-primary/50 bg-black/80 flex items-center justify-center overflow-hidden shrink-0 p-0.5 hover:border-primary transition-colors"
                onClick={(e) => e.stopPropagation()}
              >
                {coatOfArmsUrl ? (
                  <img src={coatOfArmsUrl} alt={`Brasão de ${region.name ?? 'região'}`} className="w-full h-full object-contain drop-shadow" />
                ) : (
                  <MapPin size={15} className="text-primary" />
                )}
              </Link>
            ) : (
              <div className="w-9 h-9 rounded-full border border-primary/50 bg-black/80 flex items-center justify-center overflow-hidden shrink-0 p-0.5">
                {coatOfArmsUrl ? (
                  <img src={coatOfArmsUrl} alt="Brasão" className="w-full h-full object-contain drop-shadow" />
                ) : (
                  <MapPin size={15} className="text-primary" />
                )}
              </div>
            )}

            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-widest text-white/60">Região sob ataque</p>
              {region?.id ? (
                <Link href={`/game/regiao/${region.id}`} className="block text-sm md:text-base font-black text-white truncate leading-tight hover:text-primary transition-colors">
                  {region.name ?? 'Região alvo'}
                </Link>
              ) : (
                <p className="text-sm md:text-base font-black text-white truncate leading-tight">{region?.name ?? 'Região alvo'}</p>
              )}
              <p className="text-[10px] text-white/70 truncate">{formatTerrain(war)}</p>
            </div>
          </div>

          <div className={`flex items-center gap-1 rounded-sm border px-2.5 py-1 text-[10px] font-mono backdrop-blur-md ${
            war.status === 'awaiting_resolution'
              ? 'border-yellow-500/50 bg-yellow-500/20 text-yellow-400'
              : 'border-white/20 bg-black/80 text-white'
          }`}>
            <Clock size={12} />
            {war.status === 'awaiting_resolution' ? 'Aguardando resolução' : timeLeft || '72:00:00'}
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-2 flex justify-between px-3 text-[10px] font-black uppercase tracking-wider">
          <Link href={`/game/pais/${war.attacker_id}`} className="text-red-300 truncate max-w-[48%] hover:underline" onClick={(e) => e.stopPropagation()}>
            Atacante: {war.attacker?.name}
          </Link>
          <Link href={`/game/pais/${war.defender_id}`} className="text-primary truncate max-w-[48%] text-right hover:underline" onClick={(e) => e.stopPropagation()}>
            Defensor: {war.defender?.name}
          </Link>
        </div>
      </div>

      <div className="relative z-10 p-3">

        <div className="mb-2.5 flex items-start justify-between">
          <span className={`inline-block rounded-sm border px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${
            isAttackerSide
              ? 'border-red-500/30 bg-red-500/20 text-red-400'
              : isDefenderSide
                ? 'border-primary/30 bg-primary/20 text-primary'
                : 'border-white/15 bg-white/5 text-white/50'
          }`}>
            {isAttacker ? 'Você é o atacante' : isDefender ? 'Você é o defensor'
              : isAllyAttacker ? 'Aliado do atacante' : isAllyDefender ? 'Aliado do defensor' : 'Espectador'}
          </span>
        </div>

        <div className="mb-3.5">
          <div className="mb-1.5 flex h-2.5 w-full overflow-hidden rounded-sm bg-black/50 shadow-inner">
            <div style={{ width: `${attackerPercentage}%` }} className="h-full bg-red-500" />
            <div style={{ width: `${defenderPercentage}%` }} className="h-full bg-primary" />
          </div>
          <div className="flex justify-between px-0.5 text-[11px] font-mono">
            <span className="font-bold text-red-400">{formatNumber(attackerDamage)} dano</span>
            <span className="font-bold text-primary">{formatNumber(defenderDamage)} dano</span>
          </div>
          <div className="text-center text-[10px] font-mono text-white/40 mt-0.5">
            Total: {formatNumber(totalDamage)} dano
          </div>
        </div>

        <div className="mb-3 flex items-center justify-center gap-8 sm:gap-12 rounded-sm border border-[#1B2A44] bg-black/30 p-3">
          <Link href={`/game/pais/${war.attacker_id}`} onClick={(e) => e.stopPropagation()} className="hover:opacity-80 transition-opacity">
            <CountryBadge name={war.attacker?.name} flagUrl={war.attacker?.flag_url} flagEmoji={war.attacker?.flag_emoji} side="attacker" />
          </Link>
          <div className="text-xs font-black italic text-white/30">VS</div>
          <Link href={`/game/pais/${war.defender_id}`} onClick={(e) => e.stopPropagation()} className="hover:opacity-80 transition-opacity">
            <CountryBadge name={war.defender?.name} flagUrl={war.defender?.flag_url} flagEmoji={war.defender?.flag_emoji} side="defender" />
          </Link>
        </div>

        {showContrib && (
          <div className="mb-3 rounded-sm border border-[#1B2A44] bg-black/30 p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/50 mb-1.5 flex items-center gap-1.5">
              <Swords size={11} className="text-primary" /> Contribuição de dano
            </p>
            <div className="flex flex-col gap-1">
              {contribEntries.filter(e => e.damage > 0).map((e) => {
                const pct = totalDamage > 0 ? Math.round((e.damage / totalDamage) * 100) : 0
                return (
                  <div key={e.participantId} className="flex items-center gap-2">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${e.side === 'attacker' ? 'bg-red-400' : 'bg-primary'}`} />
                    <span className="text-[10px] font-mono text-white/70 truncate flex-1">{e.name}</span>
                    <div className="w-20 h-1.5 bg-black/50 rounded-sm overflow-hidden shrink-0">
                      <div style={{ width: `${pct}%` }} className={`h-full ${e.side === 'attacker' ? 'bg-red-500' : 'bg-primary'}`} />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-white w-16 text-right shrink-0">
                      {formatNumber(e.damage)}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setIsExpanded((value) => !value)}
          className="mb-3 flex w-full items-center justify-center gap-2 rounded-sm border border-[#1B2A44] bg-[#101A2E] py-2 text-[11px] font-bold uppercase tracking-wider text-white/60 hover:text-white transition-colors"
        >
          <Users size={13} /> {isExpanded ? 'Ocultar aliados' : 'Ver aliados'}
          {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>

        {isExpanded && (
          <AlliesPanel
            participants={war.participants ?? []}
            contributions={contributions}
            totalDamage={totalDamage}
          />
        )}

        {isPrimary && enemyProposedPeace && (
          <div className="mb-3 rounded-sm border border-yellow-500/30 bg-yellow-500/10 p-2.5 text-center">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-yellow-400">
              O inimigo propôs paz.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={onAcceptPeace} disabled={peaceLoading}
                className="flex-1 rounded-sm bg-emerald-600 py-2 text-[10px] font-bold uppercase tracking-wider text-white hover:bg-emerald-500 disabled:opacity-50">
                ACEITAR
              </button>
              <button type="button" onClick={onRejectPeace} disabled={peaceLoading}
                className="flex-1 rounded-sm bg-red-600 py-2 text-[10px] font-bold uppercase tracking-wider text-white hover:bg-red-500 disabled:opacity-50">
                RECUSAR
              </button>
            </div>
          </div>
        )}

        {isPrimary && weProposedPeace && (
          <div className="mb-3 rounded-sm border border-primary/30 bg-primary/10 p-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-primary">
            Proposta de paz enviada. Aguardando resposta do inimigo.
          </div>
        )}

        {isWinner ? (
          <button type="button" onClick={onResolveWar}
            className="flex w-full items-center justify-center gap-2 rounded-sm bg-gradient-to-r from-yellow-600 to-yellow-400 py-3 text-sm font-black uppercase tracking-wider text-black">
            <Trophy size={18} /> ESCOLHER DESTINO DA GUERRA
          </button>
        ) : isResolving ? (
          <div className="rounded-sm border border-yellow-500/20 bg-yellow-900/20 p-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-yellow-400">
            O vencedor está decidindo o destino da região...
          </div>
        ) : isFighting && war.status === 'active' ? (
          <div className="flex gap-2">
            <button type="button" onClick={onAttack} disabled={!canAttack}
              className="flex-1 rounded-sm bg-red-600 hover:bg-red-500 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow disabled:opacity-40 disabled:cursor-not-allowed">
              <Swords size={15} className="mr-1.5 inline" />
              {canAttack ? 'Atacar' : `Aguarde ${cooldownLeft}`}
            </button>
            {isPrimary ? (
              <button type="button" onClick={onProposePeace} disabled={peaceLoading || hasPendingPeace}
                className="flex-1 rounded-sm border border-[#1B2A44] bg-[#101A2E] py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed">
                <Handshake size={15} className="mr-1.5 inline" /> Propor paz
              </button>
            ) : (
              <button type="button" onClick={onLeaveWar} disabled={peaceLoading}
                className="flex-1 rounded-sm border border-red-500/30 bg-red-900/30 py-2.5 text-xs font-bold uppercase tracking-wider text-red-200 hover:bg-red-900/50 disabled:opacity-50">
                <ShieldAlert size={15} className="mr-1.5 inline" /> Sair da guerra
              </button>
            )}
          </div>
        ) : null}
      </div>
    </article>
  )
}

function CountryBadge({
  name, flagUrl, flagEmoji, side,
}: {
  name?: string
  flagUrl?: string | null
  flagEmoji?: string | null
  side: 'attacker' | 'defender'
}) {
  return (
    <div className="flex flex-col items-center min-w-[76px]">
      <div className={`h-10 w-10 overflow-hidden rounded-full border-2 ${
        side === 'attacker' ? 'border-red-500/50' : 'border-primary/50'
      } bg-black/50 flex items-center justify-center`}>
        {flagUrl ? (
          <img src={flagUrl} alt={`Bandeira de ${name ?? 'país'}`} className="h-full w-full object-cover" />
        ) : isValidEmoji(flagEmoji) ? (
          <span className="text-xl leading-none">{flagEmoji}</span>
        ) : (
          <Flag size={16} className="text-white/40" />
        )}
      </div>
      <p className="mt-1 text-center text-[10px] font-bold text-white truncate max-w-[96px]">
        {name ?? 'País'}
      </p>
    </div>
  )
}

function AlliesPanel({
  participants,
  contributions,
  totalDamage,
}: {
  participants: WarParticipant[]
  contributions?: Record<string, number>
  totalDamage: number
}) {
  const attackerSide = participants.filter((p) => p.side === 'attacker')
  const defenderSide = participants.filter((p) => p.side === 'defender')

  const damageOf = (p: WarParticipant) => {
    const pid = p.id ?? ''
    const fromMap = contributions?.[pid]
    if (typeof fromMap === 'number') return fromMap
    return participantDamage(p)
  }

  const renderRow = (p: WarParticipant) => {
    const name = p.country?.name ?? `País ${p.country_id}`
    const isPrimary = p.role !== 'ally'
    const dmg = damageOf(p)
    const pct = totalDamage > 0 ? Math.round((dmg / totalDamage) * 100) : 0
    return (
      <div
        key={p.id ?? p.country_id}
        className={`flex items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 ${isPrimary ? 'bg-white/10' : 'bg-white/5'}`}
      >
        <span className="truncate text-white/80">
          {name}
          {isPrimary && (
            <span className="ml-1.5 text-[9px] uppercase tracking-wider text-white/40">principal</span>
          )}
        </span>
        <span className="flex items-center gap-2 shrink-0">
          <span className="text-[9px] font-mono text-white/40">{pct}%</span>
          <span className="font-mono font-bold text-white">
            {formatNumber(dmg)} dano
          </span>
        </span>
      </div>
    )
  }

  return (
    <div className="mb-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
      <div className="rounded-sm border border-red-500/20 bg-red-500/5 p-2.5 text-[11px]">
        <p className="text-[9px] font-bold uppercase tracking-widest text-red-400 mb-1.5 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-red-400" /> Atacante ({attackerSide.length})
        </p>
        <div className="space-y-1">
          {attackerSide.length === 0 ? (
            <p className="text-[10px] font-mono text-white/40 italic">Sem participantes.</p>
          ) : (
            attackerSide.map(renderRow)
          )}
        </div>
      </div>

      <div className="rounded-sm border border-primary/20 bg-primary/5 p-2.5 text-[11px]">
        <p className="text-[9px] font-bold uppercase tracking-widest text-primary mb-1.5 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Defensor ({defenderSide.length})
        </p>
        <div className="space-y-1">
          {defenderSide.length === 0 ? (
            <p className="text-[10px] font-mono text-white/40 italic">Sem participantes.</p>
          ) : (
            defenderSide.map(renderRow)
          )}
        </div>
      </div>
    </div>
  )
}

function HistoryModal({ wars, onClose }: { wars: War[]; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[85vh] w-full max-w-2xl flex-col rounded-sm border border-[#1B2A44] bg-[#0B1220] p-4 shadow-2xl">
        <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded-sm bg-black/30 p-1.5 text-white/40 hover:text-white">
          <X size={18} />
        </button>
        <div className="mb-4 flex items-center gap-1.5 border-b border-[#1B2A44] pb-2">
          <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
          <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-white">
            <History size={13} className="text-primary" /> HISTÓRICO DE GUERRAS
          </h2>
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto pr-1">
          {wars.length === 0 ? (
            <p className="py-6 text-center text-xs font-mono text-white/40">Nenhuma guerra encerrada ainda.</p>
          ) : (
            wars.map((war) => (
              <div key={war.id} className="flex flex-col gap-2.5 rounded-sm border border-[#1B2A44] bg-black/30 p-3">
                <div className="flex items-center justify-between border-b border-[#1B2A44] pb-1.5 text-[10px] font-bold uppercase tracking-wider text-white/40">
                  <span>{new Date(war.started_at).toLocaleDateString('pt-BR')}</span>
                  <span className="rounded-sm border border-primary/30 bg-primary/10 px-2 py-0.5 text-primary">
                    {!war.winner_id || war.status === 'peace' ? 'Acordo de paz' : 'Encerrada'}
                  </span>
                </div>
                <div className="flex items-center justify-center gap-8 py-1">
                  <CountryBadge name={war.attacker?.name} flagUrl={war.attacker?.flag_url} flagEmoji={war.attacker?.flag_emoji} side="attacker" />
                  <span className="text-xs font-black italic text-white/20">VS</span>
                  <CountryBadge name={war.defender?.name} flagUrl={war.defender?.flag_url} flagEmoji={war.defender?.flag_emoji} side="defender" />
                </div>
                <div className="flex justify-between rounded-sm bg-white/5 px-2.5 py-1.5 text-[10px] font-mono text-white/60">
                  <span>Dano atacante: <strong className="text-red-400">{formatNumber(war.damage_to_attacker ?? 0)}</strong></span>
                  <span>Dano defensor: <strong className="text-primary">{formatNumber(war.damage_to_defender ?? 0)}</strong></span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}