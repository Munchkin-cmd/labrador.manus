'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import { formatMoney, formatNumber } from '@/utils/format'
import { ArrowLeft, Upload, Loader2 } from 'lucide-react'
import { BUILDING_IMAGES } from '@/components/buildingImages'

const DEFAULT_BG =
  'https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?q=80&w=2000&auto=format&fit=crop'
const FALLBACK_IMG =
  'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?q=80&w=400&auto=format&fit=crop'

/**
 * Hipótese provisória: o RPC construct_building ainda não expõe a regra oficial
 * do progressivo. Até essa regra ser confirmada no banco, cada edifício já
 * existente na região acrescenta 5% ao custo e à manutenção.
 */
const PROGRESSIVE_RATE_PER_BUILDING = 5

type RpcResult = {
  success: boolean
  error?: string
  message?: string
}

type PricePairProps = {
  label: string
  baseValue: number
  quantity: number
  progressiveRate: number
  inflationRate: number
  money?: boolean
  showZero?: boolean
  className?: string
}

function toNumber(value: unknown): number {
  const parsed = Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

function round(value: number): number {
  return Math.round(toNumber(value))
}

function inflationFactor(inflationRate: number): number {
  // A inflação é percentual: 5 significa 5%, portanto divide por 100.
  return 1 + Math.max(0, toNumber(inflationRate)) / 100
}

function progressiveFactor(progressiveRate: number): number {
  return 1 + Math.max(0, toNumber(progressiveRate)) / 100
}

function adjustedValue(
  baseValue: number,
  quantity: number,
  progressiveRate: number,
  inflationRate: number,
): number {
  const oldValue = toNumber(baseValue) * Math.max(0, toNumber(quantity))
  return round(
    oldValue *
      progressiveFactor(progressiveRate) *
      inflationFactor(inflationRate),
  )
}

function oldValue(baseValue: number, quantity: number): number {
  return round(toNumber(baseValue) * Math.max(0, toNumber(quantity)))
}

function PricePair({
  label,
  baseValue,
  quantity,
  progressiveRate,
  inflationRate,
  money = false,
  showZero = false,
  className = 'text-white',
}: PricePairProps) {
  const old = oldValue(baseValue, quantity)
  const adjusted = adjustedValue(
    baseValue,
    quantity,
    progressiveRate,
    inflationRate,
  )

  if (old <= 0 && !showZero) return null

  const format = (value: number) =>
    money ? formatMoney(value) : formatNumber(value)

  return (
    <span className={className}>
      {label}:{' '}
      <span className="text-white/40 line-through">{format(old)}</span>{' '}
      <strong>{format(adjusted)}</strong>
    </span>
  )
}

export default function RegionDetailPage() {
  const params = useParams()
  const router = useRouter()
  const { country } = useAuthStore()
  const regionId = params.id as string

  const [region, setRegion] = useState<any>(null)
  const [economy, setEconomy] = useState<any>(null)
  const [catalog, setCatalog] = useState<any[]>([])
  const [buildings, setBuildings] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCategory, setSelectedCategory] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [buildQty, setBuildQty] = useState<Record<string, number | undefined>>({})
  const [isBuilding, setIsBuilding] = useState<string | null>(null)

  async function loadData() {
    if (!regionId || !country?.id) return

    try {
      const [regionRes, ecoRes, catRes, bldRes] = await Promise.all([
        supabase.from('regions').select('*').eq('id', regionId).single(),
        supabase
          .from('economy')
          .select('*')
          .eq('country_id', country.id)
          .maybeSingle(),
        supabase.from('building_catalog').select('*').order('category'),
        supabase
          .from('buildings')
          .select('*')
          .eq('region_id', regionId)
          .eq('is_built', true),
      ])

      if (regionRes.error || !regionRes.data) {
        alert('Região não encontrada.')
        router.push('/game/regioes')
        return
      }

      setRegion(regionRes.data)
      setEconomy(ecoRes.data)
      setCatalog(catRes.data || [])
      setBuildings(bldRes.data || [])

      if (catRes.data?.length) {
        const categories = [
          ...new Set(catRes.data.map((item: any) => item.category)),
        ]
        setSelectedCategory(categories[0] as string)
      }
    } catch (error) {
      console.error(error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [regionId, country?.id])

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !country?.id) return

    setUploading(true)
    const fileExt = file.name.split('.').pop()
    const filePath = `${country.id}_${regionId}_${Date.now()}.${fileExt}`

    const { error: uploadError } = await supabase.storage
      .from('regions')
      .upload(filePath, file, { upsert: true })

    if (uploadError) {
      alert(
        `Erro no upload. O bucket 'regions' é público? Detalhe: ${uploadError.message}`,
      )
      setUploading(false)
      return
    }

    const { data: urlData } = supabase.storage
      .from('regions')
      .getPublicUrl(filePath)

    await supabase
      .from('regions')
      .update({ image_url: urlData.publicUrl })
      .eq('id', regionId)

    setRegion((current: any) => ({ ...current, image_url: urlData.publicUrl }))
    setUploading(false)
  }

  async function handleBuild(buildingType: string) {
    if (!country?.id) return

    const quantity = Math.max(1, Math.floor(toNumber(buildQty[buildingType]) || 1))
    const catalogItem = catalog.find(item => item.type === buildingType)
    const inflation = Math.max(0, toNumber(economy?.inflation))
    const existingBuildings = buildings.reduce(
      (total, building) => total + toNumber(building.quantity || 1),
      0,
    )
    const progressive = existingBuildings * PROGRESSIVE_RATE_PER_BUILDING

    // Esta validação é apenas um retorno visual rápido. O RPC continua sendo
    // a autoridade final, pois precisa validar todos os recursos no banco.
    if (catalogItem && economy) {
      const requiredMoney = adjustedValue(
        catalogItem.cost_money,
        quantity,
        progressive,
        inflation,
      )

      if (toNumber(economy.money) < requiredMoney) {
        alert(
          `Dinheiro insuficiente. Necessário: ${formatMoney(requiredMoney)}, disponível: ${formatMoney(toNumber(economy.money))}`,
        )
        return
      }
    }

    setIsBuilding(buildingType)

    const { data, error } = await supabase.rpc('construct_building', {
      p_country_id: country.id,
      p_region_id: regionId,
      p_building_type: buildingType,
      p_quantity: quantity,
    })

    const result = data as RpcResult
    if (error || !result?.success) {
      alert(`❌ Erro: ${error?.message || result?.error || 'Falha na construção.'}`)
    } else {
      setBuildQty(current => ({ ...current, [buildingType]: undefined }))
      await loadData()
    }

    setIsBuilding(null)
  }

  const groupedCatalog = useMemo(
    () =>
      catalog.reduce((acc: Record<string, any[]>, item: any) => {
        if (!acc[item.category]) acc[item.category] = []
        acc[item.category].push(item)
        return acc
      }, {}),
    [catalog],
  )

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  const categories = Object.keys(groupedCatalog)
  const currentCategoryItems = selectedCategory
    ? groupedCatalog[selectedCategory] || []
    : []
  const population = toNumber(region?.population)
  const populationGrowth = toNumber(region?.population_growth)
  const pollution = toNumber(region?.pollution)
  const diseases = toNumber(region?.diseases)
  const terrain = region?.terrain || 'Desconhecido'
  const totalBuildings = buildings.reduce(
    (total, building) => total + toNumber(building.quantity || 1),
    0,
  )
  const inflation = Math.max(0, toNumber(economy?.inflation))
  const progressive = totalBuildings * PROGRESSIVE_RATE_PER_BUILDING

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col pb-24 pt-68">
      <div className="relative h-64 w-full group md:h-80">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `url(${region.image_url || DEFAULT_BG})`,
          }}
        />
        <div className="absolute inset-0 bg-black/40" />

        <Link
          href="/game/regioes"
          className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-full bg-black/60 p-2.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-md transition-all hover:bg-black/90"
        >
          <ArrowLeft size={16} /> Voltar
        </Link>

        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="absolute right-4 top-4 z-10 flex items-center gap-2 rounded-lg bg-black/60 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-md transition-all hover:bg-black/90 disabled:opacity-50"
        >
          {uploading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Upload size={16} />
          )}
          {uploading ? 'Enviando...' : 'Alterar Foto'}
        </button>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleImageUpload}
          accept="image/*"
          className="hidden"
        />

        <div className="absolute bottom-0 w-full bg-gradient-to-t from-[#0a0f18] to-transparent p-6">
          <h1 className="text-4xl font-black text-white drop-shadow-lg md:text-5xl">
            {region.name}
          </h1>
        </div>
      </div>

      <div className="mb-8 border-x border-b border-surface-border bg-surface-card shadow-2xl">
        <div className="border-b border-primary/30 bg-primary/20 p-2 text-center">
          <h2 className="text-sm font-bold uppercase tracking-widest text-primary-light">
            Estatísticas da Cidade
          </h2>
        </div>
        <div className="grid grid-cols-2 divide-x divide-y divide-surface-border text-sm font-mono md:grid-cols-3">
          <div className="flex items-center justify-between p-3">
            <span className="text-white/50">Infraestrutura</span>
            <span className="font-bold text-white">{formatNumber(totalBuildings)}</span>
          </div>
          <div className="flex items-center justify-between p-3">
            <span className="text-white/50">População</span>
            <span className="text-white">{formatNumber(population)}</span>
          </div>
          <div className="flex items-center justify-between p-3">
            <span className="text-white/50">Cresc. Populacional</span>
            <span className={populationGrowth >= 0 ? 'text-green-400' : 'text-red-400'}>
              {populationGrowth > 0 ? '+' : ''}{populationGrowth.toFixed(1)}%
            </span>
          </div>
          <div className="flex items-center justify-between p-3">
            <span className="text-white/50">Poluição</span>
            <span className="text-white">{pollution.toFixed(1)} Pts</span>
          </div>
          <div className="flex items-center justify-between p-3">
            <span className="text-white/50">Doenças</span>
            <span className={diseases > 0 ? 'text-red-400' : 'text-green-400'}>
              {diseases.toFixed(1)} Pts
            </span>
          </div>
          <div className="flex items-center justify-between p-3 capitalize">
            <span className="text-white/50">Terreno</span>
            <span className="text-white">{terrain}</span>
          </div>
        </div>
      </div>

      <div className="mb-6 flex flex-col gap-2 px-4 text-xs text-white/60 md:flex-row md:items-center md:justify-between">
        <span>
          Inflação atual:{' '}
          <strong className="text-amber-300">{round(inflation)}%</strong>
        </span>
        <span>
          Progressivo regional:{' '}
          <strong className="text-purple-300">{round(progressive)}%</strong>{' '}
          ({totalBuildings} edifícios existentes × {PROGRESSIVE_RATE_PER_BUILDING}%)
        </span>
        <span className="text-white/40">
          Valores: antigo riscado → valor reajustado
        </span>
      </div>

      <div className="flex flex-col gap-8 px-4 lg:flex-row">
        <div className="flex w-full shrink-0 flex-col gap-1 lg:w-64">
          <h3 className="mb-2 border-b border-white/10 pb-2 text-xs font-bold uppercase tracking-widest text-white/40">
            Melhorias ({formatNumber(totalBuildings)})
          </h3>
          {categories.map(category => (
            <button
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm font-bold transition-colors ${
                selectedCategory === category
                  ? 'border-primary/30 bg-primary/20 text-primary-light'
                  : 'border-transparent text-white/60 hover:bg-white/5'
              }`}
            >
              {category}
              <span className="rounded bg-black/40 px-2 py-0.5 text-[10px] text-white/50">
                {groupedCatalog[category].reduce(
                  (total, item) =>
                    total +
                    buildings
                      .filter(building => building.building_type === item.type)
                      .reduce((sum, building) => sum + toNumber(building.quantity || 1), 0),
                  0,
                )}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-1 flex-col gap-6">
          {currentCategoryItems.map((item: any) => {
            const owned = buildings
              .filter(building => building.building_type === item.type)
              .reduce((total, building) => total + toNumber(building.quantity || 1), 0)
            const isCurrentBuilding = isBuilding === item.type
            const imgSrc = BUILDING_IMAGES?.[item.type] || FALLBACK_IMG
            const quantity = Math.max(1, Math.floor(toNumber(buildQty[item.type]) || 1))

            return (
              <div
                key={item.type}
                className="flex flex-col gap-6 rounded-xl border border-surface-border bg-surface-card p-4 shadow-lg md:flex-row"
              >
                <div className="flex w-full shrink-0 flex-col gap-2 md:w-48">
                  <h4 className="text-sm font-bold text-white">{item.name}</h4>
                  <div className="relative h-32 w-full overflow-hidden rounded-lg border border-white/10 bg-black/50">
                    <img src={imgSrc} alt={item.name} className="h-full w-full object-cover" />
                    <div className="absolute right-2 top-2 rounded border border-white/10 bg-black/70 px-2 py-1 text-xs font-bold text-white">
                      {owned}
                    </div>
                  </div>
                </div>

                <div className="flex w-full shrink-0 flex-col justify-center gap-2 md:w-40">
                  <button
                    onClick={() => handleBuild(item.type)}
                    disabled={isCurrentBuilding}
                    className="flex w-full items-center justify-center gap-1 rounded bg-blue-600 py-2 text-xs font-bold uppercase text-white shadow transition-colors hover:bg-blue-500 disabled:opacity-50"
                  >
                    {isCurrentBuilding ? <Loader2 size={16} className="animate-spin" /> : 'Construir +'}
                  </button>
                  <input
                    type="number"
                    min={1}
                    placeholder="Qtd"
                    value={buildQty[item.type] ?? ''}
                    onChange={event => {
                      const value = event.target.value
                      setBuildQty(current => ({
                        ...current,
                        [item.type]: value === '' ? undefined : Number(value),
                      }))
                    }}
                    className="w-full rounded border border-white/10 bg-black/50 py-1.5 text-center font-mono text-sm text-white placeholder:text-white/20 focus:border-primary focus:outline-none"
                  />
                  <button
                    onClick={() => alert('Função de demolir será implementada!')}
                    disabled={owned === 0}
                    className="w-full rounded bg-red-600 py-2 text-xs font-bold uppercase text-white shadow transition-colors hover:bg-red-500 disabled:opacity-30"
                  >
                    Demolir -
                  </button>
                </div>

                <div className="flex-1 border-t border-white/10 pt-4 font-mono text-sm leading-relaxed text-white/70 md:border-l md:border-t-0 md:pl-6 md:pt-0">
                  <p className="mb-3 text-white/90">
                    {item.description || 'Melhore sua infraestrutura construindo este edifício.'}
                  </p>

                  <div className="mb-3 grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                    <PricePair
                      label={`Custo (${quantity}x)`}
                      baseValue={item.cost_money}
                      quantity={quantity}
                      progressiveRate={progressive}
                      inflationRate={inflation}
                      money
                      className="text-green-400"
                    />
                    <PricePair
                      label="Madeira"
                      baseValue={item.cost_wood}
                      quantity={quantity}
                      progressiveRate={progressive}
                      inflationRate={inflation}
                      className="text-orange-400"
                    />
                    <PricePair
                      label="Aço"
                      baseValue={item.cost_steel}
                      quantity={quantity}
                      progressiveRate={progressive}
                      inflationRate={inflation}
                      className="text-cyan-400"
                    />
                    <PricePair
                      label="Energia"
                      baseValue={item.energy_cost}
                      quantity={quantity}
                      progressiveRate={progressive}
                      inflationRate={inflation}
                      className="text-red-400"
                    />
                    <PricePair
                      label="Carvão"
                      baseValue={item.cost_coal}
                      quantity={quantity}
                      progressiveRate={progressive}
                      inflationRate={inflation}
                      className="text-slate-300"
                    />
                    <PricePair
                      label="Ferro"
                      baseValue={item.cost_iron}
                      quantity={quantity}
                      progressiveRate={progressive}
                      inflationRate={inflation}
                      className="text-slate-200"
                    />
                    <PricePair
                      label="Petróleo"
                      baseValue={item.cost_oil}
                      quantity={quantity}
                      progressiveRate={progressive}
                      inflationRate={inflation}
                      className="text-yellow-300"
                    />
                    <PricePair
                      label="Ouro"
                      baseValue={item.cost_gold}
                      quantity={quantity}
                      progressiveRate={progressive}
                      inflationRate={inflation}
                      className="text-yellow-400"
                    />
                    <PricePair
                      label="Urânio"
                      baseValue={item.cost_uranium}
                      quantity={quantity}
                      progressiveRate={progressive}
                      inflationRate={inflation}
                      className="text-lime-400"
                    />
                  </div>

                  <div className="mb-3 rounded-lg border border-amber-400/20 bg-amber-400/5 p-2 text-xs">
                    <PricePair
                      label="Manutenção"
                      baseValue={item.maint_money}
                      quantity={quantity}
                      progressiveRate={progressive}
                      inflationRate={inflation}
                      money
                      showZero
                      className="text-amber-300"
                    />
                    <p className="mt-1 text-[10px] text-white/40">
                      Aplicada somente enquanto o edifício estiver ativo. O RPC deve confirmar a mesma regra no banco.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                    {toNumber(item.profit_money) > 0 && (
                      <span>
                        Lucro:{' '}
                        <strong className="text-green-400">
                          +{formatMoney(round(item.profit_money))}
                        </strong>
                      </span>
                    )}
                    {item.produces && (
                      <span>
                        Produz:{' '}
                        <strong className="text-yellow-400">
                          +{formatNumber(round(item.produces_qty))} {item.produces}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
