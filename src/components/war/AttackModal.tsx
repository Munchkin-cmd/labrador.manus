'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { X, ShieldAlert, Loader2, Sword, Mountain } from 'lucide-react'

type Equipment = {
  type: string
  name: string
  damage: number
}

type MilitaryStock = {
  units: Record<string, number>
  tech_levels: Record<string, number>
}

type Quantities = Record<string, number>

type AttackItem = {
  unit_type: string
  quantity: number
}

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

type TerrainRule = {
  atk_multiplier: number
  def_multiplier: number
}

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
  infantry: 'Infantaria',
  tank: 'Tanque',
  artillery: 'Artilharia',
  aircraft: 'Aeronave',
  helicopter: 'Helicóptero',
  drone: 'Drone',
  missile: 'Míssil',
  nuclear_warhead: 'Ogiva Nuclear',
  destroyer: 'Destróier',
  submarine: 'Submarino',
}

function prettyName(type: string): string {
  const known = EQUIPMENT_NAMES[type.toLowerCase()]
  if (known) return known
  return type
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function parseCatalogRow(row: unknown): Equipment | null {
  if (typeof row !== 'object' || row === null) return null
  const candidate = row as Record<string, unknown>
  const typeRaw = candidate.type
  if (typeof typeRaw !== 'string' || typeRaw.trim() === '') return null

  const type = typeRaw.trim()
  const damage = Number(candidate.damage ?? 0)
  if (!Number.isFinite(damage)) return null

  return { type, name: prettyName(type), damage }
}

function parseMilitaryRow(row: unknown): MilitaryStock | null {
  if (typeof row !== 'object' || row === null) return null
  const candidate = row as Record<string, unknown>

  const units: Record<string, number> = {}
  for (const [key, value] of Object.entries(candidate)) {
    if (
      key === 'tech_levels' ||
      key === 'id' ||
      key === 'country_id' ||
      key === 'created_at' ||
      key === 'updated_at'
    ) {
      continue
    }
    const num = Number(value)
    if (Number.isFinite(num) && num >= 0) units[key] = num
  }

  const techLevels: Record<string, number> = {}
  const rawTech = candidate.tech_levels
  if (typeof rawTech === 'object' && rawTech !== null) {
    for (const [key, value] of Object.entries(rawTech as Record<string, unknown>)) {
      const level = Number(value)
      if (Number.isFinite(level)) techLevels[key] = level
    }
  }

  return { units, tech_levels: techLevels }
}

function parseAttackResult(value: unknown): AttackResult | null {
  if (typeof value !== 'object' || value === null) return null
  const candidate = value as Record<string, unknown>
  if (typeof candidate.success !== 'boolean') return null

  const result: AttackResult = { success: candidate.success }
  if (typeof candidate.message === 'string') result.message = candidate.message
  if (typeof candidate.error === 'string') result.error = candidate.error
  if (typeof candidate.terrain_relief === 'string') result.terrain_relief = candidate.terrain_relief

  for (const field of ['damage', 'money_cost', 'food_cost', 'water_cost', 'oil_cost'] as const) {
    const num = Number(candidate[field] ?? 0)
    if (Number.isFinite(num)) result[field] = num
  }

  return result
}

function packagesFor(quantity: number): number {
  return Math.ceil(quantity / 100)
}

function pctFromMult(mult: number): number {
  return Math.round((mult - 1) * 100)
}

export function AttackModal({
  warId,
  countryId,
  originRegionId,
  targetRegionId,
  onClose,
  onSuccess,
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

      const [catalogResponse, militaryResponse, xpResponse, regionResponse, participantResponse] = await Promise.all([
        supabase.from('equipment_catalog').select('*'),
        countryId > 0
          ? supabase.from('military').select('*').eq('country_id', countryId).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        countryId > 0
          ? supabase.from('combat_xp').select('experience').eq('country_id', countryId).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        supabase.from('regions').select('relief').eq('id', targetRegionId).maybeSingle(),
        countryId > 0
          ? supabase.from('war_participants').select('side').eq('war_id', warId).eq('country_id', countryId).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ])

      if (cancelled) return

      if (catalogResponse.error) setError(catalogResponse.error.message)
      else {
        const parsedCatalog = (catalogResponse.data ?? [])
          .map(parseCatalogRow)
          .filter((row): row is Equipment => row !== null)
          .sort((a, b) => a.type.localeCompare(b.type))
        setCatalog(parsedCatalog)
      }

      if (militaryResponse.error) setError(militaryResponse.error.message)
      else setMilitary(parseMilitaryRow(militaryResponse.data))

      if (xpResponse.error) setError(xpResponse.error.message)

      const experience = Number((xpResponse.data as { experience?: number } | null)?.experience ?? 0)
      const calculatedMultiplier =
        experience >= 55000 ? 1.9
        : experience >= 40000 ? 1.8
        : experience >= 30000 ? 1.7
        : experience >= 22000 ? 1.6
        : experience >= 15000 ? 1.5
        : experience >= 10000 ? 1.4
        : experience >= 6000 ? 1.3
        : experience >= 3000 ? 1.2
        : experience >= 1000 ? 1.1
        : 1

      setXpMultiplier(calculatedMultiplier)

      const relief = (regionResponse.data as { relief?: string | null } | null)?.relief ?? null
      setTargetRelief(relief)

      const sideRaw = (participantResponse.data as { side?: string } | null)?.side ?? null
      setParticipantSide(sideRaw === 'attacker' || sideRaw === 'defender' ? sideRaw : null)

      if (relief) {
        const { data: rulesData } = await supabase
          .from('terrain_combat_rules')
          .select('unit_type, atk_multiplier, def_multiplier')
          .eq('relief', relief)

        if (!cancelled && rulesData) {
          const map: Record<string, TerrainRule> = {}
          for (const r of rulesData as Array<{ unit_type: string; atk_multiplier: number; def_multiplier: number }>) {
            map[r.unit_type] = {
              atk_multiplier: Number(r.atk_multiplier),
              def_multiplier: Number(r.def_multiplier),
            }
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

  function handleQtyChange(type: string, value: string) {
    const parsedValue = Number.parseInt(value, 10)
    const quantity = Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : 0
    const stock = stockOf(type)
    setQuantities((previous) => ({
      ...previous,
      [type]: Math.min(quantity, stock),
    }))
  }

  const summary = useMemo(() => {
    let totalDamage = 0
    let totalMoney = 0
    let totalFood = 0
    let totalWater = 0
    let totalOil = 0
    let totalSoldiers = 0

    for (const item of catalog) {
      const quantity = quantities[item.type] ?? 0
      if (quantity <= 0) continue

      const lower = item.type.toLowerCase()
      const technologyLevel =
        military?.tech_levels[item.type] ?? military?.tech_levels[lower] ?? 0
      const technologyMultiplier = 1 + technologyLevel * 0.1
      const terrainMult = terrainMultFor(item.type)

      totalDamage += quantity * item.damage * xpMultiplier * technologyMultiplier * terrainMult

      if (LOGISTICS_TYPES.has(lower)) {
        const packages = packagesFor(quantity)
        totalMoney += packages
        totalFood += packages
        totalWater += packages
      }
      if (OIL_TYPES.has(lower)) {
        totalOil += packagesFor(quantity)
      }
      if (lower === 'infantry') totalSoldiers += quantity
    }

    return { totalDamage, totalMoney, totalFood, totalWater, totalOil, totalSoldiers }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, military, quantities, xpMultiplier, terrainRules, participantSide])

  async function handleSubmit() {
    const itemsPayload: AttackItem[] = Object.entries(quantities)
      .filter(([, quantity]) => typeof quantity === 'number' && quantity > 0)
      .map(([unit_type, quantity]) => ({ unit_type, quantity }))

    if (itemsPayload.length === 0) {
      setError('Selecione pelo menos uma unidade para atacar.')
      return
    }

    setSubmitting(true)
    setError('')

    const { data, error: rpcError } = await supabase.rpc('send_attack', {
      p_war_id: warId,
      p_country_id: countryId,
      p_items: itemsPayload,
      p_origin_region_id: originRegionId,
      p_target_region_id: targetRegionId,
    })

    if (rpcError) {
      setError(rpcError.message)
      setSubmitting(false)
      return
    }

    const result = parseAttackResult(data)
    if (!result) {
      setError('A resposta do servidor possui formato inválido.')
      setSubmitting(false)
      return
    }
    if (!result.success) {
      setError(result.error ?? 'Erro desconhecido ao enviar ataque.')
      setSubmitting(false)
      return
    }

    onSuccess()
    onClose()
    setSubmitting(false)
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-700 p-4">
          <h2 className="flex items-center gap-2 text-xl font-bold text-white">
            <Sword className="text-red-500" /> Enviar ataque
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 transition-colors hover:text-white"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-6">
          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-700 bg-red-900/50 p-3 text-sm text-red-200">
              <ShieldAlert size={16} />
              {error}
            </div>
          )}

          {/* TERRENO DA BATALHA */}
          {targetRelief && participantSide && (
            <div className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-800/60 p-3 text-sm">
              <div className="flex items-center gap-2 text-slate-200">
                <Mountain size={16} className="text-sky-400" />
                Terreno da batalha: <strong className="text-sky-400">{targetRelief}</strong>
              </div>
              <span className={`rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${
                participantSide === 'attacker'
                  ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                  : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
              }`}>
                Você está {participantSide === 'attacker' ? 'atacando' : 'defendendo'}
              </span>
            </div>
          )}

          <div className="mb-4 rounded-lg border border-yellow-700/50 bg-yellow-900/20 p-3 text-sm text-yellow-200">
            Multiplicador de dano por XP:{' '}
            <strong className="text-yellow-400">{xpMultiplier.toFixed(1)}x</strong>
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
            <div className="grid grid-cols-1 gap-3">
              {catalog.map((item) => {
                const stock = stockOf(item.type)
                const disabled = stock <= 0
                const terrainMult = terrainMultFor(item.type)
                const pct = pctFromMult(terrainMult)
                const showTerrain = targetRelief && participantSide && terrainMult !== 1

                return (
                  <div
                    key={item.type}
                    className={`flex items-center justify-between gap-2 rounded-lg border border-slate-700 p-3 ${
                      disabled ? 'bg-slate-800/40 opacity-60' : 'bg-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white">{item.name}</p>
                      <p className="text-xs text-slate-400">
                        Estoque: {stock.toLocaleString()} | Dano base: {item.damage}
                      </p>
                      {showTerrain && (
                        <p className={`text-[11px] font-mono font-bold mt-0.5 ${
                          pct >= 0 ? 'text-green-400' : 'text-red-400'
                        }`}>
                          {participantSide === 'attacker' ? 'Ataque' : 'Defesa'} em {targetRelief}: {pct >= 0 ? '+' : ''}{pct}% (×{terrainMult.toFixed(2)})
                        </p>
                      )}
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={stock}
                      disabled={disabled}
                      value={quantities[item.type] || ''}
                      onChange={(event) => handleQtyChange(item.type, event.target.value)}
                      className="w-28 rounded border border-slate-600 bg-slate-900 p-2 text-center text-white outline-none focus:ring-2 focus:ring-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                      placeholder="0"
                    />
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="rounded-b-xl border-t border-slate-700 bg-slate-800/50 p-6">
          <div className="mb-6 grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-slate-400">Dano estimado</p>
              <p className="text-lg font-bold text-red-400">
                {Math.round(summary.totalDamage).toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Soldados enviados</p>
              <p className="text-lg font-bold text-white">
                {summary.totalSoldiers.toLocaleString()}
              </p>
            </div>
            <div className="col-span-2">
              <p className="text-slate-400">Custo deste ataque</p>
              <p className="font-bold text-yellow-400">
                {summary.totalMoney.toLocaleString()} money ·{' '}
                {summary.totalFood.toLocaleString()} food ·{' '}
                {summary.totalWater.toLocaleString()} water ·{' '}
                {summary.totalOil.toLocaleString()} oil
              </p>
              <p className="mt-1 text-xs text-slate-500">
                O cálculo usa 1 pacote para cada 100 unidades, arredondando para cima.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting || summary.totalDamage <= 0}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 py-3 font-bold text-white transition-colors hover:bg-red-500 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="animate-spin" size={20} /> : 'Confirmar ataque'}
          </button>
        </div>
      </div>
    </div>
  )
}