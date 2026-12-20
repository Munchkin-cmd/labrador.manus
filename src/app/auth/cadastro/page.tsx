'use client'

import { useState, useEffect, useMemo, useRef, useCallback, type ReactNode } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import type { MapSelection } from '@/components/DynamicMap'
import {
  Eye,
  EyeOff,
  Loader2,
  Check,
  Globe,
  Shield,
  Users,
  Coins,
  MapPin,
  Crown,
  AlertTriangle,
  Building2,
} from 'lucide-react'

const DynamicMap = dynamic(() => import('@/components/DynamicMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-xs text-white/50">
      Carregando mapa...
    </div>
  ),
})

type RegionData = {
  population: number | null
}

type MapRegionRow = {
  id: string
  country_id: number | null
  iso3: string | null
  name: string | null
  coat_of_arms_source_url: string | null
}

type EconomyData = {
  money: number | null
}

type CountryRow = {
  id: number
  name: string
  is_active: boolean
  flag_emoji: string | null
  flag_url: string | null
  capital: string | null
  language: string | null
  religion: string | null
  state_structure: string | null
  regime: string | null
  slug: string | null
  color: string | null
}

type EconomyRow = {
  country_id: number | null
  money: number | null
}

type RegionRow = {
  country_id: number | null
  population: number | null
}

type BuildingRow = {
  region_id: string | null
  quantity: number | null
}

type CountryData = {
  id: number
  name: string
  is_active: boolean
  flag_emoji: string
  flag_url: string | null
  capital: string | null
  language: string | null
  religion: string | null
  state_structure: string | null
  regime: string | null
  slug: string | null
  color: string | null
  economy: EconomyData | null
  regions: RegionData[]
  buildings: number
}

type StatBoxProps = {
  icon: ReactNode
  label: string
  value: string | number
}

function StatBox({ icon, label, value }: StatBoxProps) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/20 p-3">
      <div className="mb-1 flex items-center gap-2 text-white/45">
        {icon}
        <span className="text-[9px] font-bold uppercase tracking-wider">
          {label}
        </span>
      </div>
      <p className="truncate text-sm font-bold text-white">{value}</p>
    </div>
  )
}

async function fetchAllRegions() {
  const pageSize = 1000
  const rows: (MapRegionRow & { population: number | null })[] = []

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('regions')
      .select('id, country_id, iso3, name, coat_of_arms_source_url, population')
      .range(from, from + pageSize - 1)

    if (error) return { data: rows, error }

    rows.push(...((data ?? []) as (MapRegionRow & { population: number | null })[]))
    if (!data || data.length < pageSize) break
  }

  return { data: rows, error: null }
}

