'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import {
  ArrowLeft, Clock, CheckCircle2, Shield, AlertTriangle,
  Flag, Landmark, Ban, ThumbsUp, ThumbsDown, CircleSlash,
  FileText, Users
} from 'lucide-react'
import {
  parseResolution, parseVoteRows, parseMyStatus, parseRpcResult,
  isValidEmoji, formatResolutionNumber, formatTimeLeft,
  type CountryLite, type Resolution, type VoteRow, type VoteValue, type MyStatus
} from '../../parsers'

function FlagBadge({ country }: { country: CountryLite | null }) {
  if (!country) return <Flag size={12} className="text-white/40" />
  if (country.flag_url) {
    return <img src={country.flag_url} alt={country.name} className="w-4 h-3 object-cover rounded-[1px] shrink-0" />
  }
  if (isValidEmoji(country.flag_emoji)) {
    return <span className="text-xs leading-none">{country.flag_emoji}</span>
  }
  return <Flag size={12} className="text-white/40" />
}

export default function ResolutionDetailPage() {
  const params = useParams()
  const { country: myCountry } = useAuthStore()
  const resolutionId = params.id as string

  const [resolution, setResolution] = useState<Resolution | null>(null)
  const [votes, setVotes] = useState<VoteRow[]>([])
  const [myStatus, setMyStatus] = useState<MyStatus>({ is_p5: false, cooldown_until: null })
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState<VoteValue | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(i)
  }, [])

  const fetchAll = useCallback(async () => {
    await supabase.rpc('un_finalize_expired')

    const { data: res, error: resErr } = await supabase
      .from('un_resolutions')
      .select(`*, author:countries!author_country_id(id,name,flag_emoji,flag_url,slug), vetoed_by:countries!vetoed_by_country_id(id,name,flag_emoji,flag_url,slug)`)
      .eq('id', resolutionId)
      .maybeSingle()
    if (resErr) console.error('[ONU] res error:', resErr)

    const parsed = parseResolution(res)
    if (!parsed) { setLoading(false); return }
    setResolution(parsed)

    const { data: vd, error: vdErr } = await supabase
      .from('un_votes')
      .select(`vote, country_id, country:countries(id,name,flag_emoji,flag_url,slug)`)
      .eq('resolution_id', resolutionId)
    if (vdErr) console.error('[ONU] votes error:', vdErr)
    setVotes(parseVoteRows(vd))

    const { data: st, error: stErr } = await supabase.rpc('un_my_status')
    if (stErr) console.error('[ONU] myStatus error:', stErr)
    setMyStatus(parseMyStatus(st))

    setLoading(false)
  }, [resolutionId])

  useEffect(() => { void fetchAll() }, [fetchAll])

  useEffect(() => {
    if (!resolution || resolution.status !== 'open') return
    const i = setInterval(() => void fetchAll(), 5000)
    return () => clearInterval(i)
  }, [resolution, fetchAll])

  const myVote = useMemo<VoteValue | null>(() => {
    if (!myCountry?.id) return null
    const mine = votes.find(v => v.country_id === myCountry.id)
    return mine?.vote ?? null
  }, [votes, myCountry?.id])

  const grouped = useMemo(() => {
    const g: Record<VoteValue, VoteRow[]> = { in_favour: [], against: [], abstention: [] }
    votes.forEach(v => g[v.vote].push(v))
    return g
  }, [votes])

  async function handleVote(vote: VoteValue) {
    if (!resolution || resolution.status !== 'open') return
    if (!myCountry?.id) return
    setSubmitting(vote)
    setFeedback(null)

    if (myStatus.is_p5 && vote === 'against') {
      const ok = confirm(
        'Você é membro do Conselho de Segurança.\n\n' +
        'Votar CONTRA vetará a resolução imediatamente e encerrará a votação.\n\n' +
        'Se quiser apenas abster-se sem vetar, escolha ABSTENÇÃO.\n\n' +
        'Deseja vetar esta resolução?'
      )
      if (!ok) { setSubmitting(null); return }
    }

    const { data, error } = await supabase.rpc('un_cast_vote', {
      p_resolution_id: resolutionId,
      p_vote: vote,
    })

    if (error) {
      setFeedback({ type: 'error', message: error.message })
    } else {
      const r = parseRpcResult(data)
      if (r.success) {
        setFeedback({ type: 'success', message: r.message || 'Voto registrado.' })
        await fetchAll()
      } else {
        setFeedback({ type: 'error', message: r.error || 'Erro ao votar.' })
      }
    }

    setSubmitting(null)
    setTimeout(() => setFeedback(null), 4500)
  }

  async function handleCloseEarly() {
    if (!resolution) return
    if (!confirm('Encerrar a votação agora? O resultado atual será aplicado.')) return
    await supabase.rpc('un_close_resolution', { p_resolution_id: resolutionId, p_force: true })
    await fetchAll()
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!resolution) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <FileText size={36} className="text-white/20" />
        <p className="text-[11px] font-mono uppercase tracking-widest text-white/40">Resolução não encontrada.</p>
        <Link href="/game/onu" className="btn-primary max-w-xs text-xs py-2 px-3">Voltar</Link>
      </div>
    )
  }

  const inFavour = grouped.in_favour.length
  const against = grouped.against.length
  const abstention = grouped.abstention.length
  const total = inFavour + against + abstention

  const timeLeft = resolution.status === 'open'
    ? new Date(resolution.voting_ends_at).getTime() - now
    : 0
  const isOpen = resolution.status === 'open' && timeLeft > 0
  const expiredButOpen = resolution.status === 'open' && timeLeft <= 0
  const isAuthor = myCountry?.id === resolution.author_country_id
  const canVoteAgainstVeto = myStatus.is_p5 && (!myStatus.cooldown_until || new Date(myStatus.cooldown_until).getTime() <= now)

  const cooldownUntilStr = myStatus.cooldown_until
    ? new Date(myStatus.cooldown_until).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : null

  const resultLabel =
    resolution.status === 'approved' ? 'APROVADA'
    : resolution.status === 'rejected' ? 'REJEITADA'
    : resolution.status === 'vetoed' ? 'VETADA'
    : resolution.status === 'tied' ? 'EMPATE — SEM DESFECHO'
    : ''

  const resultColor =
    resolution.status === 'approved' ? 'border-green-500/30 bg-green-500/10 text-green-400'
    : resolution.status === 'rejected' ? 'border-red-500/30 bg-red-500/10 text-red-400'
    : resolution.status === 'vetoed' ? 'border-red-500/50 bg-red-900/30 text-red-300'
    : resolution.status === 'tied' ? 'border-yellow-500/30 bg-yellow-500/10 text-yellow-400'
    : 'border-[#1B2A44] bg-[#101A2E] text-white'

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/game/onu"
              className="text-white/50 hover:text-white bg-[#101A2E] hover:bg-white/10 border border-[#1B2A44] p-1.5 rounded-sm transition-colors shrink-0"
              aria-label="Voltar"
            >
              <ArrowLeft size={16} />
            </Link>
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
              <h1 className="text-[11px] font-bold text-white uppercase tracking-widest flex items-center gap-1.5 truncate">
                <Landmark size={13} className="text-primary shrink-0" /> {formatResolutionNumber(resolution.number)}
              </h1>
            </div>
          </div>
          {isOpen && (
            <div className="flex items-center gap-1 bg-[#101A2E] border border-[#1B2A44] px-2 py-1 rounded-sm text-primary font-mono text-[10px] font-bold shrink-0">
              <Clock size={11} /> {formatTimeLeft(timeLeft)}
            </div>
          )}
        </div>

        {/* CARD DA RESOLUÇÃO — com número como eyebrow */}
        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg">
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-wider">
              {formatResolutionNumber(resolution.number)}
            </span>
            <span className="text-[9px] font-mono text-white/30 uppercase tracking-wider">
              · {resolution.duration_minutes} min de votação
            </span>
          </div>
          <h2 className="text-white font-black text-sm md:text-base leading-snug mb-1.5">
            {resolution.title}
          </h2>
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-white/50 mb-2">
            <FlagBadge country={resolution.author} />
            <span className="truncate">Proposta por {resolution.author?.name ?? '—'}</span>
          </div>
          <p className="text-white/70 text-[11px] font-mono leading-relaxed whitespace-pre-wrap">
            {resolution.description}
          </p>
        </div>

        {!isOpen && (
          <div className={`rounded-sm border p-2.5 text-center ${resultColor}`}>
            <p className="text-[11px] font-black uppercase tracking-widest">{resultLabel}</p>
            {resolution.status === 'vetoed' && resolution.vetoed_by && (
              <div className="mt-1.5 flex items-center justify-center gap-1.5 text-[10px] font-mono">
                <Ban size={12} />
                <FlagBadge country={resolution.vetoed_by} />
                <span>Vetada por {resolution.vetoed_by.name}</span>
              </div>
            )}
            {resolution.status === 'tied' && (
              <p className="mt-1 text-[10px] font-mono text-white/50 normal-case tracking-normal">
                Apenas o autor pode propor novamente.
              </p>
            )}
          </div>
        )}

        {expiredButOpen && (
          <div className="rounded-sm border border-yellow-500/30 bg-yellow-500/10 p-2.5 text-center text-[10px] font-mono text-yellow-400">
            <AlertTriangle size={12} className="inline mr-1" /> Período encerrado. Aguardando finalização...
          </div>
        )}

        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg">
          <div className="flex items-center gap-1.5 mb-2">
            <div className="w-1 h-3 bg-primary/60 rounded-sm shrink-0" />
            <div className="text-[10px] font-bold text-white/60 uppercase tracking-widest flex-1">
              RESULTADO PARCIAL · {total} {total === 1 ? 'VOTO' : 'VOTOS'}
            </div>
          </div>

          <div className="flex h-2.5 w-full overflow-hidden rounded-sm bg-black/50 mb-2">
            {total > 0 && (
              <>
                <div style={{ width: `${(inFavour / total) * 100}%` }} className="h-full bg-green-500" />
                <div style={{ width: `${(against / total) * 100}%` }} className="h-full bg-red-500" />
                <div style={{ width: `${(abstention / total) * 100}%` }} className="h-full bg-yellow-500" />
              </>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded-sm border border-green-500/30 bg-green-500/10 p-2 text-center">
              <p className="text-[9px] font-bold uppercase tracking-wider text-green-400 mb-0.5">A favor</p>
              <p className="text-base font-black font-mono text-green-400">{inFavour}</p>
            </div>
            <div className="rounded-sm border border-red-500/30 bg-red-500/10 p-2 text-center">
              <p className="text-[9px] font-bold uppercase tracking-wider text-red-400 mb-0.5">Contra</p>
              <p className="text-base font-black font-mono text-red-400">{against}</p>
            </div>
            <div className="rounded-sm border border-yellow-500/30 bg-yellow-500/10 p-2 text-center">
              <p className="text-[9px] font-bold uppercase tracking-wider text-yellow-400 mb-0.5">Abstenção</p>
              <p className="text-base font-black font-mono text-yellow-400">{abstention}</p>
            </div>
          </div>
        </div>

        {isOpen && myCountry?.id && (
          <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg">
            <div className="flex items-center gap-1.5 mb-2">
              <div className="w-1 h-3 bg-primary/60 rounded-sm shrink-0" />
              <div className="text-[10px] font-bold text-white/60 uppercase tracking-widest flex-1">
                SEU VOTO
              </div>
            </div>

            {myStatus.is_p5 && (
              <div className={`mb-2 rounded-sm border px-2.5 py-2 text-[10px] font-mono flex items-start gap-2 ${
                canVoteAgainstVeto
                  ? 'border-primary/30 bg-primary/10 text-primary'
                  : 'border-yellow-500/30 bg-yellow-500/10 text-yellow-400'
              }`}>
                <Shield size={13} className="shrink-0 mt-0.5" />
                <div>
                  {canVoteAgainstVeto
                    ? 'Você é membro do Conselho de Segurança. Votar CONTRA vetará a resolução imediatamente. Para se opor sem vetar, use ABSTENÇÃO.'
                    : `Veto em cooldown. Libera às ${cooldownUntilStr}. Contra está desabilitado.`}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              <button
                onClick={() => void handleVote('in_favour')}
                disabled={submitting !== null}
                className={`rounded-sm border p-2.5 flex flex-col items-center gap-1 transition-colors disabled:opacity-40 ${
                  myVote === 'in_favour'
                    ? 'border-green-500 bg-green-500/20 text-green-400'
                    : 'border-[#1B2A44] bg-[#101A2E] text-white/70 hover:border-green-500/50 hover:text-green-400'
                }`}
              >
                <ThumbsUp size={16} />
                <span className="text-[10px] font-bold uppercase tracking-wider">A favor</span>
              </button>

              <button
                onClick={() => void handleVote('against')}
                disabled={submitting !== null || (myStatus.is_p5 && !canVoteAgainstVeto)}
                className={`rounded-sm border p-2.5 flex flex-col items-center gap-1 transition-colors disabled:opacity-40 ${
                  myVote === 'against'
                    ? 'border-red-500 bg-red-500/20 text-red-400'
                    : 'border-[#1B2A44] bg-[#101A2E] text-white/70 hover:border-red-500/50 hover:text-red-400'
                }`}
              >
                {myStatus.is_p5 ? <Ban size={16} /> : <ThumbsDown size={16} />}
                <span className="text-[10px] font-bold uppercase tracking-wider">
                  {myStatus.is_p5 ? 'Vetar (Contra)' : 'Contra'}
                </span>
              </button>

              <button
                onClick={() => void handleVote('abstention')}
                disabled={submitting !== null}
                className={`rounded-sm border p-2.5 flex flex-col items-center gap-1 transition-colors disabled:opacity-40 ${
                  myVote === 'abstention'
                    ? 'border-yellow-500 bg-yellow-500/20 text-yellow-400'
                    : 'border-[#1B2A44] bg-[#101A2E] text-white/70 hover:border-yellow-500/50 hover:text-yellow-400'
                }`}
              >
                <CircleSlash size={16} />
                <span className="text-[10px] font-bold uppercase tracking-wider">Abstenção</span>
              </button>
            </div>

            {isAuthor && (
              <button
                onClick={() => void handleCloseEarly()}
                className="mt-2 w-full rounded-sm border border-[#1B2A44] bg-[#101A2E] hover:border-primary/40 text-white/60 hover:text-white py-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors"
              >
                Encerrar votação agora
              </button>
            )}
          </div>
        )}

        {feedback && (
          <div className={`flex items-start gap-2 rounded-sm border px-2.5 py-2 text-[11px] ${
            feedback.type === 'success'
              ? 'border-green-500/20 bg-green-500/10 text-green-400'
              : 'border-red-500/20 bg-red-500/10 text-red-400'
          }`}>
            {feedback.type === 'success' ? <CheckCircle2 size={14} className="shrink-0 mt-0.5" /> : <AlertTriangle size={14} className="shrink-0 mt-0.5" />}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg">
          <div className="flex items-center gap-1.5 mb-2">
            <div className="w-1 h-3 bg-primary/60 rounded-sm shrink-0" />
            <div className="text-[10px] font-bold text-white/60 uppercase tracking-widest flex items-center gap-1.5">
              <Users size={12} className="text-primary" /> VOTOS POR PAÍS
            </div>
          </div>

          {total === 0 ? (
            <p className="text-[10px] font-mono text-white/40 italic text-center py-3">Nenhum voto registrado ainda.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <div className="flex items-center gap-1.5 mb-1.5 border-b border-green-500/30 pb-1">
                  <ThumbsUp size={11} className="text-green-400" />
                  <span className="text-[9px] font-bold uppercase tracking-wider text-green-400">A favor · {inFavour}</span>
                </div>
                <div className="flex flex-col gap-1">
                  {grouped.in_favour.map(v => (
                    <Link
                      key={v.country_id}
                      href={v.country ? `/game/pais/${v.country.slug || v.country.id}` : '#'}
                      className="flex items-center gap-1.5 px-1.5 py-1 rounded-sm bg-green-500/5 border border-green-500/20 hover:border-green-500/40 hover:bg-green-500/10 transition-colors"
                    >
                      <FlagBadge country={v.country} />
                      <span className="text-[10px] font-mono text-white/80 truncate">{v.country?.name ?? '—'}</span>
                    </Link>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 mb-1.5 border-b border-red-500/30 pb-1">
                  <ThumbsDown size={11} className="text-red-400" />
                  <span className="text-[9px] font-bold uppercase tracking-wider text-red-400">Contra · {against}</span>
                </div>
                <div className="flex flex-col gap-1">
                  {grouped.against.map(v => (
                    <Link
                      key={v.country_id}
                      href={v.country ? `/game/pais/${v.country.slug || v.country.id}` : '#'}
                      className="flex items-center gap-1.5 px-1.5 py-1 rounded-sm bg-red-500/5 border border-red-500/20 hover:border-red-500/40 hover:bg-red-500/10 transition-colors"
                    >
                      <FlagBadge country={v.country} />
                      <span className="text-[10px] font-mono text-white/80 truncate">{v.country?.name ?? '—'}</span>
                    </Link>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 mb-1.5 border-b border-yellow-500/30 pb-1">
                  <CircleSlash size={11} className="text-yellow-400" />
                  <span className="text-[9px] font-bold uppercase tracking-wider text-yellow-400">Abstenção · {abstention}</span>
                </div>
                <div className="flex flex-col gap-1">
                  {grouped.abstention.map(v => (
                    <Link
                      key={v.country_id}
                      href={v.country ? `/game/pais/${v.country.slug || v.country.id}` : '#'}
                      className="flex items-center gap-1.5 px-1.5 py-1 rounded-sm bg-yellow-500/5 border border-yellow-500/20 hover:border-yellow-500/40 hover:bg-yellow-500/10 transition-colors"
                    >
                      <FlagBadge country={v.country} />
                      <span className="text-[10px] font-mono text-white/80 truncate">{v.country?.name ?? '—'}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  )
}