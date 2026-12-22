'use client'

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Settings, X, Loader2, CheckCircle2, AlertTriangle, Hammer, Shield } from 'lucide-react'

// As funções admin_npc_* ainda não estão no database.ts: este wrapper evita erro de tipo no build.
type RpcResponse = { data: unknown; error: { message: string } | null }
const rpc = supabase.rpc.bind(supabase) as unknown as (
  fn: string,
  args?: Record<string, unknown>
) => Promise<RpcResponse>

type BuildingClass = 'productive' | 'civil' | 'military'

interface AuthRow {
  type: string
  name: string
  cls: BuildingClass
  global: boolean
  specific: number
}

const SLOTS: { slot: number; label: string }[] = [
  { slot: 0, label: 'Soldados' },
  { slot: 1, label: 'Tanques + Artilharia' },
  { slot: 2, label: 'Aeronaves + Helicópteros' },
  { slot: 3, label: 'Drones' },
  { slot: 4, label: 'Navios + Submarinos' },
  { slot: 5, label: 'Mísseis' },
]

function asRecord(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function isClass(v: unknown): v is BuildingClass {
  return v === 'productive' || v === 'civil' || v === 'military'
}

export default function NpcAdminPanel() {
  const [isAdmin, setIsAdmin] = useState(false)
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'buildings' | 'military'>('buildings')
  const [rows, setRows] = useState<AuthRow[]>([])
  const [loading, setLoading] = useState(false)
  const [busyType, setBusyType] = useState<string | null>(null)
  const [runningSlot, setRunningSlot] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const { data } = await supabase.rpc('is_admin')
      if (!cancelled) setIsAdmin(data === true)
    })()
    return () => { cancelled = true }
  }, [])

  // Erro fica fixo na tela; só o sucesso some sozinho.
  const showFeedback = useCallback((type: 'success' | 'error', message: string) => {
    setFeedback({ type, message })
    if (type === 'success') setTimeout(() => setFeedback(null), 4000)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setFeedback(null)
    const [authRes, catRes] = await Promise.all([
      rpc('admin_npc_get_authorizations'),
      supabase.from('building_catalog').select('type, name'),
    ])

    if (authRes.error) {
      showFeedback('error', `Erro ao carregar: ${authRes.error.message}`)
      setLoading(false)
      return
    }
    const root = asRecord(authRes.data)
    if (!root || root.success !== true || !Array.isArray(root.buildings)) {
      showFeedback('error', typeof root?.error === 'string' ? root.error : 'Resposta inválida do banco.')
      setLoading(false)
      return
    }

    const names = new Map<string, string>()
    for (const c of catRes.data ?? []) names.set(c.type, c.name ?? c.type)

    const parsed: AuthRow[] = []
    for (const item of root.buildings) {
      const r = asRecord(item)
      if (!r || typeof r.type !== 'string' || !isClass(r.class)) continue
      const countries = Array.isArray(r.authorized_countries) ? r.authorized_countries : []
      parsed.push({
        type: r.type,
        name: names.get(r.type) ?? r.type,
        cls: r.class,
        global: countries.some(c => c === null),
        specific: countries.filter(c => c !== null).length,
      })
    }
    parsed.sort((a, b) => a.name.localeCompare(b.name))
    setRows(parsed)
    if (parsed.length === 0) showFeedback('error', 'O banco respondeu, mas sem nenhum edifício na lista.')
    setLoading(false)
  }, [showFeedback])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  async function toggle(row: AuthRow) {
    setBusyType(row.type)
    setFeedback(null)
    const { data, error } = await rpc('admin_npc_set_authorization', {
      p_building_type: row.type,
      p_allowed: !row.global,
      p_country_id: null,
    })
    const res = asRecord(data)
    if (error) showFeedback('error', error.message)
    else if (!res || res.success !== true) showFeedback('error', typeof res?.error === 'string' ? res.error : 'Erro.')
    else await load()
    setBusyType(null)
  }

  async function runSlot(slot: number, label: string) {
    if (!confirm(`Rodar a produção militar "${label}" em todos os NPCs? Cada unidade é paga pelo NPC.`)) return
    setRunningSlot(slot)
    setFeedback(null)
    const { data, error } = await rpc('admin_npc_run_military_slot', { p_slot: slot, p_country_id: null })
    const res = asRecord(data)
    if (error) showFeedback('error', error.message)
    else if (!res || res.success !== true) showFeedback('error', typeof res?.error === 'string' ? res.error : 'Erro.')
    else showFeedback('success', `${Number(res.units_produced ?? 0)} unidades produzidas em ${Number(res.countries ?? 0)} países.`)
    setRunningSlot(null)
  }

  if (!isAdmin) return null

  const military = rows.filter(r => r.cls === 'military')
  const civil = rows.filter(r => r.cls === 'civil')
  const productiveCount = rows.filter(r => r.cls === 'productive').length

  const renderRow = (r: AuthRow) => (
    <div key={r.type} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-sm bg-[#101A2E] border border-[#1B2A44]">
      <div className="min-w-0">
        <span className="text-[11px] font-mono text-white/80 truncate block">{r.name}</span>
        {r.specific > 0 && (
          <span className="text-[9px] font-mono text-white/40">+ {r.specific} país(es) com autorização específica</span>
        )}
      </div>
      <button
        onClick={() => void toggle(r)}
        disabled={busyType === r.type}
        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm border transition-colors disabled:opacity-50 shrink-0 ${
          r.global
            ? 'text-green-400 bg-green-500/10 border-green-500/30 hover:bg-green-500/20'
            : 'text-white/50 bg-[#0B1220] border-[#1B2A44] hover:text-white'
        }`}
      >
        {busyType === r.type ? '...' : r.global ? 'Autorizado' : 'Bloqueado'}
      </button>
    </div>
  )

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white/70 hover:text-primary bg-[#101A2E] border border-[#1B2A44] hover:border-primary/40 px-2.5 py-2 rounded-sm transition-colors w-full"
      >
        <Settings size={12} /> Painel NPC (admin)
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-sm border border-[#1B2A44] bg-[#0B1220] shadow-2xl">

            <div className="flex items-center justify-between border-b border-[#1B2A44] p-3">
              <div className="flex items-center gap-1.5">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-white flex items-center gap-1.5">
                  <Shield size={13} className="text-primary" /> Painel dos NPCs
                </h3>
              </div>
              <button
                onClick={() => { setOpen(false); setFeedback(null) }}
                className="rounded-sm bg-[#101A2E] border border-[#1B2A44] p-1.5 text-white/60 hover:text-white transition-colors"
                aria-label="Fechar"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex gap-1.5 px-3 pt-3">
              {([['buildings', 'Autorizar edifícios'], ['military', 'Produção militar']] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`flex-1 text-[10px] font-bold uppercase tracking-wider py-1.5 rounded-sm border transition-colors ${
                    tab === key
                      ? 'bg-primary/15 text-primary border-primary/40'
                      : 'bg-[#101A2E] text-white/60 border-[#1B2A44] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">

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

              {tab === 'buildings' && (
                loading ? (
                  <div className="flex justify-center py-6"><Loader2 size={22} className="animate-spin text-primary" /></div>
                ) : (
                  <>
                    <p className="text-[10px] font-mono text-white/40">
                      A autorização vale para todos os NPCs e todas as regiões. {productiveCount} tipos produtivos são construídos automaticamente.
                    </p>
                    <div>
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <div className="w-1 h-3 bg-primary/60 rounded-sm shrink-0" />
                        <div className="text-[10px] font-bold text-white/60 uppercase tracking-widest">Militares · {military.length}</div>
                      </div>
                      <div className="flex flex-col gap-1">{military.map(renderRow)}</div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <div className="w-1 h-3 bg-primary/60 rounded-sm shrink-0" />
                        <div className="text-[10px] font-bold text-white/60 uppercase tracking-widest">Civis · {civil.length}</div>
                      </div>
                      <div className="flex flex-col gap-1">{civil.map(renderRow)}</div>
                    </div>
                  </>
                )
              )}

              {tab === 'military' && (
                <>
                  <p className="text-[10px] font-mono text-white/40">
                    Produz 1 unidade de cada tipo do slot em todos os NPCs. O NPC paga o custo e precisa do edifício exigido.
                    Em guerra a produção é automática.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {SLOTS.map(s => (
                      <button
                        key={s.slot}
                        onClick={() => void runSlot(s.slot, s.label)}
                        disabled={runningSlot !== null}
                        className="flex items-center justify-center gap-1.5 bg-primary hover:bg-primary-dark disabled:opacity-50 text-[#05202E] font-black py-2.5 rounded-sm transition-colors text-[11px] uppercase tracking-wider"
                      >
                        {runningSlot === s.slot ? <Loader2 size={14} className="animate-spin" /> : <Hammer size={14} />}
                        {s.label}
                      </button>
                    ))}
                  </div>
                </>
              )}

            </div>
          </div>
        </div>
      )}
    </>
  )
}