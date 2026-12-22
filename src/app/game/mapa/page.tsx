'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import {
  ArrowLeft,
  Filter,
  ChevronDown,
  ChevronUp,
  Check,
  X,
  Map as MapIcon,
  RotateCcw,
  Flag as FlagIcon,
} from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import type { MapSelection } from '@/components/DynamicMap'

const DynamicMap = dynamic(() => import('@/components/DynamicMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#080b12] text-white/50 text-xs font-mono uppercase tracking-widest">
      Carregando mapa...
    </div>
  ),
})

function isValidEmoji(value?: string | null): boolean {
  if (!value) return false
  return /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(value)
}

// ✅ FIX: tipo de relação canônico, alinhado com a página do país
type RelationStatus = 'ally' | 'friend' | 'neutral' | 'enemy'

interface DiplomacyInfo {
  relation: RelationStatus
  hasEmbassy: boolean
  sanctions: boolean
  trade: boolean
}

// ✅ FIX: normaliza a relação usando `status` (fonte de verdade) primeiro,
// com fallback para `relation_score` usando thresholds CORRIGIDOS.
// Antes estava invertido (80+ = friend, 50+ = ally).
function normalizeRelation(status: string | null, score: number): RelationStatus {
  const s = (status ?? '').toLowerCase().trim()

  // 1) status é a fonte de verdade (mesma que a página do país lê)
  if (s === 'ally' || s === 'alliance' || s === 'aliado' || s === 'alianca' || s === 'aliança') {
    return 'ally'
  }
  if (s === 'friend' || s === 'amigo') return 'friend'
  if (s === 'enemy' || s === 'hostile' || s === 'war' || s === 'inimigo' || s === 'guerra') {
    return 'enemy'
  }
  if (s === 'neutral' || s === 'neutro') return 'neutral'

  // 2) fallback: score com thresholds CORRIGIDOS (80+ = ally, 50–79 = friend)
  if (score >= 80) return 'ally'
  if (score >= 50) return 'friend'
  if (score <= -50) return 'enemy'
  return 'neutral'
}

interface CountryInfo {
  id: number
  name: string
  slug: string | null
  flag_emoji: string
  flag_url?: string | null
  capital: string
  color: string | null
  is_active: boolean
  users?:
    | { flag_url: string | null; last_login?: string }
    | { flag_url: string | null; last_login?: string }[]
    | null
}

interface RegionMapInfo {
  id: string
  country_id: number
  iso3: string | null
  name: string | null
  coat_of_arms_source_url: string | null
  biome: string | null
  relief: string | null
  is_coast: boolean | null
}

