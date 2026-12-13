'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { X, ShieldAlert, Loader2, Sword } from 'lucide-react'

type EquipmentType =
  | 'infantry'
  | 'tank'
  | 'artillery'
  | 'aircraft'
  | 'helicopter'
  | 'drone'
  | 'missile'
  | 'nuclear_warhead'
  | 'destroyer'
  | 'submarine'

type MilitaryColumn =
  | 'infantry'
  | 'tank'
  | 'artillery'
  | 'aircraft'
  | 'helicopter'
  | 'drone'
  | 'missile'
  | 'nuclear_warhead'
  | 'destroyer'
  | 'submarine'

type Equipment = {
  type: EquipmentType
  name: string
  damage: number
}

type MilitaryStock = Record<MilitaryColumn, number> & {
  tech_levels: Record<string, number>
}

type Quantities = Partial<Record<EquipmentType, number>>

type AttackItem = {
  unit_type: EquipmentType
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
}

interface AttackModalProps {
  warId: string
  countryId: number
  originRegionId: string
  targetRegionId: string
  onClose: () => void
  onSuccess: () => void
}

const EQUIPMENT_TYPES: EquipmentType[] = [
  'infantry',
  'tank',
  'artillery',
  'aircraft',
  'helicopter',
  'drone',
  'missile',
  'nuclear_warhead',
  'destroyer',
  'submarine',
]

const MILITARY_COLUMN_BY_TYPE: Record<EquipmentType, MilitaryColumn> = {
  infantry: 'infantry',
  tank: 'tank',
  artillery: 'artillery',
  aircraft: 'aircraft',
  helicopter: 'helicopter',
  drone: 'drone',
  missile: 'missile',
  nuclear_warhead: 'nuclear_warhead',
  destroyer: 'destroyer',
  submarine: 'submarine',
}

const LOGISTICS_TYPES: EquipmentType[] = [
  'infantry',
  'tank',
  'artillery',
  'destroyer',
  'submarine',
]

const OIL_TYPES: EquipmentType[] = [
  'tank',
  'artillery',
  'destroyer',
  'submarine',
]

function isEquipmentType(value: unknown): value is EquipmentType {
  return typeof value === 'string' && EQUIPMENT_TYPES.includes(value as EquipmentType)
}

function parseCatalogRow(row: unknown): Equipment | null {
  if (typeof row !== 'object' || row === null) return null

  const candidate = row as Record<string, unknown>
  if (!isEquipmentType(candidate.type)) return null
  if (typeof candidate.name !== 'string') return null

  const damage = Number(candidate.damage ?? 0)
  if (!Number.isFinite(damage)) return null

  return {
    type: candidate.type,
    name: candidate.name,
    damage,
  }
}

function parseMilitaryRow(row: unknown): MilitaryStock | null {
  if (typeof row !== 'object' || row === null) return null

  const candidate = row as Record<string, unknown>
  const stock = {} as Record<MilitaryColumn, number>

  for (const column of EQUIPMENT_TYPES) {
    const value = Number(candidate[column] ?? 0)
    if (!Number.isFinite(value) || value < 0) return null
    stock[column] = value
  }

  const rawTechLevels = candidate.tech_levels
  const techLevels: Record<string, number> = {}

  if (typeof rawTechLevels === 'object' && rawTechLevels !== null) {
    for (const [key, value] of Object.entries(rawTechLevels)) {
      const level = Number(value)
      if (Number.isFinite(level)) techLevels[key] = level
    }
  }

  return {
    ...stock,
    tech_levels: techLevels,
  }
}

function parseAttackResult(value: unknown): AttackResult | null {
  if (typeof value !== 'object' || value === null) return null

  const candidate = value as Record<string, unknown>
  if (typeof candidate.success !== 'boolean') return null

  const result: AttackResult = {
    success: candidate.success,
  }

  if (typeof candidate.message === 'string') result.message = candidate.message
  if (typeof candidate.error === 'string') result.error = candidate.error

  const numericFields: Array<keyof Pick<
    AttackResult,
    'damage' | 'money_cost' | 'food_cost' | 'water_cost' | 'oil_cost'
  >> = ['damage', 'money_cost', 'food_cost', 'water_cost', 'oil_cost']

  for (const field of numericFields) {
    const numberValue = Number(candidate[field] ?? 0)
    if (Number.isFinite(numberValue)) result[field] = numberValue
  }

  return result
}

