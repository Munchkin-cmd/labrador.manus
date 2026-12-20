'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuthStore } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import { formatMoney, formatNumber } from '@/utils/format'
import {
  Shield, Swords, Plane, Ship, Target, Bomb, Users, Zap,
  CheckCircle2, XCircle, Minus, Plus, Loader2, Cpu,
  Banknote, Coins, Pickaxe, Droplet, Hammer, Radiation,
  Wheat, Droplets, MapPin, type LucideIcon,
} from 'lucide-react'

interface Military {
  id: string
  country_id: number
  infantry: number
  tank: number
  artillery: number
  aircraft: number
  helicopter: number
  drone: number
  missile: number
  destroyer: number
  submarine: number
  nuclear_warhead: number
  tech_levels: Record<string, number> | null
}

interface Building {
  building_type: string
  region_id: string
}

interface RegionOption {
  id: string
  name: string | null
}

interface EquipmentCatalog {
  id: string
  type: string
  damage: number
  image_url: string | null
  requires_building: string | null
  requires_policy: string | null
  cost_money: number
  cost_gold: number
  cost_iron: number
  cost_oil: number
  cost_steel: number
  cost_uranium: number
  cost_food: number | null
  cost_water: number | null
  maint_money: number
}

interface RpcResult {
  success: boolean
  error?: string
  message?: string
}

type FeedbackState = { type: 'success' | 'error'; msg: string } | null

const MILITARY_UNITS: Array<{
  key: string
  label: string
  icon: LucideIcon
  description: string
}> = [
  { key: 'infantry', label: 'Soldados', icon: Users, description: 'Infantaria básica para ocupação e combate.' },
  { key: 'tank', label: 'Tanques', icon: Shield, description: 'Blindados pesados para quebrar linhas inimigas.' },
  { key: 'artillery', label: 'Artilharia', icon: Bomb, description: 'Fogo de longo alcance.' },
  { key: 'aircraft', label: 'Aeronaves', icon: Plane, description: 'Superioridade aérea e bombardeios.' },
  { key: 'helicopter', label: 'Helicópteros', icon: Plane, description: 'Apoio aéreo e transporte rápido.' },
  { key: 'drone', label: 'Drones', icon: Target, description: 'Vigilância e ataques precisos.' },
  { key: 'missile', label: 'Mísseis', icon: Swords, description: 'Ataques de longa distância devastadores.' },
  { key: 'destroyer', label: 'Navios', icon: Ship, description: 'Poder naval para controle costeiro.' },
  { key: 'submarine', label: 'Submarinos', icon: Ship, description: 'Guerra naval furtiva.' },
  { key: 'nuclear_warhead', label: 'Ogivas', icon: Zap, description: 'Arma de destruição em massa.' },
]

const RESOURCE_META: Record<string, { icon: LucideIcon; label: string }> = {
  money: { icon: Banknote, label: 'Dinheiro' },
  gold: { icon: Coins, label: 'Ouro' },
  iron: { icon: Pickaxe, label: 'Ferro' },
  oil: { icon: Droplet, label: 'Petróleo' },
  steel: { icon: Hammer, label: 'Aço' },
  uranium: { icon: Radiation, label: 'Urânio' },
  food: { icon: Wheat, label: 'Comida' },
  water: { icon: Droplets, label: 'Água' },
}

const DEFAULT_BANNER = 'https://images.unsplash.com/photo-1579912422987-aa812e1e1984?q=80&w=2000&auto=format&fit=crop'

function getOwnedUnitCount(military: Military | null, key: string): number {
  if (!military) return 0
  const value = (military as unknown as Record<string, unknown>)[key]
  const num = Number(value)
  return Number.isFinite(num) ? num : 0
}