export default function CadastroPage() {
  const router = useRouter()
  const [step, setStep] = useState<1 | 2>(1)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const [selectedCountry, setSelectedCountry] = useState<CountryData | null>(null)
  const [leaderName, setLeaderName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [countries, setCountries] = useState<CountryData[]>([])
  const [loadingCountries, setLoadingCountries] = useState(true)
  const [mapRegions, setMapRegions] = useState<MapRegionRow[]>([])

  // ref sempre atualizada de countries — usada no handleMapClick para evitar closure stale
  const countriesRef = useRef<CountryData[]>([])
  useEffect(() => {
    countriesRef.current = countries
  }, [countries])

  useEffect(() => {
    let mounted = true

    async function fetchCountries() {
      setLoadingCountries(true)

      const [countriesResult, economyResult, regionsResult, buildingsResult] = await Promise.all([
        supabase
          .from('countries')
          .select(
            'id, name, is_active, flag_emoji, flag_url, capital, language, religion, state_structure, regime, slug, color',
          )
          .order('name', { ascending: true }),
        supabase.from('economy').select('country_id, money'),
        fetchAllRegions(),
        supabase.from('buildings').select('region_id, quantity'),
      ])

      if (!mounted) return

      if (countriesResult.error) {
        console.error('Erro ao buscar países:', countriesResult.error)
        setCountries([])
        setLoadingCountries(false)
        return
      }

      if (economyResult.error) {
        console.error('Erro ao buscar economias:', economyResult.error)
      }

      if (regionsResult.error) {
        console.error('Erro ao buscar regiões:', regionsResult.error)
      }

      if (buildingsResult.error) {
        console.error('Erro ao buscar edifícios:', buildingsResult.error)
      }

      const countryRows: CountryRow[] = countriesResult.data ?? []
      const economyRows: EconomyRow[] = economyResult.data ?? []
      const allRegions = regionsResult.data ?? []
      const buildingRows: BuildingRow[] = buildingsResult.data ?? []
      const regionRows: RegionRow[] = allRegions

      const economyByCountry = new Map<number, EconomyData>()
      for (const economy of economyRows) {
        if (economy.country_id === null) continue
        economyByCountry.set(economy.country_id, { money: economy.money })
      }

      const regionsByCountry = new Map<number, RegionData[]>()
      for (const region of regionRows) {
        if (region.country_id === null) continue
        const existingRegions = regionsByCountry.get(region.country_id) ?? []
        existingRegions.push({ population: region.population })
        regionsByCountry.set(region.country_id, existingRegions)
      }

      // region_id → country_id (para agregar buildings por país)
      const regionCountryMap = new Map<string, number>()
      for (const r of allRegions) {
        if (r.country_id != null) regionCountryMap.set(r.id, r.country_id)
      }

      const buildingsByRegion = new Map<string, number>()
      for (const b of buildingRows) {
        if (!b.region_id) continue
        buildingsByRegion.set(b.region_id, (buildingsByRegion.get(b.region_id) ?? 0) + (b.quantity ?? 1))
      }

      const buildingsByCountry = new Map<number, number>()
      for (const [regionId, qty] of buildingsByRegion) {
        const countryId = regionCountryMap.get(regionId)
        if (countryId == null) continue
        buildingsByCountry.set(countryId, (buildingsByCountry.get(countryId) ?? 0) + qty)
      }

      const mappedCountries: CountryData[] = countryRows.map((country) => ({
        id: country.id,
        name: country.name,
        is_active: country.is_active,
        flag_emoji: country.flag_emoji ?? '🌐',
        flag_url: country.flag_url,
        capital: country.capital,
        language: country.language,
        religion: country.religion,
        state_structure: country.state_structure,
        regime: country.regime,
        slug: country.slug,
        color: country.color,
        economy: economyByCountry.get(country.id) ?? null,
        regions: regionsByCountry.get(country.id) ?? [],
        buildings: buildingsByCountry.get(country.id) ?? 0,
      }))

      setCountries(mappedCountries)
      setMapRegions(allRegions)
      setLoadingCountries(false)
    }

    void fetchCountries()

    return () => {
      mounted = false
    }
  }, [])

  const mapCountries = useMemo(
    () =>
      countries.map((country) => ({
        id: country.id,
        name: country.name,
        slug: country.slug,
        color: country.color,
      })),
    [countries],
  )

  // ✅ estável (useCallback sem deps) e lê countries via ref — evita closure stale
  // quando o GeoJSON do mapa carrega antes do fetchCountries terminar.
  const handleMapClick = useCallback(
    (
      _regionName: string,
      countryName: string,
      _coatOfArmsUrl?: string | null,
      _regionId?: string | null,
      selection?: MapSelection,
    ) => {
      const current = countriesRef.current
      const found =
        current.find((country) => country.id === selection?.countryId) ??
        current.find((country) => country.name === countryName)

      if (found) setSelectedCountry(found)
    },
    [],
  )

  async function handleRegister() {
    if (!selectedCountry) {
      setError('Selecione um país')
      return
    }

    if (!leaderName.trim()) {
      setError('Digite seu nome de líder')
      return
    }

    setLoading(true)
    setError('')

    const { error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          country_id: selectedCountry.id,
          leader_name: leaderName.trim(),
        },
      },
    })

    if (authError) {
      setError(authError.message || 'Erro ao criar conta.')
      setLoading(false)
      return
    }

    setLoading(false)
    router.push('/auth/login?cadastro=sucesso')
  }

  function formatNumber(value?: number | null) {
    const numericValue = Number(value ?? 0)

    if (!numericValue) return '0'
    if (numericValue >= 1e9) return `$${(numericValue / 1e9).toFixed(1)}B`
    if (numericValue >= 1e6) return `$${(numericValue / 1e6).toFixed(1)}M`
    if (numericValue >= 1e3) return `${(numericValue / 1e3).toFixed(1)}K`

    return numericValue.toString()
  }

  function getFlagDisplay(country: CountryData) {
    if (country.flag_url) {
      return (
        <img
          src={country.flag_url}
          alt={country.name}
          className="h-full w-full object-cover"
        />
      )
    }

    return <span className="text-3xl">{country.flag_emoji}</span>
  }

  const selectedCountryPop =
    selectedCountry?.regions.reduce(
      (total, region) => total + Number(region.population ?? 0),
      0,
    ) ?? 0

  const selectedCountryRegions = selectedCountry?.regions.length ?? 0
  const selectedCountryBuildings = selectedCountry?.buildings ?? 0
  const selectedCountryHabitantes = selectedCountryPop + selectedCountryBuildings

  return (
    <div className="flex min-h-screen flex-col bg-[#0a0f18] px-3 py-5 sm:px-6 lg:px-8 xl:px-10">
      <div className="mb-5 shrink-0 text-center sm:mb-7">
        <h1 className="text-3xl font-black tracking-tight text-white drop-shadow-md sm:text-4xl">
          labrador
        </h1>
        <p className="mt-1 text-sm text-white/60">
          Crie sua conta e escolha seu país
        </p>

        <div className="mx-auto mt-4 flex w-full max-w-xs gap-2">
          <div
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              step >= 1 ? 'bg-primary' : 'bg-white/10'
            }`}
          />
          <div
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              step >= 2 ? 'bg-primary' : 'bg-white/10'
            }`}
          />
        </div>
      </div>

      {step === 1 && (
        <div className="mx-auto flex w-full max-w-xl flex-col gap-5 rounded-2xl border border-surface-border bg-surface-card/80 p-6 shadow-2xl backdrop-blur-md sm:p-8">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-white">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/20 text-xs text-primary">
              1
            </span>
            Sua Conta
          </p>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-white/60">
              E-mail
            </label>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="seu@email.com"
              className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3.5 text-white transition-colors focus:border-primary/50 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-white/60">
              Senha
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3.5 pr-12 text-white transition-colors focus:border-primary/50 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-center text-sm font-semibold text-red-400">
              {error}
            </p>
          )}

          <button
            onClick={() => {
              if (!email.trim() || password.length < 6) {
                setError('Preencha todos os campos corretamente.')
                return
              }

              setError('')
              setStep(2)
            }}
            className="mt-2 w-full rounded-xl bg-primary py-3.5 font-black uppercase tracking-widest text-white shadow-lg shadow-primary/20 transition-all hover:bg-primary-light"
          >
            Próximo Passo
          </button>

          <Link
            href="/auth/login"
            className="text-center text-sm text-white/50 underline hover:text-white"
          >
            Já tenho uma conta
          </Link>
        </div>
      )}

      {step === 2 && (
        <div className="mx-auto flex h-[calc(100vh-175px)] min-h-[720px] w-full max-w-[1800px] animate-in flex-col gap-5 fade-in slide-in-from-right-4 duration-300 lg:flex-row xl:gap-7">
          <div className="flex w-full flex-col overflow-hidden rounded-2xl border border-surface-border bg-surface-card shadow-2xl lg:w-[32%] xl:w-[29%]">
            <div className="shrink-0 border-b border-surface-border bg-black/20 p-5">
              <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-white">
                <Globe size={16} className="text-primary" /> Territórios
              </p>
            </div>

            <div className="custom-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-[#0A0F1C] p-4">
              {loadingCountries ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="animate-spin text-primary" size={28} />
                </div>
              ) : countries.length === 0 ? (
                <div className="py-10 text-center font-mono text-xs uppercase text-white/40">
                  Nenhum país encontrado.
                </div>
              ) : (
                countries.map((country) => (
                  <button
                    key={country.id}
                    onClick={() => setSelectedCountry(country)}
                    className={`group flex items-center gap-4 rounded-xl border p-4 text-left transition-all ${
                      selectedCountry?.id === country.id
                        ? 'border-primary bg-primary/20 shadow-[0_0_15px_rgba(59,130,246,0.3)]'
                        : country.is_active
                          ? 'border-surface-border bg-surface-input opacity-60 hover:border-red-500/50 hover:opacity-100'
                          : 'border-surface-border bg-surface-input hover:border-primary/50 hover:bg-white/5'
                    }`}
                  >
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-black/50 transition-transform group-hover:scale-105 ${
                        selectedCountry?.id === country.id ? 'border-primary' : ''
                      }`}
                    >
                      {getFlagDisplay(country)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-bold text-white">
                        {country.name}
                      </p>
                      <p
                        className={`text-[10px] font-mono uppercase tracking-wider ${
                          country.is_active ? 'text-red-400' : 'text-green-400'
                        }`}
                      >
                        {country.is_active ? 'Ocupado' : 'Disponível'}
                      </p>
                    </div>
                    {selectedCountry?.id === country.id && (
                      <Check size={18} className="shrink-0 text-primary" />
                    )}
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="flex h-full min-h-0 w-full flex-col gap-5 lg:w-[68%] xl:w-[71%]">
            <div className="relative z-0 h-[42vh] min-h-[420px] max-h-[620px] w-full shrink-0 overflow-hidden rounded-2xl border border-surface-border bg-surface-card shadow-2xl">
              <DynamicMap
                countries={mapCountries}
                regions={mapRegions}
                onRegionClick={handleMapClick}
              />
            </div>

            <div className="custom-scrollbar relative flex min-h-[300px] flex-1 flex-col overflow-y-auto rounded-2xl border border-surface-border bg-surface-card p-7 shadow-2xl sm:p-8">
              {selectedCountry ? (
                <div className="flex h-full animate-in flex-col fade-in zoom-in-95 duration-200">
                  <div className="mb-4 flex items-center gap-4 border-b border-surface-border pb-4">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-surface-border bg-black/50 shadow-lg">
                      {getFlagDisplay(selectedCountry)}
                    </div>
                    <div>
                      <h2 className="text-2xl font-black uppercase tracking-wider text-white">
                        {selectedCountry.name}
                      </h2>
                      <p className="mt-1 flex items-center gap-1 text-xs font-bold uppercase tracking-widest text-primary">
                        <Crown size={12} />
                        {selectedCountry.state_structure || 'Desconhecido'}
                      </p>
                    </div>
                  </div>

                  <div className="mb-5">
                    <p className="mb-3 text-[10px] font-black uppercase tracking-[0.2em] text-white/45">
                      Dados principais
                    </p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <StatBox
                        icon={<Users size={14} />}
                        label="Habitantes"
                        value={formatNumber(selectedCountryHabitantes)}
                      />
                      <StatBox
                        icon={<Globe size={14} />}
                        label="Regiões"
                        value={selectedCountryRegions}
                      />
                      <StatBox
                        icon={<Coins size={14} />}
                        label="Tesouro"
                        value={formatNumber(selectedCountry.economy?.money)}
                      />
                      <StatBox
                        icon={<MapPin size={14} />}
                        label="Capital"
                        value={selectedCountry.capital || 'N/A'}
                      />
                      <StatBox
                        icon={<Crown size={14} />}
                        label="Regime"
                        value={selectedCountry.regime || 'N/A'}
                      />
                      <StatBox
                        icon={<Building2 size={14} />}
                        label="Edifícios"
                        value={selectedCountryBuildings}
                      />
                    </div>
                  </div>

                  {selectedCountry.is_active ? (
                    <div className="mt-auto flex items-center justify-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4">
                      <AlertTriangle className="text-red-400" size={24} />
                      <div>
                        <p className="text-sm font-bold uppercase text-red-400">
                          Território Ocupado
                        </p>
                        <p className="text-xs text-white/60">
                          Este país já possui um jogador ativo. Escolha outro.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-auto rounded-xl border border-surface-border bg-black/30 p-5">
                      <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-white/60">
                        Nome do Líder
                      </label>
                      <input
                        type="text"
                        value={leaderName}
                        onChange={(event) => setLeaderName(event.target.value)}
                        placeholder="Ex: Napoleon Bonaparte"
                        className="mb-4 w-full rounded-lg border border-surface-border bg-surface-input px-4 py-3 text-white transition-colors focus:border-primary focus:outline-none"
                      />

                      {error && (
                        <p className="mb-3 rounded-lg bg-red-500/10 p-2 text-center text-sm font-semibold text-red-400">
                          {error}
                        </p>
                      )}

                      <div className="flex gap-3">
                        <button
                          onClick={() => setStep(1)}
                          className="rounded-xl border border-surface-border bg-surface-input px-4 py-3 font-bold text-white transition-colors hover:bg-white/5"
                        >
                          Voltar
                        </button>
                        <button
                          onClick={() => void handleRegister()}
                          disabled={!leaderName.trim() || loading}
                          className="flex-1 rounded-xl bg-green-600 py-3 font-black uppercase tracking-widest text-white shadow-[0_0_20px_rgba(34,197,94,0.3)] transition-all hover:bg-green-500 disabled:opacity-50"
                        >
                          {loading ? (
                            <Loader2 className="mx-auto animate-spin" size={20} />
                          ) : (
                            <span className="flex items-center justify-center gap-2">
                              <Check size={20} /> Confirmar Escolha
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-center opacity-40">
                  <Globe size={64} className="mb-4 text-white/20" />
                  <p className="font-mono text-sm uppercase tracking-widest text-white/60">
                    Selecione um país à esquerda
                  </p>
                  <button
                    onClick={() => setStep(1)}
                    className="mt-6 text-sm text-white/50 underline hover:text-white"
                  >
                    Voltar para a conta
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <p className="mt-4 pb-2 text-center text-sm text-white/80">
        Já tem conta?{' '}
        <Link
          href="/auth/login"
          className="font-bold text-primary-light transition-colors hover:text-white"
        >
          Entrar
        </Link>
      </p>
    </div>
  )
}