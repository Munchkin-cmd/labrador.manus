'use client'

import { useState, useEffect } from 'react'
import { useWar, War } from '@/hooks/useWar'
import { useAuthStore } from '@/store/authStore'
import { formatNumber } from '@/utils/format'
import { Swords, Check, X, Clock, MapPin, Users, ChevronDown, ChevronUp, Handshake, History, Trophy, ShieldAlert, Map } from 'lucide-react'

const UNITS = [
  { key: 'soldiers', label: 'Soldados', emoji: '⚔️' },
  { key: 'tanks', label: 'Tanques', emoji: '🛡️' },
  { key: 'artillery', label: 'Artilharia', emoji: '💣' },
  { key: 'aircraft', label: 'Aeronaves', emoji: '✈️' },
  { key: 'helicopters', label: 'Helicópteros', emoji: '🚁' },
  { key: 'drones', label: 'Drones', emoji: '🤖' },
  { key: 'missiles', label: 'Mísseis', emoji: '🎯' },
  { key: 'warheads', label: 'Ogivas', emoji: '☢️' },
]

export default function WarPage() {
  const {
    myWars, worldWars, endedWars, military, combatXP, loading,
    attack, proposePeace, respondPeace, proposeJoinWar, leaveWar, annexRegion
  } = useWar()
  
  const { country: myCountry } = useAuthStore()

  const [attackWarId, setAttackWarId] = useState('')
  const [attackUnit, setAttackUnit] = useState('')
  const [attackQty, setAttackQty] = useState(1)
  const [feedback, setFeedback] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [peaceLoading, setPeaceLoading] = useState<string | null>(null)
  const [joining, setJoining] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)

  const [winnerWar, setWinnerWar] = useState<War | null>(null)
  const [resolving, setResolving] = useState(false)

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  async function handleAttack() {
    if (!attackWarId || !attackUnit) return
    setSubmitting(true); setFeedback('')
    
    const items = [{ unit_type: attackUnit, quantity: attackQty }]
    const res = await attack(attackWarId, items)
    
    if (res.success) {
      // ✅ CORREÇÃO: res.damage agora existe
      setFeedback(`✅ Ataque realizado! Dano: ${formatNumber(res.damage || 0)}`)
      setTimeout(() => { setAttackWarId(''); setFeedback(''); setAttackQty(1); setAttackUnit('') }, 2500)
    } else {
      setFeedback(`❌ ${res.error || 'Erro ao atacar'}`)
    }
    setSubmitting(false)
  }

  async function handleProposePeace(warId: string) {
    if (!confirm('Propor paz encerrará a guerra se aceita. Confirmar?')) return
    setPeaceLoading(warId)
    const res = await proposePeace(warId)
    alert(res.success ? '🤝 Proposta de paz enviada!' : `❌ ${res.error}`)
    setPeaceLoading(null)
  }

  async function handleAcceptPeace(warId: string) {
    if (!confirm('Aceitar a paz encerrará a guerra permanentemente. Confirmar?')) return
    setPeaceLoading(warId)
    const res = await respondPeace(warId, true)
    alert(res.success ? '🤝 Paz aceita! Guerra encerrada.' : `❌ ${res.error}`)
    setPeaceLoading(null)
  }

  async function handleRejectPeace(warId: string) {
    setPeaceLoading(warId)
    const res = await respondPeace(warId, false)
    alert(res.success ? 'Paz recusada. A guerra continua.' : `❌ ${res.error}`)
    setPeaceLoading(null)
  }

  async function handleLeaveWar(warId: string) {
    if (!confirm('Deseja se retirar da guerra como aliado?')) return
    setPeaceLoading(warId)
    const res = await leaveWar(warId)
    alert(res.success ? res.message : `❌ ${res.error}`)
    setPeaceLoading(null)
  }

  async function handleAnnexWar() {
    if (!winnerWar) return
    setResolving(true)
    const res = await annexRegion(winnerWar.id)
    if (res.success) {
      alert('🏆 Região anexada com sucesso!')
      setWinnerWar(null)
    } else {
      alert(`❌ ${res.error}`)
    }
    setResolving(false)
  }

  return (
    <div className="flex flex-col gap-6 pb-10 min-h-screen pt-68 max-w-4xl mx-auto w-full px-4">
      
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <Swords className="text-primary" size={24} /> Guerra
          </h1>
          {combatXP && (
            <p className="text-xs text-white/40 mt-1">
              ⚔️ XP Militar: <span className="text-primary font-bold">{combatXP.experience || 0}</span>
            </p>
          )}
        </div>
      </div>

      <div>
        <p className="text-xs font-bold tracking-widest text-white/40 uppercase mb-3">
          Guerras no Mundo ({worldWars.length})
        </p>
        {worldWars.length === 0 ? (
          <div className="bg-surface-card rounded-xl p-8 text-center border border-surface-border">
            <p className="text-5xl mb-3">🛡️</p>
            <p className="text-white/40 text-sm">Nenhuma guerra ativa no momento.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {worldWars.map((war: War) => (
              <WarCard 
                key={war.id} war={war} myCountryId={Number(myCountry?.id)} 
                onAttack={() => setAttackWarId(war.id)}
                onProposePeace={() => handleProposePeace(war.id)}
                onAcceptPeace={() => handleAcceptPeace(war.id)}
                onRejectPeace={() => handleRejectPeace(war.id)}
                onLeaveWar={() => handleLeaveWar(war.id)}
                onResolveWar={() => setWinnerWar(war)}
                peaceLoading={peaceLoading === war.id}
              />
            ))}
          </div>
        )}
      </div>

      <button 
        onClick={() => setShowHistory(true)}
        className="mt-4 flex items-center justify-center gap-2 w-full py-4 bg-surface-card hover:bg-white/5 border border-surface-border rounded-xl transition-colors text-white font-bold text-sm"
      >
        <History size={18} className="text-white/60" /> HISTÓRICO DE GUERRA
      </button>

      {/* MODAL DE ATAQUE */}
      {attackWarId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end justify-center sm:items-center">
          <div className="w-full max-w-lg bg-[#1a1a2e] rounded-t-2xl sm:rounded-2xl p-6 border border-surface-border max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-white font-bold text-lg flex items-center gap-2">
                <Swords size={20} className="text-red-500" /> Enviar Ataque
              </h3>
              <button onClick={() => { setAttackWarId(''); setFeedback('') }} className="text-white/40 hover:text-white text-xl">
                <X size={24} />
              </button>
            </div>
            
            <label className="text-white/60 text-sm font-semibold block mb-1.5">Unidade</label>
            <select value={attackUnit} onChange={(e) => setAttackUnit(e.target.value)} className="input-field mb-4 w-full bg-black/40">
              <option value="">Selecionar unidade...</option>
              {UNITS.map((u) => (
                <option key={u.key} value={u.key}>{u.emoji} {u.label} (disp.: {formatNumber(military?.[u.key] ?? 0)})</option>
              ))}
            </select>
            
            <label className="text-white/60 text-sm font-semibold block mb-1.5">Quantidade</label>
            <div className="flex gap-2 mb-5">
              <input type="number" min={1} max={military?.[attackUnit] ?? 1} value={attackQty} onChange={(e) => setAttackQty(Number(e.target.value))} className="input-field flex-1 bg-black/40" placeholder="Qtd" />
              <button onClick={handleAttack} disabled={!attackUnit || submitting} className="bg-red-600 hover:bg-red-500 disabled:opacity-30 text-white font-bold px-6 rounded-xl transition-colors shadow-lg">
                {submitting ? 'Atacando...' : 'ATACAR'}
              </button>
            </div>
            {feedback && (
              <p className={`text-sm text-center p-3 rounded-lg font-semibold ${feedback.startsWith('✅') ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                {feedback}
              </p>
            )}
          </div>
        </div>
      )}

      {/* MODAL DE VITÓRIA */}
      {winnerWar && (
        <div className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#1a1a2e] border border-yellow-500/30 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl text-center">
            
            <div className="bg-gradient-to-b from-yellow-900/40 to-transparent p-8 pb-4 relative">
              <button onClick={() => setWinnerWar(null)} className="absolute top-4 right-4 text-white/40 hover:text-white transition">
                <X size={20} />
              </button>
              <Trophy size={64} className="text-yellow-400 mx-auto mb-4 drop-shadow-[0_0_20px_rgba(250,204,21,0.6)]" />
              <h2 className="text-2xl font-black text-white uppercase tracking-widest">Vitória Absoluta!</h2>
              <p className="text-yellow-200/60 text-sm mt-2">O seu país dominou o campo de batalha.</p>
            </div>

            <div className="p-6 pt-2">
              <div className="bg-black/40 border border-white/10 rounded-xl p-4 mb-6">
                <p className="text-xs text-white/50 uppercase tracking-widest mb-2">Região conquistada</p>
                <p className="text-xl font-bold text-white flex items-center justify-center gap-2">
                  <MapPin className="text-emerald-400" size={20} />
                  {winnerWar.winner_side === 'attacker' ? winnerWar.defender_region?.name : winnerWar.attacker_region?.name || 'Região em disputa'}
                </p>
                <p className="text-[11px] text-white/40 mt-2">
                  Todos os edifícios e o terreno original serão transferidos para o seu controle.
                </p>
              </div>

              <button 
                onClick={handleAnnexWar} 
                disabled={resolving} 
                className="w-full bg-yellow-600 hover:bg-yellow-500 disabled:opacity-50 text-black font-black py-4 rounded-xl transition-all shadow-[0_0_15px_rgba(250,204,21,0.3)] flex items-center justify-center gap-2"
              >
                {resolving ? 'Anexando...' : <><Map size={20} /> ANEXAR TERRITÓRIO</>}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* MODAL DE HISTÓRICO */}
      {showHistory && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1a2e] border border-surface-border rounded-2xl p-6 w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl relative">
            <button onClick={() => setShowHistory(false)} className="absolute top-4 right-4 text-white/40 hover:text-white bg-black/20 p-2 rounded-full transition-colors">
              <X size={20} />
            </button>
            <h2 className="text-xl font-black text-white flex items-center gap-2 mb-6">
              <History className="text-primary" /> Histórico de Guerras
            </h2>
            <div className="overflow-y-auto flex-1 pr-2 space-y-3 custom-scrollbar">
              {endedWars.length === 0 ? (
                <p className="text-white/40 text-center py-8">Nenhuma guerra encerrada ainda.</p>
              ) : (
                endedWars.map((war: War) => {
                  const isAttackerWinner = Number(war.winner_id) === Number(war.attacker_id);
                  const isDefenderWinner = Number(war.winner_id) === Number(war.defender_id);
                  const isPeace = !war.winner_id || war.status === 'peace';
                  
                  return (
                    <div key={war.id} className="bg-black/30 border border-surface-border rounded-xl p-4 flex flex-col gap-3">
                      <div className="flex justify-between items-center text-[10px] text-white/40 uppercase font-bold border-b border-surface-border pb-2">
                        <span>{new Date(war.started_at).toLocaleDateString('pt-BR')}</span>
                        <span className={isPeace ? "text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded" : "text-green-400 bg-green-500/10 px-2 py-0.5 rounded"}>
                          {isPeace ? 'Acordo de Paz' : 'Encerrada'}
                        </span>
                      </div>
                      
                      <div className="flex items-center justify-between">
                        <div className={`flex flex-col items-center flex-1 ${isAttackerWinner ? 'opacity-100' : isPeace ? 'opacity-80' : 'opacity-50'}`}>
                          <span className="text-2xl mb-1">{war.attacker?.flag_emoji}</span>
                          <p className="text-white text-xs font-bold text-center">{war.attacker?.name}</p>
                          {isAttackerWinner && <span className="text-[10px] text-yellow-400 font-bold mt-1 flex items-center gap-1"><Trophy size={10}/> Vencedor</span>}
                        </div>

                        <div className="px-4 text-white/20 font-black italic text-sm">VS</div>

                        <div className={`flex flex-col items-center flex-1 ${isDefenderWinner ? 'opacity-100' : isPeace ? 'opacity-80' : 'opacity-50'}`}>
                          <span className="text-2xl mb-1">{war.defender?.flag_emoji}</span>
                          <p className="text-white text-xs font-bold text-center">{war.defender?.name}</p>
                          {isDefenderWinner && <span className="text-[10px] text-yellow-400 font-bold mt-1 flex items-center gap-1"><Trophy size={10}/> Vencedor</span>}
                        </div>
                      </div>

                      <div className="flex justify-between text-[10px] text-white/50 bg-white/5 p-2 rounded mt-1">
                        <span>Dano Atacante: <strong className="text-white">{formatNumber(war.damage_to_defender || 0)}</strong></span>
                        <span>Dano Defensor: <strong className="text-white">{formatNumber(war.damage_to_attacker || 0)}</strong></span>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

// ═══════════════════════════════════════════════════════════════
// COMPONENTE DO CARD DE GUERRA
// ═══════════════════════════════════════════════════════════════
function WarCard({ 
  war, myCountryId, onAttack, onProposePeace, onAcceptPeace, onRejectPeace, onLeaveWar, onResolveWar,
  peaceLoading
}: any) {
  
  const [isExpanded, setIsExpanded] = useState(false);
  const [timeLeft, setTimeLeft] = useState('');
  const [cooldownLeft, setCooldownLeft] = useState('');
  const [canAttack, setCanAttack] = useState(true);

  const isAttacker = Number(war.attacker_id) === Number(myCountryId);
  const isDefender = Number(war.defender_id) === Number(myCountryId);
  const isAllyAttacker = war.participants?.some((p: any) => Number(p.country_id) === Number(myCountryId) && p.side === 'attacker' && p.role === 'ally');
  const isAllyDefender = war.participants?.some((p: any) => Number(p.country_id) === Number(myCountryId) && p.side === 'defender' && p.role === 'ally');
  
  const isPrimary = isAttacker || isDefender;
  const isFighting = isPrimary || isAllyAttacker || isAllyDefender;
  const isWinner = war.status === 'awaiting_resolution' && Number(war.winner_id) === Number(myCountryId);
  const isResolving = war.status === 'awaiting_resolution' && !isWinner;

  const myParticipant = war.participants?.find((p: any) => Number(p.country_id) === Number(myCountryId));

  useEffect(() => {
    if (!war.ends_at || war.status !== 'active') return;
    const interval = setInterval(() => {
      const diff = new Date(war.ends_at).getTime() - new Date().getTime();
      if (diff <= 0) { setTimeLeft('ENCERRANDO...'); clearInterval(interval); return; }
      const h = Math.floor(diff / (1000 * 60 * 60));
      const m = Math.floor((diff / 1000 / 60) % 60);
      const s = Math.floor((diff / 1000) % 60);
      setTimeLeft(`${h}h ${m}m ${s}s`);
    }, 1000);
    return () => clearInterval(interval);
  }, [war.ends_at, war.status]);

  useEffect(() => {
    if (!myParticipant?.last_attack_at || war.status !== 'active') { setCanAttack(true); setCooldownLeft(''); return; }
    
    const interval = setInterval(() => {
      const nextAttack = new Date(myParticipant.last_attack_at).getTime() + (60 * 60 * 1000);
      const diff = nextAttack - new Date().getTime();
      
      if (diff <= 0) {
        setCanAttack(true);
        setCooldownLeft('');
        clearInterval(interval);
      } else {
        setCanAttack(false);
        const m = Math.floor((diff / 1000 / 60) % 60);
        const s = Math.floor((diff / 1000) % 60);
        setCooldownLeft(`${m}m ${s}s`);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [myParticipant?.last_attack_at, war.status]);

  const attDmg = war.damage_to_defender || 0; 
  const defDmg = war.damage_to_attacker || 0; 
  const totalDmg = attDmg + defDmg;
  const attPct = totalDmg === 0 ? 50 : Math.round((attDmg / totalDmg) * 100);
  const defPct = totalDmg === 0 ? 50 : 100 - attPct;

  const regionImage = war.defender_region?.image_url || 'https://images.unsplash.com/photo-1522893272322-72720b5e3e05?q=80&w=1000&auto=format&fit=crop';
  
  return (
    <div className={`relative bg-[#151526] rounded-2xl overflow-hidden border shadow-2xl transition-all duration-300 ${isWinner ? 'border-yellow-500/50 shadow-[0_0_30px_rgba(250,204,21,0.15)]' : 'border-surface-border'}`}>
      
      <div className="relative h-32 w-full">
        <img src={regionImage} alt="Região" className="w-full h-full object-cover opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#151526] to-transparent" />
        
        <div className={`absolute top-3 right-3 px-3 py-1.5 rounded-lg text-white font-mono text-xs flex items-center gap-1.5 border backdrop-blur-md ${war.status === 'awaiting_resolution' ? 'bg-yellow-500/20 border-yellow-500/50 text-yellow-400' : 'bg-black/80 border-white/20'}`}>
          <Clock size={14} className={war.status === 'awaiting_resolution' ? 'text-yellow-400' : 'text-red-400'} /> 
          {war.status === 'awaiting_resolution' ? 'Aguardando Resolução' : timeLeft || '72:00:00'}
        </div>
      </div>

      <div className="relative z-10 px-5 pb-5">
        
        <div className="flex justify-between items-start mb-4 -mt-6">
          <div>
            <span className={`${isFighting ? 'bg-red-500/20 border-red-500/30 text-red-400' : 'bg-blue-500/20 border-blue-500/30 text-blue-400'} border text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded inline-block mb-1`}>
              {isAttacker ? 'Você é o Atacante' : isDefender ? 'Você é o Defensor' : isAllyAttacker ? 'Aliado do Atacante' : isAllyDefender ? 'Aliado do Defensor' : 'Espectador'}
            </span>
            <h3 className="text-xl font-black text-white flex items-center gap-2 drop-shadow-md">
              <MapPin size={18} className="text-emerald-400 shrink-0" />
              Invasão: {war.defender_region?.name || 'Região Alvo'}
            </h3>
            <p className="text-white/50 text-[11px] mt-1">
              {war.attacker?.name} atacou {war.defender?.name}
            </p>
          </div>
        </div>

        <div className="mb-5">
          <div className="w-full h-3 bg-black/50 rounded-full overflow-hidden flex shadow-inner mb-2">
            <div style={{ width: `${attPct}%` }} className="h-full bg-red-500" />
            <div style={{ width: `${defPct}%` }} className="h-full bg-blue-500" />
          </div>
          <div className="flex justify-between items-center px-1 text-xs">
            <span className="text-red-400 font-bold">{formatNumber(attDmg)} dano</span>
            <span className="text-blue-400 font-bold">{formatNumber(defDmg)} dano</span>
          </div>
        </div>

        <div className="flex justify-between items-center bg-black/30 rounded-xl p-3 border border-surface-border mb-4">
          <div className="flex flex-col items-center">
            <div className="w-10 h-10 rounded-full border-2 border-red-500/50 overflow-hidden bg-black/50">
              {war.attacker?.flag_url ? <img src={war.attacker.flag_url} className="w-full h-full object-cover" /> : <span className="text-xl">{war.attacker?.flag_emoji}</span>}
            </div>
            <p className="text-white text-[11px] font-bold mt-1">{war.attacker?.name}</p>
          </div>
          
          <div className="text-white/30 text-xs font-black italic">VS</div>

          <div className="flex flex-col items-center">
            <div className="w-10 h-10 rounded-full border-2 border-blue-500/50 overflow-hidden bg-black/50">
              {war.defender?.flag_url ? <img src={war.defender.flag_url} className="w-full h-full object-cover" /> : <span className="text-xl">{war.defender?.flag_emoji}</span>}
            </div>
            <p className="text-white text-[11px] font-bold mt-1">{war.defender?.name}</p>
          </div>
        </div>

        <button 
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full py-2 flex items-center justify-center gap-2 text-xs font-bold text-white/50 hover:text-white/80 transition-colors bg-white/5 rounded-lg mb-4"
        >
          <Users size={14} /> {isExpanded ? 'Ocultar Aliados' : 'Ver Aliados'}
          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        {isExpanded && (
          <div className="bg-black/40 rounded-xl p-3 border border-surface-border mb-4 text-xs">
            <p className="text-white/40">Os aliados que estão apoiando esta guerra aparecerão aqui.</p>
          </div>
        )}

        {isWinner ? (
          <button onClick={onResolveWar} className="w-full bg-gradient-to-r from-yellow-600 to-yellow-400 hover:from-yellow-500 hover:to-yellow-300 text-black font-black py-4 rounded-xl shadow-[0_0_20px_rgba(250,204,21,0.4)] animate-pulse flex items-center justify-center gap-2 text-lg">
            <Trophy size={24} /> ESCOLHER DESTINO DA GUERRA
          </button>
        ) : isResolving ? (
          <div className="text-center bg-yellow-900/20 p-3 rounded-lg border border-yellow-500/20">
             <p className="text-yellow-400 text-xs font-bold">O vencedor está decidindo o destino da região...</p>
          </div>
        ) : isFighting && war.status === 'active' ? (
          <>
            {isPrimary && war.pending_peace_from !== null && Number(war.pending_peace_from) !== Number(myCountryId) && (
              <div className="mb-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3 text-center">
                <p className="text-yellow-400 font-bold text-sm mb-2">🤝 O inimigo propôs PAZ!</p>
                <div className="flex gap-2">
                  <button onClick={onAcceptPeace} disabled={peaceLoading} className="flex-1 bg-green-600 text-white text-xs font-bold py-2 rounded-lg">ACEITAR</button>
                  <button onClick={onRejectPeace} disabled={peaceLoading} className="flex-1 bg-red-600 text-white text-xs font-bold py-2 rounded-lg">RECUSAR</button>
                </div>
              </div>
            )}
            
            <div className="flex gap-3 mt-2">
              <button 
                onClick={onAttack} 
                disabled={!canAttack}
                className="flex-1 bg-gradient-to-r from-red-700 to-red-500 disabled:opacity-50 disabled:grayscale text-white font-black py-3 rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all"
              >
                <Swords size={18} /> {canAttack ? 'Atacar' : `Aguarde ${cooldownLeft}`}
              </button>
              
              {isPrimary ? (
                <button onClick={onProposePeace} disabled={war.pending_peace_from !== null || peaceLoading} className="flex-1 bg-white/5 border border-surface-border disabled:opacity-30 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2">
                  <Handshake size={18} /> Propor Paz
                </button>
              ) : (
                <button onClick={onLeaveWar} disabled={peaceLoading} className="flex-1 bg-red-900/30 hover:bg-red-900/50 border border-red-500/30 text-red-200 font-bold py-3 rounded-xl flex items-center justify-center gap-2">
                  <ShieldAlert size={18} /> Sair da Guerra
                </button>
              )}
            </div>
          </>
        ) : (
           <div className="text-center bg-black/20 p-3 rounded-lg border border-white/5">
             <p className="text-white/40 text-xs mb-2">Você não participa desta guerra.</p>
           </div>
        )}

      </div>
    </div>
  ) 
}