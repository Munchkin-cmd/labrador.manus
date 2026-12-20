'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { X, ShieldAlert, Loader2, Sword, Mountain } from 'lucide-react'

type Equipment = { type: string; name: string; damage: number }
type MilitaryStock = { units: Record<string, number>; tech_levels: Record<string, number> }
type Quantities = Record<string, number>
type AttackItem = { unit_type: string; quantity: number }

type AttackResult = {
  success: boolean
  message?: string
  error?: string
  damage?: number
  money_cost?: number
  food_cost?: number
  water_cost?: number
  oil_cost?: number
  terrain_relief?: string | null
}

type TerrainRule = { atk_multiplier: number; def_multiplier: number }

interface AttackModalProps {
  warId: string
  countryId: number
  originRegionId: string
  targetRegionId: string
  onClose: () => void
  onSuccess: () => void
}

const LOGISTICS_TYPES = new Set(['infantry', 'tank', 'artillery', 'destroyer', 'submarine'])
const OIL_TYPES = new Set(['tank', 'artillery', 'destroyer', 'submarine'])

const EQUIPMENT_NAMES: Record<string, string> = {
  infantry: 'Infantaria', tank: 'Tanque', artillery: 'Artilharia',
  aircraft: 'Aeronave', helicopter: 'Helicóptero', drone: 'Drone',
  missile: 'Míssil', nuclear_warhead: 'Ogiva Nuclear',
  destroyer: 'Destróier', submarine: 'Submarino',
}