function packagesFor(quantity: number): number {
  return Math.ceil(quantity / 100)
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

  useEffect(() => {
    let cancelled = false

    async function loadData() {
      setLoading(true)
      setError('')

      const [catalogResponse, militaryResponse, xpResponse] = await Promise.all([
        supabase.from('equipment_catalog').select('type, name, damage'),
        supabase.from('military').select('*').eq('country_id', countryId).maybeSingle(),
        supabase.from('combat_xp').select('experience').eq('country_id', countryId).maybeSingle(),
      ])

      if (cancelled) return

      if (catalogResponse.error) {
        setError(catalogResponse.error.message)
      } else {
        const parsedCatalog = (catalogResponse.data ?? [])
          .map((row) => parseCatalogRow(row))
          .filter((row): row is Equipment => row !== null)
        setCatalog(parsedCatalog)
      }

      if (militaryResponse.error) {
        setError(militaryResponse.error.message)
      } else {
        setMilitary(parseMilitaryRow(militaryResponse.data))
      }

      if (xpResponse.error) {
        setError(xpResponse.error.message)
      }

      const experience = Number(xpResponse.data?.experience ?? 0)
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
      setLoading(false)
    }

    void loadData()

    return () => {
      cancelled = true
    }
  }, [countryId])

  function handleQtyChange(type: EquipmentType, value: string) {
    const parsedValue = Number.parseInt(value, 10)
    const quantity = Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : 0
    const stock = military?.[MILITARY_COLUMN_BY_TYPE[type]] ?? 0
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

      const technologyLevel = military?.tech_levels[item.type] ?? 0
      const technologyMultiplier = 1 + technologyLevel * 0.1
      totalDamage += quantity * item.damage * xpMultiplier * technologyMultiplier

      if (LOGISTICS_TYPES.includes(item.type)) {
        const packages = packagesFor(quantity)
        totalMoney += packages
        totalFood += packages
        totalWater += packages
      }

      if (OIL_TYPES.includes(item.type)) {
        totalOil += packagesFor(quantity)
      }

      if (item.type === 'infantry') totalSoldiers += quantity
    }

    return {
      totalDamage,
      totalMoney,
      totalFood,
      totalWater,
      totalOil,
      totalSoldiers,
    }
  }, [catalog, military, quantities, xpMultiplier])

  async function handleSubmit() {
    const itemsPayload: AttackItem[] = Object.entries(quantities)
      .filter((entry): entry is [EquipmentType, number] => {
        const [type, quantity] = entry
        return isEquipmentType(type) && typeof quantity === 'number' && quantity > 0
      })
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

          <div className="mb-4 rounded-lg border border-yellow-700/50 bg-yellow-900/20 p-3 text-sm text-yellow-200">
            Multiplicador de dano por XP:{' '}
            <strong className="text-yellow-400">{xpMultiplier.toFixed(1)}x</strong>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {catalog.map((item) => {
              const stock = military?.[MILITARY_COLUMN_BY_TYPE[item.type]] ?? 0
              if (stock <= 0) return null

              return (
                <div
                  key={item.type}
                  className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-800 p-3"
                >
                  <div>
                    <p className="font-bold text-white">{item.name}</p>
                    <p className="text-xs text-slate-400">
                      Estoque: {stock.toLocaleString()} | Dano base: {item.damage}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={stock}
                    value={quantities[item.type] || ''}
                    onChange={(event) => handleQtyChange(item.type, event.target.value)}
                    className="w-28 rounded border border-slate-600 bg-slate-900 p-2 text-center text-white outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="0"
                  />
                </div>
              )
            })}
          </div>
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
