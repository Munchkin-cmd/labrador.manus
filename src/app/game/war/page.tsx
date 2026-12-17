'use client'

import { useState, useEffect } from 'react'
import { useWar, War, WarParticipant } from '@/hooks/useWar'
import { useAuthStore } from '@/store/authStore'
import { formatNumber } from '@/utils/format'
import { Swords, X, Clock, MapPin, Users, ChevronDown, ChevronUp, Handshake, History, Trophy, ShieldAlert, Map, Shield } from 'lucide-react'
import { AttackModal } from '@/components/war/AttackModal'

interface WarCardProps {
  war: War
  myCountryId: number
  onAttack: () => void
  onProposePeace: () => void
  onAcceptPeace: () => void
  onRejectPeace: () => void
  onLeaveWar: () => void
  onResolveWar: () => void
  peaceLoading: boolean
}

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

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-6 px-4 pb-10 pt-68">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-white">
            <Swords className="text-primary" size={24} /> Guerra
          </h1>
          {combatXP && (
            <p className="mt-1 text-xs text-white/40">
              XP Militar: <span className="font-bold text-primary">{combatXP.experience ?? 0}</span>
            </p>
          )}
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-surface-border bg-surface-card p-3 text-sm text-white">
          {feedback}
          <button type="button" onClick={() => setFeedback('')} className="ml-3 text-white/50 hover:text-white">
            <X size={15} className="inline" />
          </button>
        </div>
      )}

      <section>
        <p className="mb-3 text-xs font-bold uppercase tracking-widest text-white/40">
          Guerras no mundo ({worldWars.length})
        </p>
        {worldWars.length === 0 ? (
          <div className="rounded-xl border border-surface-border bg-surface-card p-8 text-center">
            <Shield size={48} className="mx-auto mb-3 text-white/30" />
            <p className="text-sm text-white/40">Nenhuma guerra ativa no momento.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {worldWars.map((war) => (
              <WarCard
                key={war.id}
                war={war}
                myCountryId={Number(myCountry?.id ?? 0)}
                onAttack={() => setAttackWar(war)}
                onProposePeace={() => void handleProposePeace(war.id)}
                onAcceptPeace={() => void handleAcceptPeace(war.id)}
                onRejectPeace={() => void handleRejectPeace(war.id)}
                onLeaveWar={() => void handleLeaveWar(war.id)}
                onResolveWar={() => setWinnerWar(war)}
                peaceLoading={peaceLoading === war.id}
              />
            ))}
          </div>
        )}
      </section>

      <button
        type="button"
        onClick={() => setShowHistory(true)}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-surface-border bg-surface-card py-4 text-sm font-bold text-white transition-colors hover:bg-white/5"
      >
        <History size={18} className="text-white/60" /> HISTÓRICO DE GUERRA
      </button>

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
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-yellow-500/30 bg-[#1a1a2e] text-center shadow-2xl">
            <div className="relative bg-gradient-to-b from-yellow-900/40 to-transparent p-8 pb-4">
              <button type="button" onClick={() => setWinnerWar(null)} className="absolute right-4 top-4 text-white/40 hover:text-white">
                <X size={20} />
              </button>
              <Trophy size={64} className="mx-auto mb-4 text-yellow-400" />
              <h2 className="text-2xl font-black uppercase tracking-widest text-white">Vitória Absoluta!</h2>
              <p className="mt-2 text-sm text-yellow-200/60">O seu país dominou o campo de batalha.</p>
            </div>
            <div className="p-6 pt-2">
              <div className="mb-6 rounded-xl border border-white/10 bg-black/40 p-4">
                <p className="mb-2 text-xs uppercase tracking-widest text-white/50">Região conquistada</p>
                <p className="flex items-center justify-center gap-2 text-xl font-bold text-white">
                  <MapPin className="text-emerald-400" size={20} />
                  {winnerWar.winner_side === 'attacker' ? winnerWar.defender_region?.name : winnerWar.attacker_region?.name ?? 'Região em disputa'}
                </p>
              </div>
              <button type="button" onClick={() => void handleAnnexWar()} disabled={resolving} className="flex w-full items-center justify-center gap-2 rounded-xl bg-yellow-600 py-4 font-black text-black hover:bg-yellow-500 disabled:opacity-50">
                {resolving ? 'Anexando...' : <><Map size={20} /> ANEXAR TERRITÓRIO</>}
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
  const isPrimary = isAttacker || isDefender
  const isFighting = isPrimary || isAllyAttacker || isAllyDefender
  const isWinner = war.status === 'awaiting_resolution' && Number(war.winner_id) === myCountryId
  const isResolving = war.status === 'awaiting_resolution' && !isWinner

  useEffect(() => {
    if (!war.ends_at || war.status !== 'active') return
    const interval = window.setInterval(() => {
      const difference = new Date(war.ends_at).getTime() - Date.now()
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

  const attackerDamage = war.damage_to_defender ?? 0
  const defenderDamage = war.damage_to_attacker ?? 0
  const totalDamage = attackerDamage + defenderDamage
  const attackerPercentage = totalDamage === 0 ? 50 : Math.round((attackerDamage / totalDamage) * 100)
  const defenderPercentage = 100 - attackerPercentage
  const region = war.defender_region
  const regionImage = region?.image_url ?? 'https://images.unsplash.com/photo-1522893272322-72720b5e3e05?q=80&w=1000&auto=format&fit=crop'

  return (
    <article className={`relative overflow-hidden rounded-2xl border bg-[#151526] shadow-2xl ${isWinner ? 'border-yellow-500/50' : 'border-surface-border'}`}>
      <div className="relative h-40 w-full">
        <img src={regionImage} alt={`Região ${region?.name ?? 'sob ataque'}`} className="h-full w-full object-cover opacity-70" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#151526] via-black/20 to-transparent" />
        <div className="absolute inset-x-0 top-3 flex items-start justify-between px-4">
          <div className="max-w-[65%] rounded-lg bg-black/55 px-3 py-2 backdrop-blur-sm">
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/60">Região sob ataque</p>
            <p className="text-lg font-black text-white">{region?.name ?? 'Região alvo'}</p>
            <p className="text-[11px] text-white/70">{formatTerrain(war)}</p>
          </div>
          <div className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono text-white backdrop-blur-md ${war.status === 'awaiting_resolution' ? 'border-yellow-500/50 bg-yellow-500/20 text-yellow-400' : 'border-white/20 bg-black/80'}`}>
            <Clock size={14} />
            {war.status === 'awaiting_resolution' ? 'Aguardando resolução' : timeLeft || '72:00:00'}
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-3 flex justify-between px-5 text-xs font-black uppercase tracking-wider">
          <span className="text-red-300">Atacante: {war.attacker?.name}</span>
          <span className="text-blue-300">Defensor: {war.defender?.name}</span>
        </div>
      </div>

      <div className="relative z-10 px-5 pb-5">
        <div className="-mt-1 mb-4 flex items-start justify-between">
          <div>
            <span className={`${isFighting ? 'border-red-500/30 bg-red-500/20 text-red-400' : 'border-blue-500/30 bg-blue-500/20 text-blue-400'} inline-block rounded border px-2 py-0.5 text-[10px] font-black uppercase tracking-wider`}>
              {isAttacker ? 'Você é o atacante' : isDefender ? 'Você é o defensor' : isAllyAttacker ? 'Aliado do atacante' : isAllyDefender ? 'Aliado do defensor' : 'Espectador'}
            </span>
          </div>
        </div>

        <div className="mb-5">
          <div className="mb-2 flex h-3 w-full overflow-hidden rounded-full bg-black/50 shadow-inner">
            <div style={{ width: `${attackerPercentage}%` }} className="h-full bg-red-500" />
            <div style={{ width: `${defenderPercentage}%` }} className="h-full bg-blue-500" />
          </div>
          <div className="flex justify-between px-1 text-xs">
            <span className="font-bold text-red-400">{formatNumber(attackerDamage)} dano</span>
            <span className="font-bold text-blue-400">{formatNumber(defenderDamage)} dano</span>
          </div>
        </div>

        <div className="mb-4 flex items-center justify-between rounded-xl border border-surface-border bg-black/30 p-3">
          <CountryBadge name={war.attacker?.name} flagUrl={war.attacker?.flag_url} flagEmoji={war.attacker?.flag_emoji} side="attacker" />
          <div className="text-xs font-black italic text-white/30">VS</div>
          <CountryBadge name={war.defender?.name} flagUrl={war.defender?.flag_url} flagEmoji={war.defender?.flag_emoji} side="defender" />
        </div>

        <button type="button" onClick={() => setIsExpanded((value) => !value)} className="mb-4 flex w-full items-center justify-center gap-2 rounded-lg bg-white/5 py-2 text-xs font-bold text-white/50 hover:text-white/80">
          <Users size={14} /> {isExpanded ? 'Ocultar aliados' : 'Ver aliados'}
          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        {isExpanded && <AlliesPanel participants={war.participants ?? []} />}

        {isPrimary && war.pending_peace_from !== null && Number(war.pending_peace_from) !== myCountryId && (
          <div className="mb-4 rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3 text-center">
            <p className="mb-2 text-sm font-bold text-yellow-400">O inimigo propôs paz.</p>
            <div className="flex gap-2">
              <button type="button" onClick={onAcceptPeace} disabled={peaceLoading} className="flex-1 rounded-lg bg-green-600 py-2 text-xs font-bold text-white disabled:opacity-50">
                ACEITAR
              </button>
              <button type="button" onClick={onRejectPeace} disabled={peaceLoading} className="flex-1 rounded-lg bg-red-600 py-2 text-xs font-bold text-white disabled:opacity-50">
                RECUSAR
              </button>
            </div>
          </div>
        )}

        {isWinner ? (
          <button type="button" onClick={onResolveWar} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-yellow-600 to-yellow-400 py-4 text-lg font-black text-black">
            <Trophy size={24} /> ESCOLHER DESTINO DA GUERRA
          </button>
        ) : isResolving ? (
          <div className="rounded-lg border border-yellow-500/20 bg-yellow-900/20 p-3 text-center text-xs font-bold text-yellow-400">O vencedor está decidindo o destino da região...</div>
        ) : isFighting && war.status === 'active' ? (
          <div className="flex gap-3">
            <button type="button" onClick={onAttack} disabled={!canAttack} className="flex-1 rounded-xl bg-gradient-to-r from-red-700 to-red-500 py-3 font-black text-white shadow-lg disabled:grayscale disabled:opacity-50">
              <Swords size={18} className="mr-2 inline" /> {canAttack ? 'Atacar' : `Aguarde ${cooldownLeft}`}
            </button>
            {isPrimary ? (
              <button type="button" onClick={onProposePeace} disabled={peaceLoading || war.pending_peace_from !== null} className="flex-1 rounded-xl border border-surface-border bg-white/5 py-3 font-bold text-white disabled:opacity-30">
                <Handshake size={18} className="mr-2 inline" /> Propor paz
              </button>
            ) : (
              <button type="button" onClick={onLeaveWar} disabled={peaceLoading} className="flex-1 rounded-xl border border-red-500/30 bg-red-900/30 py-3 font-bold text-red-200">
                <ShieldAlert size={18} className="mr-2 inline" /> Sair da guerra
              </button>
            )}
          </div>
        ) : null}
      </div>
    </article>
  )
}

function CountryBadge({ name, flagUrl, flagEmoji, side }: { name?: string; flagUrl?: string | null; flagEmoji?: string | null; side: 'attacker' | 'defender' }) {
  return (
    <div className="flex flex-col items-center">
      <div className={`h-10 w-10 overflow-hidden rounded-full border-2 ${side === 'attacker' ? 'border-red-500/50' : 'border-blue-500/50'} bg-black/50`}>
        {flagUrl ? <img src={flagUrl} alt={`Bandeira de ${name ?? 'país'}`} className="h-full w-full object-cover" /> : <span className="text-xl">{flagEmoji ?? '🏳️'}</span>}
      </div>
      <p className="mt-1 text-center text-[11px] font-bold text-white">{name ?? 'País'}</p>
    </div>
  )
}

function AlliesPanel({ participants }: { participants: WarParticipant[] }) {
  const allies = participants.filter((participant) => participant.role === 'ally')

  if (allies.length === 0) {
    return <div className="mb-4 rounded-xl border border-surface-border bg-black/40 p-3 text-xs text-white/40">Nenhum aliado entrou nesta guerra.</div>
  }

  return (
    <div className="mb-4 space-y-2 rounded-xl border border-surface-border bg-black/40 p-3 text-xs">
      {allies.map((ally) => {
        const isAttackerSide = ally.side === 'attacker'
        const countryName = ally.country?.name ?? `País ${ally.country_id}`
        return (
          <div key={ally.country_id} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2">
            <span className={isAttackerSide ? 'text-red-300' : 'text-blue-300'}>
              {countryName} · {isAttackerSide ? 'Atacante' : 'Defensor'}
            </span>
            <span className="font-bold text-white">{formatNumber(participantDamage(ally))} dano</span>
          </div>
        )
      })}
      <div className="pt-1 text-[10px] text-white/40">Aliados podem aguardar o cooldown ou sair da guerra pelo botão correspondente.</div>
    </div>
  )
}

function HistoryModal({ wars, onClose }: { wars: War[]; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-surface-border bg-[#1a1a2e] p-6 shadow-2xl">
        <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-full bg-black/20 p-2 text-white/40 hover:text-white"><X size={20} /></button>
        <h2 className="mb-6 flex items-center gap-2 text-xl font-black text-white"><History className="text-primary" /> Histórico de guerras</h2>
        <div className="flex-1 space-y-3 overflow-y-auto pr-2">
          {wars.length === 0 ? <p className="py-8 text-center text-white/40">Nenhuma guerra encerrada ainda.</p> : wars.map((war) => (
            <div key={war.id} className="flex flex-col gap-3 rounded-xl border border-surface-border bg-black/30 p-4">
              <div className="flex items-center justify-between border-b border-surface-border pb-2 text-[10px] font-bold uppercase text-white/40">
                <span>{new Date(war.started_at).toLocaleDateString('pt-BR')}</span>
                <span className="rounded bg-blue-500/10 px-2 py-0.5 text-blue-400">{!war.winner_id || war.status === 'peace' ? 'Acordo de paz' : 'Encerrada'}</span>
              </div>
              <div className="flex items-center justify-between">
                <CountryBadge name={war.attacker?.name} flagUrl={war.attacker?.flag_url} flagEmoji={war.attacker?.flag_emoji} side="attacker" />
                <span className="text-sm font-black italic text-white/20">VS</span>
                <CountryBadge name={war.defender?.name} flagUrl={war.defender?.flag_url} flagEmoji={war.defender?.flag_emoji} side="defender" />
              </div>
              <div className="flex justify-between rounded bg-white/5 p-2 text-[10px] text-white/50">
                <span>Dano atacante: <strong className="text-white">{formatNumber(war.damage_to_defender ?? 0)}</strong></span>
                <span>Dano defensor: <strong className="text-white">{formatNumber(war.damage_to_attacker ?? 0)}</strong></span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