export default function MapaTestPage() {
  const { user, country: myCountry } = useAuthStore()

  const [countries, setCountries] = useState<CountryInfo[]>([])
  const [regionMapInfo, setRegionMapInfo] = useState<RegionMapInfo[]>([])
  const [diplomacyMap, setDiplomacyMap] = useState<Record<number, DiplomacyInfo>>({})

  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<CountryInfo | null>(null)
  const [selectedRegion, setSelectedRegion] = useState('Selecione uma região')
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null)
  const [selectedRegionImage, setSelectedRegionImage] = useState<string | null>(null)

  const [loading, setLoading] = useState(true)
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  const [filterBiome, setFilterBiome] = useState<string[]>([])
  const [filterRelief, setFilterRelief] = useState<string[]>([])
  const [filterCoast, setFilterCoast] = useState<string[]>([])
  const [filterStatus, setFilterStatus] = useState<string[]>([])
  const [filterRelation, setFilterRelation] = useState<string[]>([])
  const [filterIntl, setFilterIntl] = useState<string[]>([])

  const [expandedSection, setExpandedSection] = useState<string | null>('biome')

  // ─── Carregamento inicial ────────────────────────────────
  useEffect(() => {
    async function fetchData() {
      if (user?.id) {
        await supabase
          .from('users')
          .update({ last_login: new Date().toISOString() })
          .eq('user_id', user.id)
      }

      const { data: cData, error: cError } = await supabase
        .from('countries')
        .select('id, name, slug, flag_emoji, flag_url, color, capital, is_active, users(flag_url, last_login)')
        .order('name')

      if (cError) console.error('Erro países:', cError)
      else setCountries((cData as CountryInfo[]) ?? [])

      const { data: rData, error: rError } = await supabase
        .from('regions')
        .select('id, country_id, iso3, name, coat_of_arms_source_url, biome, relief, is_coast')

      if (rError) console.error('Erro regiões:', rError)
      else setRegionMapInfo((rData as RegionMapInfo[]) ?? [])

      if (myCountry?.id) {
        const { data: dData } = await supabase
          .from('diplomacy')
          .select(
            'country_a_id, country_b_id, relation_score, status, sanctions_active, has_embassy, trade_agreement',
          )
          .or(`country_a_id.eq.${myCountry.id},country_b_id.eq.${myCountry.id}`)

        const dMap: Record<number, DiplomacyInfo> = {}

        dData?.forEach((d: any) => {
          const otherId = d.country_a_id === myCountry.id ? d.country_b_id : d.country_a_id
          const score = Number(d.relation_score ?? 0)

          dMap[otherId] = {
            // ✅ FIX: status é a fonte de verdade; score só como fallback
            relation: normalizeRelation(d.status, score),
            hasEmbassy: Boolean(d.has_embassy),
            // ✅ NOTA: sanctions_active é mútuo por design no schema
            // (um booleano por par — sem direção "quem sancionou quem").
            // Então "eu sancionei" == "fui sancionado" == sanctions_active = true.
            sanctions: Boolean(d.sanctions_active),
            trade: Boolean(d.trade_agreement),
          }
        })
        setDiplomacyMap(dMap)
      }

      setLoading(false)
    }
    fetchData()
  }, [myCountry?.id, user?.id])

  // ─── Atualização de cor em tempo real (sem reload) ───────
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ countryId: number; color: string }>).detail
      if (!detail) return
      setCountries((prev) =>
        prev.map((c) => (c.id === detail.countryId ? { ...c, color: detail.color } : c)),
      )
    }
    window.addEventListener('country-color-changed', handler)
    return () => window.removeEventListener('country-color-changed', handler)
  }, [])

  // ─── Regiões agrupadas por país ──────────────────────────
  const regionsByCountry = useMemo(() => {
    const map: Record<number, RegionMapInfo[]> = {}
    regionMapInfo.forEach((r) => {
      if (!map[r.country_id]) map[r.country_id] = []
      map[r.country_id].push(r)
    })
    return map
  }, [regionMapInfo])

  // ─── Filtro de países ────────────────────────────────────
  const filtered = useMemo(() => {
    return countries.filter((c) => {
      const d = diplomacyMap[c.id]
      const cRegions = regionsByCountry[c.id] || []

      if (
        search &&
        !c.name.toLowerCase().includes(search.toLowerCase()) &&
        !c.capital.toLowerCase().includes(search.toLowerCase())
      )
        return false

      if (filterBiome.length > 0) {
        const hasBiome = cRegions.some(
          (r) => r.biome && filterBiome.includes(r.biome.toLowerCase().trim()),
        )
        if (!hasBiome) return false
      }

      if (filterRelief.length > 0) {
        const hasRelief = cRegions.some(
          (r) => r.relief && filterRelief.includes(r.relief.toLowerCase().trim()),
        )
        if (!hasRelief) return false
      }

      if (filterCoast.length > 0) {
        const isCoast = filterCoast.includes('costeiro') && cRegions.some((r) => r.is_coast === true)
        const isInterior =
          filterCoast.includes('interior') && cRegions.some((r) => r.is_coast === false)
        if (!isCoast && !isInterior) return false
      }

      if (filterStatus.length > 0) {
        const isPlayer = c.is_active
        const isNPC = !c.is_active
        const userData = Array.isArray(c.users) ? c.users[0] : c.users
        const lastLoginTime = userData?.last_login
          ? new Date(userData.last_login).getTime()
          : 0
        const isOnline = isPlayer && Date.now() - lastLoginTime < 15 * 60 * 1000

        const matchStatus =
          (filterStatus.includes('player') && isPlayer) ||
          (filterStatus.includes('npc') && isNPC) ||
          (filterStatus.includes('online') && isOnline) ||
          (filterStatus.includes('offline') && !isOnline)

        if (!matchStatus) return false
      }

      if (filterRelation.length > 0) {
        // ✅ FIX: currentRel agora vem do normalizeRelation (status-first)
        const currentRel = d?.relation || 'neutral'
        if (!filterRelation.includes(currentRel)) return false
      }

      if (filterIntl.length > 0) {
        const hasEmbassy = d?.hasEmbassy || false
        const hasTrade = d?.trade || false
        const isSanctioned = d?.sanctions || false
        const currentRel = d?.relation || 'neutral'

        // ✅ FIX: "Sem Relações" agora exige relation === 'neutral' também
        // (antes contava inimigo sem embaixada/comércio/sanção como "sem relações")
        const hasNoRelations =
          currentRel === 'neutral' && !hasEmbassy && !hasTrade && !isSanctioned

        const matchIntl =
          (filterIntl.includes('embassy') && hasEmbassy) ||
          (filterIntl.includes('trade') && hasTrade) ||
          (filterIntl.includes('sanctioned') && isSanctioned) ||
          (filterIntl.includes('none') && hasNoRelations)

        if (!matchIntl) return false
      }

      return true
    })
  }, [
    countries,
    search,
    filterBiome,
    filterRelief,
    filterCoast,
    filterStatus,
    filterRelation,
    filterIntl,
    diplomacyMap,
    regionsByCountry,
  ])

  const isMapFilterActive = Boolean(
    search.trim() ||
      filterBiome.length > 0 ||
      filterRelief.length > 0 ||
      filterCoast.length > 0 ||
      filterStatus.length > 0 ||
      filterRelation.length > 0 ||
      filterIntl.length > 0,
  )

  // ─── Clique no mapa ──────────────────────────────────────
  const handleRegionClick = (
    regionName: string,
    countryName: string,
    regionImageUrl?: string | null,
    regionId?: string | null,
    selection?: MapSelection,
  ) => {
    let pais: CountryInfo | undefined

    if (selection?.countryId != null) {
      pais = countries.find((c) => c.id === selection.countryId)
    }
    if (!pais && selection?.countrySlug) {
      pais = countries.find((c) => c.slug === selection.countrySlug)
    }
    if (!pais && regionId) {
      const reg = regionMapInfo.find((r) => r.id === regionId)
      if (reg) pais = countries.find((c) => c.id === reg.country_id)
    }
    if (!pais && countryName) {
      pais = countries.find((c) => c.name === countryName)
    }

    if (pais) setSelected(pais)

    if (regionId) {
      setSelectedRegion(regionName || 'Região sem nome')
      setSelectedRegionId(regionId)
      setSelectedRegionImage(regionImageUrl ?? null)
    } else {
      setSelectedRegion('Sem região cadastrada')
      setSelectedRegionId(null)
      setSelectedRegionImage(null)
    }
  }

  const handleCloseCard = () => {
    setSelected(null)
    setSelectedRegion('Selecione uma região')
    setSelectedRegionId(null)
    setSelectedRegionImage(null)
  }

  const selectedUser = selected
    ? Array.isArray(selected.users)
      ? selected.users[0]
      : selected.users
    : null
  const selectedName = selected?.name || 'Nenhum país selecionado'
  const selectedFlagUrl = selectedUser?.flag_url || selected?.flag_url || null

  const toggleFilter = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string,
  ) => {
    setter((prev) =>
      prev.includes(value) ? prev.filter((i) => i !== value) : [...prev, value],
    )
  }

  const clearFilters = () => {
    setFilterBiome([])
    setFilterRelief([])
    setFilterCoast([])
    setFilterStatus([])
    setFilterRelation([])
    setFilterIntl([])
    setSearch('')
  }

  const FilterBox = ({ title, section, options, active, setActive }: any) => {
    const isExpanded = expandedSection === section
    return (
      <div className="border border-surface-border rounded-lg overflow-hidden bg-surface-input">
        <button
          onClick={() => setExpandedSection(isExpanded ? null : section)}
          className="w-full flex items-center justify-between p-3 text-[11px] font-bold text-white/80 uppercase tracking-widest hover:bg-white/5 transition-colors"
        >
          {title}
          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
        {isExpanded && (
          <div className="p-3 pt-1 flex flex-col gap-2 border-t border-surface-border/50">
            {options.map((opt: any) => (
              <label key={opt.value} className="flex items-center gap-2 cursor-pointer group">
                <div
                  className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                    active.includes(opt.value)
                      ? 'bg-primary border-primary'
                      : 'border-white/20 group-hover:border-primary/50'
                  }`}
                >
                  {active.includes(opt.value) && <Check size={12} className="text-white" />}
                </div>
                <input
                  type="checkbox"
                  className="hidden"
                  checked={active.includes(opt.value)}
                  onChange={() => toggleFilter(setActive, opt.value)}
                />
                <span
                  className={`text-[11px] font-mono transition-colors ${
                    active.includes(opt.value)
                      ? 'text-white'
                      : 'text-white/50 group-hover:text-white/80'
                  }`}
                >
                  {opt.label}
                </span>
              </label>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="relative flex h-[100dvh] w-screen overflow-hidden bg-[#0b4f71]">
      {isMenuOpen && (
        <div
          className="fixed inset-0 z-[2000] bg-black/60 backdrop-blur-sm transition-opacity"
          onClick={() => setIsMenuOpen(false)}
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 z-[2100] w-[85%] max-w-[400px] bg-surface-card border-r border-surface-border shadow-2xl transform transition-transform duration-300 ease-in-out ${
          isMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <button
          onClick={() => setIsMenuOpen(!isMenuOpen)}
          className={`absolute top-1/2 -translate-y-1/2 right-0 translate-x-full z-[2100] py-4 px-1.5 border border-l-0 rounded-r-lg shadow-[4px_0_15px_rgba(0,0,0,0.3)] flex flex-col items-center gap-2 transition-colors duration-300 ${
            isMenuOpen
              ? 'bg-primary border-primary text-white'
              : 'bg-surface-card border-surface-border text-white hover:bg-surface-input'
          }`}
        >
          <Filter size={18} />
          <span className="text-[9px] font-bold uppercase tracking-widest [writing-mode:vertical-lr] rotate-180">
            Filtro
          </span>
        </button>

        <div className="flex flex-col h-full overflow-y-auto p-4 custom-scrollbar">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-1 h-4 bg-primary rounded-full shadow-[0_0_8px_rgba(56,189,248,0.6)]" />
              <p className="text-xs font-bold tracking-widest text-white uppercase font-mono">
                Filtros
              </p>
            </div>
            {isMapFilterActive && (
              <button
                onClick={clearFilters}
                className="text-[10px] font-bold text-red-400 hover:text-red-300 flex items-center gap-1 transition-colors bg-red-500/10 px-2 py-1 rounded"
              >
                <RotateCcw size={12} /> Limpar
              </button>
            )}
          </div>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="🔍 Buscar país..."
            className="input-field w-full mb-4 bg-surface-input text-sm"
          />

          <div className="flex flex-col gap-2 mb-6">
            <FilterBox
              title="Bioma"
              section="biome"
              active={filterBiome}
              setActive={setFilterBiome}
              options={[
                { label: 'Deserto', value: 'deserto' },
                { label: 'Taiga', value: 'taiga' },
                { label: 'Pradarias', value: 'pradarias' },
                { label: 'Floresta', value: 'floresta' },
              ]}
            />
            <FilterBox
              title="Relevo"
              section="relief"
              active={filterRelief}
              setActive={setFilterRelief}
              options={[
                { label: 'Planícies', value: 'planícies' },
                { label: 'Planaltos', value: 'planaltos' },
                { label: 'Montanhas', value: 'montanhas' },
                { label: 'Colinas', value: 'colinas' },
              ]}
            />
            <FilterBox
              title="Costa"
              section="coast"
              active={filterCoast}
              setActive={setFilterCoast}
              options={[
                { label: 'Costeiro (Anfíbio)', value: 'costeiro' },
                { label: 'Interior (Sem costa)', value: 'interior' },
              ]}
            />
            <FilterBox
              title="Status"
              section="status"
              active={filterStatus}
              setActive={setFilterStatus}
              options={[
                { label: 'Player (Jogador)', value: 'player' },
                { label: 'NPC (Sem jogador)', value: 'npc' },
                { label: 'Online', value: 'online' },
                { label: 'Offline', value: 'offline' },
              ]}
            />
            <FilterBox
              title="Relações"
              section="relation"
              active={filterRelation}
              setActive={setFilterRelation}
              options={[
                { label: 'Aliado', value: 'ally' },
                { label: 'Amigo', value: 'friend' },
                { label: 'Neutro', value: 'neutral' },
                { label: 'Inimigo', value: 'enemy' },
              ]}
            />
            <FilterBox
              title="Internacional"
              section="intl"
              active={filterIntl}
              setActive={setFilterIntl}
              options={[
                { label: 'Com Embaixada', value: 'embassy' },
                { label: 'Livre Comércio', value: 'trade' },
                { label: 'Sancionado', value: 'sanctioned' },
                { label: 'Sem Relações', value: 'none' },
              ]}
            />
          </div>

          <p className="text-white/40 text-[10px] font-mono uppercase tracking-widest mb-4 flex justify-between">
            <span>Resultados</span>
            <span className="text-primary font-bold">{filtered.length} países</span>
          </p>

          {loading ? (
            <div className="flex flex-col gap-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-16 bg-surface-input border border-surface-border rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-2 pb-10">
              {filtered.map((c) => {
                const userData = Array.isArray(c.users) ? c.users[0] : c.users
                const flagUrl = userData?.flag_url || c.flag_url
                const lastLoginTime = userData?.last_login
                  ? new Date(userData.last_login).getTime()
                  : 0
                const isOnline = c.is_active && Date.now() - lastLoginTime < 15 * 60 * 1000

                return (
                  <button
                    key={c.id}
                    onClick={() => setSelected(selected?.id === c.id ? null : c)}
                    className={`bg-surface-card border rounded-xl p-3 text-left transition-all ${
                      selected?.id === c.id
                        ? 'border-primary bg-primary/5 shadow-[0_0_15px_rgba(56,189,248,0.15)]'
                        : 'border-surface-border hover:border-primary/40 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {flagUrl ? (
                        <img
                          src={flagUrl}
                          alt={c.name}
                          className="w-8 h-8 rounded-full object-cover border border-white/20 shadow-md shrink-0"
                        />
                      ) : isValidEmoji(c.flag_emoji) ? (
                        <span className="text-2xl drop-shadow-md shrink-0">{c.flag_emoji}</span>
                      ) : (
                        <div className="w-8 h-8 rounded-full border border-white/20 bg-black/30 flex items-center justify-center shrink-0">
                          <FlagIcon size={14} className="text-white/40" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <Link
                          href={`/game/pais/${c.slug || c.id}`}
                          className="text-white font-bold text-xs uppercase tracking-wider truncate hover:text-primary transition-colors block mb-0.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {c.name}
                        </Link>
                        <p className="text-white/50 text-[10px] font-mono">{c.capital}</p>
                      </div>

                      <div className="flex flex-col items-end gap-1.5">
                        <span
                          className={`text-[9px] font-bold font-mono uppercase tracking-widest px-2 py-0.5 rounded border ${
                            c.is_active
                              ? 'bg-purple-500/20 text-purple-400 border-purple-500/30'
                              : 'bg-gray-500/20 text-gray-400 border-gray-500/30'
                          }`}
                        >
                          {c.is_active ? 'Player' : 'NPC'}
                        </span>
                        <span
                          className={`text-[9px] font-bold font-mono uppercase tracking-widest flex items-center gap-1 ${
                            isOnline ? 'text-green-400' : 'text-red-400'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isOnline ? 'bg-green-500 animate-pulse' : 'bg-red-500'
                            }`}
                          />
                          {isOnline ? 'Online' : 'Offline'}
                        </span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* MAPA */}
      <div className="absolute inset-0 z-0">
        <DynamicMap
          countries={countries}
          regions={regionMapInfo}
          onRegionClick={handleRegionClick}
          filteredCountryNames={isMapFilterActive ? filtered.map((c) => c.name) : []}
          isFilterActive={isMapFilterActive}
        />
      </div>

      {/* CARD INFERIOR */}
      {(selected || selectedRegion !== 'Selecione uma região') && (
        <div className="fixed bottom-0 left-0 right-0 z-[1500] bg-[#111]/95 backdrop-blur-md border-t border-white/10 px-4 py-2 flex items-center justify-between shadow-[0_-10px_30px_rgba(0,0,0,0.5)]">
          <div className="flex items-center gap-4 overflow-hidden w-full">
            <Link
              href={`/game/pais/${selected?.slug || selected?.id}`}
              className="flex items-center gap-3 hover:opacity-80 transition-opacity min-w-0 flex-1"
            >
              <div className="w-10 h-10 rounded-full border-2 border-white/20 bg-surface-input flex items-center justify-center overflow-hidden shrink-0">
                {selectedFlagUrl ? (
                  <img
                    src={selectedFlagUrl}
                    alt={selectedName}
                    className="w-full h-full object-cover"
                  />
                ) : isValidEmoji(selected?.flag_emoji) ? (
                  <span className="text-xl">{selected!.flag_emoji}</span>
                ) : (
                  <FlagIcon size={18} className="text-white/40" />
                )}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[9px] font-bold uppercase tracking-widest text-blue-300">
                  Estado
                </span>
                <span className="text-sm font-bold text-white truncate hover:text-primary transition-colors">
                  {selectedName}
                </span>
              </div>
            </Link>

            <div className="w-px h-8 bg-white/10 shrink-0" />

            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-full border-2 border-primary/50 bg-surface-input flex items-center justify-center overflow-hidden shrink-0">
                {selectedRegionImage ? (
                  <img
                    src={selectedRegionImage}
                    alt={selectedRegion}
                    className="w-full h-full object-contain p-0.5"
                  />
                ) : (
                  <MapIcon size={18} className="text-primary" />
                )}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[9px] font-bold uppercase tracking-widest text-blue-300">
                  Região
                </span>
                {selectedRegionId ? (
                  <Link
                    href={`/game/regiao/${selectedRegionId}`}
                    className="text-sm font-bold text-white truncate hover:text-primary transition-colors block"
                  >
                    {selectedRegion}
                  </Link>
                ) : (
                  <span className="text-sm font-bold text-white truncate">{selectedRegion}</span>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={handleCloseCard}
            className="ml-2 w-8 h-8 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-colors shrink-0"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* BOTÃO VOLTAR */}
      <div className="absolute top-4 left-4 z-[2100]">
        <Link
          href="/game/home"
          className="flex items-center gap-2 bg-black/60 hover:bg-black/90 text-white px-4 py-2 rounded-lg border border-white/10 transition-colors backdrop-blur-md text-xs font-bold uppercase tracking-widest"
        >
          <ArrowLeft size={16} /> Voltar
        </Link>
      </div>
    </div>
  )
}