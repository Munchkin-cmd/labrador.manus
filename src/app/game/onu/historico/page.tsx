'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import {
  ArrowLeft, History, CheckCircle2, XCircle, Minus, Clock,
  Flag, Ban, Landmark
} from 'lucide-react'
import {
  parseResolutionList, parseVoteCountRows, isVoteValue, isValidEmoji,
  formatResolutionNumber,
  type Resolution, type Status, type CountryLite
} from '../parsers'

interface Counts { in_favour: number; against: number; abstention: number }

function StatusBadge({ status, vetoedBy }: { status: Status; vetoedBy?: CountryLite | null }) {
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
  if (status === 'tied') return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[9px] font-bold uppercase tracking-wider bg-yellow-500/15 text-yellow-400 border border-yellow-500/30">
      <Minus size={10} /> Empate
    </span>
  )
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[9px] font-bold uppercase tracking-wider bg-primary/15 text-primary border border-primary/30">
      <Clock size={10} /> Em votação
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

export default function OnuHistoryPage() {
  const [items, setItems] = useState<Resolution[]>([])
  const [counts, setCounts] = useState<Record<string, Counts>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      await supabase.rpc('un_finalize_expired')

      const { data, error } = await supabase
        .from('un_resolutions')
        .select(`
          *,
          author:countries!author_country_id(id,name,flag_emoji,flag_url,slug),
          vetoed_by:countries!vetoed_by_country_id(id,name,flag_emoji,flag_url,slug)
        `)
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) console.error('[ONU] history error:', error)

      const list = parseResolutionList(data)
      setItems(list)

      const ids = list.map(r => r.id)
      if (ids.length > 0) {
        const { data: v, error: vErr } = await supabase
          .from('un_votes')
          .select('resolution_id, vote')
          .in('resolution_id', ids)
        if (vErr) console.error('[ONU] history votes error:', vErr)

        const voteRows = parseVoteCountRows(v)
        const c: Record<string, Counts> = {}
        ids.forEach(id => { c[id] = { in_favour: 0, against: 0, abstention: 0 } })
        for (const row of voteRows) {
          if (!isVoteValue(row.vote)) continue
          if (c[row.resolution_id]) c[row.resolution_id][row.vote]++
        }
        setCounts(c)
      }

      setLoading(false)
    }
    void load()
  }, [])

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

        <div className="flex items-center gap-2">
          <Link
            href="/game/onu"
            className="text-white/50 hover:text-white bg-[#101A2E] hover:bg-white/10 border border-[#1B2A44] p-1.5 rounded-sm transition-colors"
            aria-label="Voltar"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="flex items-center gap-1.5">
            <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
            <h1 className="text-[11px] font-bold text-white uppercase tracking-widest flex items-center gap-1.5">
              <History size={13} className="text-primary" /> HISTÓRICO DE RESOLUÇÕES
            </h1>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-6 text-center shadow-lg">
            <Landmark size={32} className="mx-auto mb-2 text-white/20" />
            <p className="text-[11px] font-mono uppercase tracking-widest text-white/40">
              Nenhuma resolução registrada.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {items.map(r => {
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
  )
}