export default function ArmyPage() {
  const { country } = useAuthStore()

  const [military, setMilitary] = useState<Military | null>(null)
  const [buildings, setBuildings] = useState<Building[]>([])
  const [regions, setRegions] = useState<RegionOption[]>([])
  const [catalog, setCatalog] = useState<EquipmentCatalog[]>([])
  const [bannerUrl, setBannerUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const [isProcessing, setIsProcessing] = useState<string | null>(null)
  const [upgradingTech, setUpgradingTech] = useState<string | null>(null)
  const [quantities, setQuantities] = useState<Record<string, string | number>>({})
  const [selectedRegions, setSelectedRegions] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<FeedbackState>(null)

  const fetchData = useCallback(async () => {
    if (!country?.id) return

    const [milRes, bldRes, catRes, countryRes, regRes] = await Promise.all([
      supabase.from('military').select('*').eq('country_id', country.id).maybeSingle(),
      supabase
        .from('buildings')
        .select('building_type, region_id')
        .eq('country_id', country.id)
        .eq('is_built', true),
      supabase.from('equipment_catalog').select('*'),
      supabase.from('countries').select('military_banner_url').eq('id', country.id).single(),
      supabase.from('regions').select('id, name').eq('country_id', country.id).order('name'),
    ])

    setMilitary((milRes.data as Military | null) ?? null)
    setBuildings((bldRes.data as Building[] | null) ?? [])
    setCatalog((catRes.data as EquipmentCatalog[] | null) ?? [])
    setRegions((regRes.data as RegionOption[] | null) ?? [])

    if (countryRes.data?.military_banner_url) {
      setBannerUrl(countryRes.data.military_banner_url)
    }

    setLoading(false)
  }, [country?.id])

  useEffect(() => {
    void fetchData()
  }, [fetchData])

  // Se o país tiver regiões e nenhuma foi selecionada ainda, default = primeira
  useEffect(() => {
    if (regions.length === 0) return
    setSelectedRegions((prev) => {
      if (Object.keys(prev).length > 0) return prev
      const firstRegionId = regions[0].id
      const next: Record<string, string> = {}
      for (const unit of MILITARY_UNITS) next[unit.key] = firstRegionId
      return next
    })
  }, [regions])

  const builtTypesByRegion = (regionId: string): Set<string> => {
    const s = new Set<string>()
    for (const b of buildings) {
      if (b.region_id === regionId) {
        s.add(b.building_type.trim().toLowerCase())
      }
    }
    return s
  }

  const handleUpgradeTech = async (unitKey: string) => {
    if (!country?.id) return
    setUpgradingTech(unitKey)
    setFeedback(null)

    const { data, error } = await supabase.rpc('upgrade_tech_level', {
      p_country_id: country.id,
      p_unit_type: unitKey,
    })

    const result = data as unknown as RpcResult
    if (error || !result?.success) {
      setFeedback({ type: 'error', msg: error?.message || result?.error || 'Erro ao pesquisar tecnologia.' })
    } else {
      setFeedback({ type: 'success', msg: result.message || 'Tecnologia atualizada.' })
      await fetchData()
    }
    setUpgradingTech(null)
  }

  async function handleHire(unitKey: string) {
    if (!country?.id) return
    const regionId = selectedRegions[unitKey] || regions[0]?.id
    if (!regionId) {
      setFeedback({ type: 'error', msg: 'Selecione uma região para produzir.' })
      return
    }
    const qty = Number(quantities[unitKey]) || 1
    setIsProcessing(unitKey)
    setFeedback(null)

    const { data, error } = await supabase.rpc('produce_equipment', {
      p_country_id: country.id,
      p_unit_type: unitKey,
      p_quantity: qty,
      p_region_id: regionId,
    })

    const result = data as unknown as RpcResult
    if (error || !result?.success) {
      setFeedback({ type: 'error', msg: error?.message || result?.error || 'Erro ao produzir.' })
    } else {
      setFeedback({ type: 'success', msg: result.message || 'Tropas contratadas com sucesso.' })
      await fetchData()
      setQuantities((prev) => ({ ...prev, [unitKey]: '' }))
    }
    setIsProcessing(null)
  }

  async function handleFire(unitKey: string) {
    if (!country?.id) return
    const qty = Number(quantities[unitKey]) || 1
    if (!confirm(`Tem certeza que deseja demitir ${qty} unidades? Você receberá 50% do valor de volta.`)) return

    setIsProcessing(unitKey)
    setFeedback(null)

    const { data, error } = await supabase.rpc('disband_equipment', {
      p_country_id: country.id,
      p_unit_type: unitKey,
      p_quantity: qty,
    })

    const result = data as unknown as RpcResult
    if (error || !result?.success) {
      setFeedback({ type: 'error', msg: error?.message || result?.error || 'Erro ao demitir.' })
    } else {
      setFeedback({ type: 'success', msg: result.message || 'Tropas demitidas com sucesso.' })
      await fetchData()
      setQuantities((prev) => ({ ...prev, [unitKey]: '' }))
    }
    setIsProcessing(null)
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  const techLevels = military?.tech_levels ?? {}
  const hasRegions = regions.length > 0

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* BANNER */}
        <div className="relative w-full h-36 md:h-48 rounded-sm overflow-hidden border border-[#1B2A44] shadow-lg">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${bannerUrl || DEFAULT_BANNER})` }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/60 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-3 flex items-end gap-2.5">
            <div className="w-10 h-10 rounded-sm bg-black/60 border border-[#1B2A44] flex items-center justify-center backdrop-blur-md shrink-0">
              <Swords className="text-primary" size={20} />
            </div>
            <div className="min-w-0">
              <h1 className="text-base md:text-lg font-black text-white uppercase tracking-widest drop-shadow-lg truncate">
                Comando Militar
              </h1>
              <p className="text-white/50 font-mono text-[10px] uppercase tracking-wider mt-0.5 truncate">
                Recrute e gerencie as forças armadas
              </p>
            </div>
          </div>
        </div>

        {/* AVISO: país congelado sem regiões */}
        {!hasRegions && (
          <div className="flex items-start gap-2 rounded-sm border border-red-500/20 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-400">
            <XCircle size={14} className="shrink-0 mt-0.5" />
            <span>País congelado: você não possui regiões para produzir unidades militares.</span>
          </div>
        )}

        {/* FEEDBACK */}
        {feedback && (
          <div
            className={`flex items-start gap-2 rounded-sm border px-2.5 py-2 text-[11px] ${
              feedback.type === 'success'
                ? 'border-green-500/20 bg-green-500/10 text-green-400'
                : 'border-red-500/20 bg-red-500/10 text-red-400'
            }`}
          >
            {feedback.type === 'success'
              ? <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
              : <XCircle size={14} className="shrink-0 mt-0.5" />}
            <span>{feedback.msg}</span>
          </div>
        )}

        {/* GRID */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {MILITARY_UNITS.map((unit) => {
            const eqCatalog = catalog.find(
              (c) => c.type.trim().toLowerCase() === unit.key.trim().toLowerCase(),
            )

            const requiredBuildings = (eqCatalog?.requires_building ?? '')
              .split(',')
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean)

            const selectedRegion = selectedRegions[unit.key] || regions[0]?.id || ''

            // Se tem regiões, checa na região selecionada. Se não tem regiões, fica bloqueado.
            const builtTypes = selectedRegion ? builtTypesByRegion(selectedRegion) : new Set<string>()
            const isUnlocked =
              hasRegions &&
              (requiredBuildings.length === 0 ||
                requiredBuildings.every((req) => builtTypes.has(req)))

            const owned = getOwnedUnitCount(military, unit.key)
            const processing = isProcessing === unit.key
            const isUpgrading = upgradingTech === unit.key

            const unitTechLevel = Number(techLevels[unit.key] ?? 0)
            const techBonus = unitTechLevel * 10
            const nextTechCost = 100000 * (unitTechLevel + 1)
            const nextTechCostGold = 300 * (unitTechLevel + 1)

            const imgSrc = eqCatalog?.image_url ?? null
            const hasCatalog = Boolean(eqCatalog)

            const costEntries: Array<[string, number]> = hasCatalog
              ? [
                  ['money', eqCatalog?.cost_money ?? 0],
                  ['gold', eqCatalog?.cost_gold ?? 0],
                  ['iron', eqCatalog?.cost_iron ?? 0],
                  ['oil', eqCatalog?.cost_oil ?? 0],
                  ['steel', eqCatalog?.cost_steel ?? 0],
                  ['uranium', eqCatalog?.cost_uranium ?? 0],
                  ['food', eqCatalog?.cost_food ?? 0],
                  ['water', eqCatalog?.cost_water ?? 0],
                ]
              : []

            const maintMoney = eqCatalog?.maint_money ?? 0

            return (
              <div
                key={unit.key}
                className={`bg-[#0B1220] border rounded-sm overflow-hidden flex flex-col shadow-lg ${
                  isUnlocked ? 'border-[#1B2A44]' : 'border-red-500/20 opacity-70 grayscale-[50%]'
                }`}
              >
                {/* IMAGEM */}
                <div className="relative w-full h-28 bg-black/50 flex items-center justify-center">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={unit.label}
                      className="w-full h-full object-cover"
                      onError={(e) => { e.currentTarget.style.display = 'none' }}
                    />
                  ) : (
                    <unit.icon size={36} className="text-white/10" />
                  )}
                  <div className="absolute top-1.5 right-1.5 bg-black/80 px-1.5 py-0.5 rounded-sm border border-white/20 backdrop-blur-md">
                    <span className="text-[9px] font-bold text-white uppercase tracking-wider">
                      Qtd: <strong className="text-primary text-[11px]">{formatNumber(owned)}</strong>
                    </span>
                  </div>
                </div>

                {/* CORPO */}
                <div className="p-2.5 flex flex-col flex-1 gap-2">

                  {/* TÍTULO */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <unit.icon size={14} className="text-primary shrink-0" />
                      <h3 className="text-[11px] font-bold text-white uppercase tracking-wider truncate">
                        {unit.label}
                      </h3>
                    </div>
                    {isUnlocked
                      ? <CheckCircle2 size={13} className="text-green-400 shrink-0" />
                      : <XCircle size={13} className="text-red-400 shrink-0" />}
                  </div>

                  {/* DESCRIÇÃO */}
                  <p className="text-[10px] text-white/50 font-mono leading-snug min-h-[28px]">
                    {unit.description}
                  </p>

                  {/* CUSTOS */}
                  {hasCatalog && (
                    <div className="bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-[10px] font-mono">
                      <div className="mb-1.5">
                        <p className="text-[9px] text-white/40 uppercase tracking-wider mb-1">
                          Custo unitário
                        </p>
                        <ResourceList entries={costEntries} colorClass="text-green-400" />
                      </div>
                      <div className="border-t border-[#1B2A44] pt-1.5">
                        <p className="text-[9px] text-white/40 uppercase tracking-wider mb-1">
                          Manutenção / turno
                        </p>
                        {maintMoney > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-red-400">
                            <Banknote size={10} />
                            {formatMoney(maintMoney)}
                          </span>
                        ) : (
                          <span className="text-white/25 text-[9px] italic">Sem custo</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* SELETOR DE REGIÃO */}
                  {hasRegions && (
                    <div className="flex items-center gap-1.5">
                      <MapPin size={11} className="text-primary shrink-0" />
                      <select
                        value={selectedRegion}
                        onChange={(e) => setSelectedRegions((prev) => ({ ...prev, [unit.key]: e.target.value }))}
                        className="flex-1 bg-[#101A2E] border border-[#1B2A44] rounded-sm px-1.5 py-1 text-[10px] font-mono text-white focus:outline-none focus:border-primary"
                      >
                        {regions.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name || 'Região sem nome'}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* REQUISITOS */}
                  {!isUnlocked && (
                    <div className="text-[9px] text-red-400 font-mono bg-red-500/10 p-2 rounded-sm border border-red-500/20 uppercase tracking-wider">
                      {!hasRegions
                        ? 'Requer uma região'
                        : `Requer nesta região: ${requiredBuildings.join(', ')}`}
                    </div>
                  )}

                  {/* CONTROLES */}
                  {isUnlocked && (
                    <div className="mt-auto flex flex-col gap-2">

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => void handleFire(unit.key)}
                          disabled={processing || owned < (Number(quantities[unit.key]) || 1)}
                          className="w-8 h-8 shrink-0 bg-red-600 hover:bg-red-500 disabled:opacity-30 text-white rounded-sm flex items-center justify-center transition-colors shadow-md"
                          title="Demitir tropas"
                        >
                          <Minus size={14} strokeWidth={3} />
                        </button>

                        <input
                          type="number"
                          min={1}
                          value={quantities[unit.key] === undefined ? '' : quantities[unit.key]}
                          onChange={(e) => {
                            const val = e.target.value
                            setQuantities((prev) => ({
                              ...prev,
                              [unit.key]: val === '' ? '' : Number(val),
                            }))
                          }}
                          placeholder="Qtd"
                          className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm text-center text-white font-mono font-bold py-1.5 text-[11px] focus:outline-none focus:border-primary placeholder:text-white/20"
                        />

                        <button
                          onClick={() => void handleHire(unit.key)}
                          disabled={processing || !selectedRegion}
                          className="w-8 h-8 shrink-0 bg-green-600 hover:bg-green-500 disabled:opacity-30 text-white rounded-sm flex items-center justify-center transition-colors shadow-md"
                          title="Contratar tropas"
                        >
                          {processing
                            ? <Loader2 size={14} className="animate-spin" />
                            : <Plus size={14} strokeWidth={3} />}
                        </button>
                      </div>

                      <div className="flex flex-col gap-1.5 border-t border-[#1B2A44] pt-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[9px] font-bold text-purple-400 uppercase tracking-widest">
                            Sup. Tecnológica
                          </span>
                          <div className="flex gap-1">
                            {[1, 2, 3, 4, 5].map((lvl) => (
                              <div
                                key={lvl}
                                className={`h-2 w-4 transition-all duration-300 ${
                                  unitTechLevel >= lvl
                                    ? 'bg-purple-500 shadow-[0_0_6px_rgba(168,85,247,0.7)]'
                                    : 'bg-purple-900/30 border border-purple-500/20'
                                }`}
                                style={{ clipPath: 'polygon(0 0, 100% 0, 100% 70%, 70% 100%, 0 100%)' }}
                              />
                            ))}
                          </div>
                        </div>

                        {unitTechLevel < 5 ? (
                          <button
                            onClick={() => void handleUpgradeTech(unit.key)}
                            disabled={isUpgrading}
                            className="text-[9px] font-bold text-purple-400 hover:text-purple-300 transition-colors flex items-center justify-center gap-1 uppercase tracking-wider bg-purple-500/10 border border-purple-500/20 px-2 py-1 rounded-sm disabled:opacity-50"
                          >
                            {isUpgrading
                              ? <><Loader2 size={10} className="animate-spin" /> Pesquisando...</>
                              : <><Cpu size={10} /> Upgrade: {formatMoney(nextTechCost)} ({formatMoney(nextTechCostGold)} ouro)</>}
                          </button>
                        ) : (
                          <span className="text-[9px] font-bold text-yellow-400 uppercase tracking-wider bg-yellow-500/10 border border-yellow-500/20 px-2 py-1 rounded-sm text-center">
                            Nível Máximo (+{techBonus}%)
                          </span>
                        )}
                      </div>

                    </div>
                  )}

                </div>
              </div>
            )
          })}
        </div>

      </div>
    </div>
  )
}

function ResourceList({ entries, colorClass }: { entries: Array<[string, number]>; colorClass: string }) {
  const items = entries.filter(([, value]) => Number.isFinite(value) && value > 0)
  if (items.length === 0) {
    return <span className="text-white/25 text-[9px] italic">Sem custo</span>
  }
  return (
    <div className="flex flex-wrap gap-x-2.5 gap-y-0.5">
      {items.map(([key, value]) => {
        const meta = RESOURCE_META[key]
        if (!meta) return null
        const Icon = meta.icon
        return (
          <span key={key} className={`inline-flex items-center gap-0.5 text-[10px] font-mono ${colorClass}`}>
            <Icon size={10} />
            {formatNumber(value)}
          </span>
        )
      })}
    </div>
  )
}