function prettyName(type: string): string {
  const known = EQUIPMENT_NAMES[type.toLowerCase()]
  if (known) return known
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function parseCatalogRow(row: unknown): Equipment | null {
  if (typeof row !== 'object' || row === null) return null
  const c = row as Record<string, unknown>
  if (typeof c.type !== 'string' || c.type.trim() === '') return null
  const type = c.type.trim()
  const damage = Number(c.damage ?? 0)
  if (!Number.isFinite(damage)) return null
  return { type, name: prettyName(type), damage }
}

function parseMilitaryRow(row: unknown): MilitaryStock | null {
  if (typeof row !== 'object' || row === null) return null
  const c = row as Record<string, unknown>
  const units: Record<string, number> = {}
  for (const [key, value] of Object.entries(c)) {
    if (['tech_levels', 'id', 'country_id', 'created_at', 'updated_at'].includes(key)) continue
    const num = Number(value)
    if (Number.isFinite(num) && num >= 0) units[key] = num
  }
  const tech_levels: Record<string, number> = {}
  if (typeof c.tech_levels === 'object' && c.tech_levels !== null) {
    for (const [k, v] of Object.entries(c.tech_levels as Record<string, unknown>)) {
      const n = Number(v)
      if (Number.isFinite(n)) tech_levels[k] = n
    }
  }
  return { units, tech_levels }
}

function parseAttackResult(value: unknown): AttackResult | null {
  if (typeof value !== 'object' || value === null) return null
  const c = value as Record<string, unknown>
  if (typeof c.success !== 'boolean') return null
  const r: AttackResult = { success: c.success }
  if (typeof c.message === 'string') r.message = c.message
  if (typeof c.error === 'string') r.error = c.error
  if (typeof c.terrain_relief === 'string') r.terrain_relief = c.terrain_relief
  for (const f of ['damage', 'money_cost', 'food_cost', 'water_cost', 'oil_cost'] as const) {
    const n = Number(c[f] ?? 0)
    if (Number.isFinite(n)) r[f] = n
  }
  return r
}

function packagesFor(quantity: number): number {
  return Math.ceil(quantity / 100)
}

function pctFromMult(mult: number): number {
  return Math.round((mult - 1) * 100)
}

export function AttackModal({
  warId, countryId, originRegionId, targetRegionId, onClose, onSuccess,
}: AttackModalProps) {
  const [catalog, setCatalog] = useState<Equipment[]>([])
  const [military, setMilitary] = useState<MilitaryStock | null>(null)
  const [xpMultiplier, setXpMultiplier] = useState(1)
  const [quantities, setQuantities] = useState<Quantities>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [targetRelief, setTargetRelief] = useState<string | null>(null)
  const [terrainRules, setTerrainRules] = useState<Record<string, TerrainRule>>({})
  const [participantSide, setParticipantSide] = useState<'attacker' | 'defender' | null>(null)

  useEffect(() => {
    let cancelled = false
    async function loadData() {
      setLoading(true)
      setError('')
      const [catR, milR, xpR, regR, partR] = await Promise.all([
        supabase.from('equipment_catalog').select('*'),
        countryId > 0 ? supabase.from('military').select('*').eq('country_id', countryId).maybeSingle() : Promise.resolve({ data: null, error: null }),
        countryId > 0 ? supabase.from('combat_xp').select('experience').eq('country_id', countryId).maybeSingle() : Promise.resolve({ data: null, error: null }),
        supabase.from('regions').select('relief').eq('id', targetRegionId).maybeSingle(),
        countryId > 0 ? supabase.from('war_participants').select('side').eq('war_id', warId).eq('country_id', countryId).maybeSingle() : Promise.resolve({ data: null, error: null }),
      ])
      if (cancelled) return

      if (catR.error) setError(catR.error.message)
      else setCatalog((catR.data ?? []).map(parseCatalogRow).filter((r): r is Equipment => r !== null).sort((a, b) => a.type.localeCompare(b.type)))

      if (milR.error) setError(milR.error.message)
      else setMilitary(parseMilitaryRow(milR.data))

      const exp = Number((xpR.data as { experience?: number } | null)?.experience ?? 0)
      setXpMultiplier(exp >= 55000 ? 1.9 : exp >= 40000 ? 1.8 : exp >= 30000 ? 1.7 : exp >= 22000 ? 1.6 : exp >= 15000 ? 1.5 : exp >= 10000 ? 1.4 : exp >= 6000 ? 1.3 : exp >= 3000 ? 1.2 : exp >= 1000 ? 1.1 : 1)

      const relief = (regR.data as { relief?: string | null } | null)?.relief ?? null
      setTargetRelief(relief)

      const sideRaw = (partR.data as { side?: string } | null)?.side ?? null
      setParticipantSide(sideRaw === 'attacker' || sideRaw === 'defender' ? sideRaw : null)

      if (relief) {
        const { data: rulesData } = await supabase
          .from('terrain_combat_rules')
          .select('unit_type, atk_multiplier, def_multiplier')
          .eq('relief', relief)
        if (!cancelled && rulesData) {
          const map: Record<string, TerrainRule> = {}
          for (const r of rulesData as Array<{ unit_type: string; atk_multiplier: number; def_multiplier: number }>) {
            map[r.unit_type] = { atk_multiplier: Number(r.atk_multiplier), def_multiplier: Number(r.def_multiplier) }
          }
          setTerrainRules(map)
        }
      }
      setLoading(false)
    }
    void loadData()
    return () => { cancelled = true }
  }, [countryId, warId, targetRegionId])

  function stockOf(type: string): number {
    if (!military) return 0
    return Number(military.units[type] ?? 0)
  }

  function terrainMultFor(type: string): number {
    if (!participantSide) return 1
    const rule = terrainRules[type]
    if (!rule) return 1
    return participantSide === 'attacker' ? rule.atk_multiplier : rule.def_multiplier
  }

  function techMultFor(type: string): number {
    const lvl = military?.tech_levels[type] ?? 0
    return 1 + lvl * 0.1
  }

  function handleQtyChange(type: string, value: string) {
    const parsed = Number.parseInt(value, 10)
    const q = Number.isFinite(parsed) && parsed > 0 ? parsed : 0
    setQuantities(prev => ({ ...prev, [type]: Math.min(q, stockOf(type)) }))
  }

  const summary = useMemo(() => {
    let totalDamage = 0, totalMoney = 0, totalFood = 0, totalWater = 0, totalOil = 0, totalSoldiers = 0
    for (const item of catalog) {
      const q = quantities[item.type] ?? 0
      if (q <= 0) continue
      const lower = item.type.toLowerCase()
      const tech = techMultFor(item.type)
      const terrain = terrainMultFor(item.type)
      totalDamage += q * item.damage * xpMultiplier * tech * terrain
      if (LOGISTICS_TYPES.has(lower)) {
        const pk = packagesFor(q); totalMoney += pk; totalFood += pk; totalWater += pk
      }
      if (OIL_TYPES.has(lower)) totalOil += packagesFor(q)
      if (lower === 'infantry') totalSoldiers += q
    }
    return { totalDamage, totalMoney, totalFood, totalWater, totalOil, totalSoldiers }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, military, quantities, xpMultiplier, terrainRules, participantSide])

  async function handleSubmit() {
    const itemsPayload: AttackItem[] = Object.entries(quantities)
      .filter(([, q]) => typeof q === 'number' && q > 0)
      .map(([unit_type, quantity]) => ({ unit_type, quantity }))
    if (itemsPayload.length === 0) { setError('Selecione pelo menos uma unidade para atacar.'); return }
    setSubmitting(true); setError('')
    const { data, error: rpcError } = await supabase.rpc('send_attack', {
      p_war_id: warId, p_country_id: countryId, p_items: itemsPayload,
      p_origin_region_id: originRegionId, p_target_region_id: targetRegionId,
    })
    if (rpcError) { setError(rpcError.message); setSubmitting(false); return }
    const result = parseAttackResult(data)
    if (!result) { setError('A resposta do servidor possui formato inválido.'); setSubmitting(false); return }
    if (!result.success) { setError(result.error ?? 'Erro desconhecido ao enviar ataque.'); setSubmitting(false); return }
    onSuccess(); onClose(); setSubmitting(false)
  }

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80">
        <Loader2 className="animate-spin text-white" size={32} />
      </div>
    )
  }

  const totalStock = catalog.reduce((acc, item) => acc + stockOf(item.type), 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="my-auto flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-700 px-4 py-3">
          <h2 className="flex items-center gap-2 text-lg md:text-xl font-bold text-white">
            <Sword className="text-red-500" size={20} /> Enviar ataque
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {error && (
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-700 bg-red-900/50 p-2.5 text-sm text-red-200">
              <ShieldAlert size={16} /> {error}
            </div>
          )}

          {targetRelief && participantSide && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-800/60 p-2.5 text-xs md:text-sm">
              <div className="flex items-center gap-2 text-slate-200">
                <Mountain size={16} className="text-sky-400" />
                Terreno: <strong className="text-sky-400">{targetRelief}</strong>
              </div>
              <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                participantSide === 'attacker'
                  ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                  : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
              }`}>
                Você está {participantSide === 'attacker' ? 'atacando' : 'defendendo'}
              </span>
            </div>
          )}

          <div className="mb-3 rounded-lg border border-yellow-700/50 bg-yellow-900/20 p-2.5 text-xs md:text-sm text-yellow-200">
            Multiplicador de dano por XP: <strong className="text-yellow-400">{xpMultiplier.toFixed(1)}x</strong>
          </div>

          {catalog.length === 0 ? (
            <div className="rounded-lg border border-slate-700 bg-slate-800 p-4 text-sm text-slate-300">
              Nenhum equipamento encontrado no catálogo.
            </div>
          ) : totalStock === 0 ? (
            <div className="mb-3 rounded-lg border border-slate-700 bg-slate-800 p-3 text-xs text-slate-300">
              Você não possui unidades militares no momento. Produza equipamentos para atacar.
            </div>
          ) : null}

          {catalog.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5">
              {catalog.map((item) => {
                const stock = stockOf(item.type)
                const disabled = stock <= 0
                const terrain = terrainMultFor(item.type)
                const tech = techMultFor(item.type)
                const pctTerrain = pctFromMult(terrain)
                const unitDamage = item.damage * xpMultiplier * tech * terrain
                return (
                  <div key={item.type} className={`flex items-center justify-between gap-2 rounded-lg border border-slate-700 p-2.5 ${disabled ? 'bg-slate-800/40 opacity-60' : 'bg-slate-800'}`}>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-white text-sm">{item.name}</p>
                      <p className="text-[11px] text-slate-400">
                        Estoque: {stock.toLocaleString()} | Base: {item.damage}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                        Efetivo/un.: <strong className="text-red-300">{unitDamage.toFixed(1)}</strong>
                        {terrain !== 1 && (
                          <span className={pctTerrain >= 0 ? 'text-green-400' : 'text-red-400'}>
                            {' '}· terreno {pctTerrain >= 0 ? '+' : ''}{pctTerrain}%
                          </span>
                        )}
                        {tech !== 1 && <span className="text-purple-300"> · tech ×{tech.toFixed(2)}</span>}
                        {xpMultiplier !== 1 && <span className="text-yellow-300"> · XP ×{xpMultiplier.toFixed(1)}</span>}
                      </p>
                    </div>
                    <input
                      type="number" min={0} max={stock} disabled={disabled}
                      value={quantities[item.type] || ''}
                      onChange={(e) => handleQtyChange(item.type, e.target.value)}
                      className="w-24 rounded border border-slate-600 bg-slate-900 p-1.5 text-center text-white outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-50"
                      placeholder="0"
                    />
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="border-t border-slate-700 bg-slate-800/50 px-4 py-3 rounded-b-xl">
          <div className="mb-3 grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-slate-400">Dano estimado</p>
              <p className="text-lg font-bold text-red-400">{Math.round(summary.totalDamage).toLocaleString()}</p>
            </div>
            <div>
              <p className="text-slate-400">Soldados enviados</p>
              <p className="text-lg font-bold text-white">{summary.totalSoldiers.toLocaleString()}</p>
            </div>
            <div className="col-span-2">
              <p className="text-slate-400">Custo deste ataque</p>
              <p className="font-bold text-yellow-400 text-[11px] font-mono">
                {summary.totalMoney.toLocaleString()} money · {summary.totalFood.toLocaleString()} food · {summary.totalWater.toLocaleString()} water · {summary.totalOil.toLocaleString()} oil
              </p>
              <p className="mt-1 text-[10px] text-slate-500">1 pacote a cada 100 unidades (arredonda p/ cima).</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting || summary.totalDamage <= 0}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 py-2.5 font-bold text-white hover:bg-red-500 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="animate-spin" size={18} /> : 'Confirmar ataque'}
          </button>
        </div>
      </div>
    </div>
  )
}