'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { ArrowLeft, Filter, ChevronDown, ChevronUp, Check, X, Map } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'

const DynamicMap = dynamic(
  () => import('@/components/DynamicMap'),
  { 
    ssr: false, 
    loading: () => <div className="flex h-full w-full items-center justify-center bg-[#080b12] text-white/50 text-xs font-mono uppercase tracking-widest">Carregando mapa...</div> 
  }
)

interface CountryInfo {
  id: number
  name: string
  slug: string | null
  flag_emoji: string
  capital: string
  terrain: string
  color: string | null
  is_active: boolean
  users?: { flag_url: string | null, last_login?: string } | { flag_url: string | null, last_login?: string }[] | null
}

interface RegionMapInfo {
  id: string
  map_key: string | null
}

interface TerritoryMapInfo {
  map_key: string | null
  owner_country_id: number | null
}

interface DiplomacyInfo {
  relation: 'enemy' | 'neutral' | 'ally' | 'friend' | 'none'
  hasEmbassy: boolean
  sanctions: boolean
  trade: boolean
}

export default function MapaTestPage() {
  const { user, country: myCountry } = useAuthStore() 
  
  const [countries, setCountries] = useState<CountryInfo[]>([])
  const [regionMapInfo, setRegionMapInfo] = useState<RegionMapInfo[]>([])
  const [territoryMapInfo, setTerritoryMapInfo] = useState<TerritoryMapInfo[]>([])
  const [diplomacyMap, setDiplomacyMap] = useState<Record<number, DiplomacyInfo>>({})
  
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<CountryInfo | null>(null)
  
  // Estados para o Card Inferior
  const [selectedRegion, setSelectedRegion] = useState('Selecione uma região')
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null)
  const [selectedRegionImage, setSelectedRegionImage] = useState<string | null>(null)
  
  const [loading, setLoading] = useState(true)
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  const [filterTerrain, setFilterTerrain] = useState<string[]>([])
  const [filterStatus, setFilterStatus] = useState<string[]>([])
  const [filterRelation, setFilterRelation] = useState<string[]>([])
  const [filterIntl, setFilterIntl] = useState<string[]>([])
  const [expandedSection, setExpandedSection] = useState<string | null>('terrain')

  useEffect(() => {
    async function fetchData() {
      if (user?.id) {
        await supabase.from('users').update({ last_login: new Date().toISOString() }).eq('user_id', user.id)
      }

      const { data: cData } = await supabase.from('countries')
        .select('id, name, slug, flag_emoji, color, capital, terrain, is_active, users(flag_url, last_login)')
        .order('name')
      
      setCountries((cData as any) ?? [])

      const { data: rData } = await supabase
        .from('regions')
        .select('id, map_key')
        .not('map_key', 'is', null)
      setRegionMapInfo((rData as RegionMapInfo[]) ?? [])

      const { data: tData } = await supabase
        .from('map_territories')
        .select('map_key, owner_country_id')
        .not('map_key', 'is', null)
      setTerritoryMapInfo((tData as TerritoryMapInfo[]) ?? [])

      if (myCountry?.id) {
        const { data: dData } = await supabase.from('diplomacy')
          .select('country_a_id, country_b_id, relation_score, status, sanctions_active, has_embassy, trade_agreement')
          .or(`country_a_id.eq.${myCountry.id},country_b_id.eq.${myCountry.id}`)

        const dMap: Record<number, DiplomacyInfo> = {}
        
        dData?.forEach((d: any) => {
          const otherId = d.country_a_id === myCountry.id ? d.country_b_id : d.country_a_id
          const score = d.relation_score || 0
          
          let rel: DiplomacyInfo['relation'] = 'neutral'
          if (score >= 80) rel = 'friend'
          else if (score >= 50) rel = 'ally'
          else if (score <= -50) rel = 'enemy'

          dMap[otherId] = {
            relation: rel,
            hasEmbassy: d.has_embassy,
            sanctions: d.sanctions_active,
            trade: d.trade_agreement
          }
        })
        setDiplomacyMap(dMap)
      }
      setLoading(false)
    }
    fetchData()
  }, [myCountry?.id, user?.id])

  const filtered = countries.filter(c => {
    const d = diplomacyMap[c.id]
    
    if (search && !c.name.toLowerCase().includes(search.toLowerCase()) && !c.capital.toLowerCase().includes(search.toLowerCase())) return false
    if (filterTerrain.length > 0 && !filterTerrain.includes(c.terrain)) return false

    if (filterStatus.length > 0) {
      const isPlayer = c.is_active
      const isNPC = !c.is_active
      const userData = Array.isArray(c.users) ? c.users[0] : c.users
      const lastLoginTime = userData?.last_login ? new Date(userData.last_login).getTime() : 0
      const isOnline = isPlayer && (Date.now() - lastLoginTime < 15 * 60 * 1000) 
      
      const matchStatus = 
        (filterStatus.includes('player') && isPlayer) ||
        (filterStatus.includes('npc') && isNPC) ||
        (filterStatus.includes('online') && isOnline) ||
        (filterStatus.includes('offline') && !isOnline)
      
      if (!matchStatus) return false
    }

    if (filterRelation.length > 0) {
      const currentRel = d?.relation || 'neutral'
      if (!filterRelation.includes(currentRel)) return false
    }

    if (filterIntl.length > 0) {
      const hasEmbassy = d?.hasEmbassy
      const hasTrade = d?.trade
      const isSanctioned = d?.sanctions
      const hasNoRelations = !hasEmbassy && !hasTrade && !isSanctioned

      const matchIntl =
        (filterIntl.includes('embassy') && hasEmbassy) ||
        (filterIntl.includes('trade') && hasTrade) ||
        (filterIntl.includes('sanctioned') && isSanctioned) ||
        (filterIntl.includes('none') && hasNoRelations)
      
      if (!matchIntl) return false
    }

    return true
  })

  // ✅ LÓGICA DE CORES PUXANDO DIRETO DO SLUG (Sem ISO3_TO_ISO2)
  const countryVisuals = useMemo(() => {
    return Object.fromEntries(
      countries.flatMap((country) => {
        const iso3 = country.slug?.split('-').pop()?.toUpperCase()
        return iso3 ? [[iso3, { name: country.name, color: country.color }]] : []
      }),
    )
  }, [countries])

  const isMapFilterActive = Boolean(
    search.trim() ||
    filterTerrain.length > 0 ||
    filterStatus.length > 0 ||
    filterRelation.length > 0 ||
    filterIntl.length > 0
  )

  // ✅ LÓGICA DO ESTADO x REGIÃO
  const handleRegionClick = (regionName: string, countryName: string, regionImageUrl?: string | null, regionId?: string | null) => {
    // Encontra o país dono do território (Estado)
    const pais = countries.find(c => c.name === countryName)
    if (pais) setSelected(pais)
    
    // Define a Região física
    setSelectedRegion(regionName)
    setSelectedRegionImage(regionImageUrl || null)
    setSelectedRegionId(regionId || null)
  }

  const handleCloseCard = () => {
    setSelected(null)
    setSelectedRegion('Selecione uma região')
    setSelectedRegionId(null)
    setSelectedRegionImage(null)
  }

  const selectedUser = selected
    ? (Array.isArray(selected.users) ? selected.users[0] : selected.users)
    : null
  const selectedName = selected?.name || 'Nenhum país selecionado'

  const regionIdsByMapKey = useMemo(
    () => Object.fromEntries(
      regionMapInfo
        .filter((region) => region.map_key)
        .map((region) => [region.map_key as string, region.id]),
    ),
    [regionMapInfo],
  )

  const territoryVisualsByMapKey = useMemo(
    () => Object.fromEntries(
      territoryMapInfo
        .filter((territory) => territory.map_key && territory.owner_country_id != null)
        .map((territory) => {
          const country = countries.find((item) => item.id === territory.owner_country_id)
          return country
            ? [territory.map_key as string, { name: country.name, color: country.color }]
            : null
        })
        .filter((entry): entry is [string, { name: string; color: string | null }] => Boolean(entry)),
    ),
    [countries, territoryMapInfo],
  )

  const toggleFilter = (setter: React.Dispatch<React.SetStateAction<string[]>>, value: string) => {
    setter(prev => prev.includes(value) ? prev.filter(i => i !== value) : [...prev, value])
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
                <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${active.includes(opt.value) ? 'bg-primary border-primary' : 'border-white/20 group-hover:border-primary/50'}`}>
                  {active.includes(opt.value) && <Check size={12} className="text-white" />}
                </div>
                <input 
                  type="checkbox" 
                  className="hidden" 
                  checked={active.includes(opt.value)} 
                  onChange={() => toggleFilter(setActive, opt.value)} 
                />
                <span className={`text-[11px] font-mono transition-colors ${active.includes(opt.value) ? 'text-white' : 'text-white/50 group-hover:text-white/80'}`}>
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
      
      {/* OVERLAY ESCURO */}
      {isMenuOpen && (
        <div className="fixed inset-0 z-[2000] bg-black/60 backdrop-blur-sm transition-opacity" onClick={() => setIsMenuOpen(false)} />
      )}

      {/* PAINEL LATERAL */}
      <div className={`fixed inset-y-0 left-0 z-[2100] w-[85%] max-w-[400px] bg-surface-card border-r border-surface-border shadow-2xl transform transition-transform duration-300 ease-in-out ${isMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        
        <button 
          onClick={() => setIsMenuOpen(!isMenuOpen)}
          className={`absolute top-1/2 -translate-y-1/2 right-0 translate-x-full z-[2100] py-4 px-1.5 border border-l-0 rounded-r-lg shadow-[4px_0_15px_rgba(0,0,0,0.3)] flex flex-col items-center gap-2 transition-colors duration-300 ${isMenuOpen ? 'bg-primary border-primary text-white' : 'bg-surface-card border-surface-border text-white hover:bg-surface-input'}`}
        >
          <Filter size={18} />
          <span className="text-[9px] font-bold uppercase tracking-widest [writing-mode:vertical-lr] rotate-180">Filtro</span>
        </button>

        <div className="flex flex-col h-full overflow-y-auto p-4 custom-scrollbar">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-1 h-4 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)]" />
            <p className="text-xs font-bold tracking-widest text-white uppercase font-mono">Mapa Mundial</p>
          </div>

          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="🔍 Buscar país..."
            className="input-field w-full mb-4 bg-surface-input text-sm"
          />

          <div className="flex flex-col gap-2 mb-6">
            <FilterBox title="Terreno" section="terrain" active={filterTerrain} setActive={setFilterTerrain} options={[
              { label: 'Planície', value: 'planicie' },
              { label: 'Orogênico', value: 'orogenico' },
              { label: 'Extremista', value: 'extremista' },
              { label: 'Anfíbio', value: 'anfibio' },
            ]} />
            
            <FilterBox title="Status" section="status" active={filterStatus} setActive={setFilterStatus} options={[
              { label: 'Player (Jogador)', value: 'player' },
              { label: 'NPC (Sem jogador)', value: 'npc' },
              { label: 'Online', value: 'online' },
              { label: 'Offline', value: 'offline' },
            ]} />

            <FilterBox title="Relações" section="relation" active={filterRelation} setActive={setFilterRelation} options={[
              { label: 'Amigo', value: 'friend' },
              { label: 'Aliado', value: 'ally' },
              { label: 'Neutro', value: 'neutral' },
              { label: 'Inimigo', value: 'enemy' },
            ]} />

            <FilterBox title="Internacional" section="intl" active={filterIntl} setActive={setFilterIntl} options={[
              { label: 'Com Embaixada', value: 'embassy' },
              { label: 'Livre Comércio', value: 'trade' },
              { label: 'Sancionado', value: 'sanctioned' },
              { label: 'Sem Relações', value: 'none' },
            ]} />
          </div>

          <p className="text-white/40 text-[10px] font-mono uppercase tracking-widest mb-4 flex justify-between">
            <span>Resultados</span>
            <span className="text-primary font-bold">{filtered.length} países</span>
          </p>

          {loading ? (
            <div className="flex flex-col gap-2">{[1,2,3,4,5].map(i => <div key={i} className="h-16 bg-surface-input border border-surface-border rounded-xl animate-pulse" />)}</div>
          ) : (
            <div className="flex flex-col gap-2 pb-10">
              {filtered.map(c => {
                const userData = Array.isArray(c.users) ? c.users[0] : c.users;
                const flagUrl = userData?.flag_url;
                const lastLoginTime = userData?.last_login ? new Date(userData.last_login).getTime() : 0;
                const isOnline = c.is_active && (Date.now() - lastLoginTime < 15 * 60 * 1000) 
                
                return (
                  <button
                    key={c.id}
                    onClick={() => setSelected(selected?.id === c.id ? null : c)}
                    className={`bg-surface-card border rounded-xl p-3 text-left transition-all ${selected?.id === c.id ? 'border-primary bg-primary/5 shadow-[0_0_15px_rgba(59,130,246,0.15)]' : 'border-surface-border hover:border-primary/40 hover:bg-white/5'}`}
                  >
                    <div className="flex items-center gap-3">
                      {flagUrl ? (
                        <img src={flagUrl} alt={c.name} className="w-8 h-8 rounded-full object-cover border border-white/20 shadow-md shrink-0" />
                      ) : (
                        <span className="text-2xl drop-shadow-md shrink-0">{c.flag_emoji}</span>
                      )}
                      
                      <div className="flex-1 min-w-0">
                        <Link href={`/game/pais/${c.slug}`} className="text-white font-bold text-xs uppercase tracking-wider truncate hover:text-primary transition-colors block mb-0.5" onClick={(e) => e.stopPropagation()}>
                          {c.name}
                        </Link>
                        <p className="text-white/50 text-[10px] font-mono">{c.capital}</p>
                      </div>
                      
                      <div className="flex flex-col items-end gap-1.5">
                        <span className={`text-[9px] font-bold font-mono uppercase tracking-widest px-2 py-0.5 rounded border ${c.is_active ? 'bg-purple-500/20 text-purple-400 border-purple-500/30' : 'bg-gray-500/20 text-gray-400 border-gray-500/30'}`}>
                          {c.is_active ? 'Player' : 'NPC'}
                        </span>
                        <span className={`text-[9px] font-bold font-mono uppercase tracking-widest flex items-center gap-1 ${isOnline ? 'text-green-400' : 'text-red-400'}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} /> 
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
          onRegionClick={handleRegionClick}
          filteredCountryNames={isMapFilterActive ? filtered.map(c => c.name) : []}
          isFilterActive={isMapFilterActive}
          countryVisuals={countryVisuals}
          regionIdsByMapKey={regionIdsByMapKey}
          territoryVisualsByMapKey={territoryVisualsByMapKey}
        />
      </div>

      {/* CARD INFERIOR (Estado + Região) */}
      {(selected || selectedRegion !== 'Selecione uma região') && (
        <div className="fixed bottom-[64px] left-0 right-0 z-[1500] bg-[#111]/95 backdrop-blur-md border-t border-b border-white/10 px-4 py-3 flex items-center justify-between shadow-[0_-10px_30px_rgba(0,0,0,0.5)]">
          
          <div className="flex items-center gap-6 overflow-hidden">
            {/* Esquerda: Estado (Governo) */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full border-2 border-white/20 bg-surface-input flex items-center justify-center overflow-hidden shrink-0">
                {selectedUser?.flag_url ? (
                  <img src={selectedUser.flag_url} alt={selectedName} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-xl">{selected?.flag_emoji || '🏳️'}</span>
                )}
              </div>
              <div className="flex flex-col">
                <span className="text-[9px] font-bold uppercase tracking-widest text-blue-300">Estado</span>
                <span className="text-sm font-bold text-white truncate max-w-[120px]">{selectedName}</span>
              </div>
            </div>

            {/* Direita: Região (Território) */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full border-2 border-primary/50 bg-surface-input flex items-center justify-center overflow-hidden shrink-0">
                {selectedRegionImage ? (
                  <img src={selectedRegionImage} alt={selectedRegion} className="w-full h-full object-cover" />
                ) : (
                  <Map size={18} className="text-primary" />
                )}
              </div>
              <div className="flex flex-col">
                <span className="text-[9px] font-bold uppercase tracking-widest text-blue-300">Região</span>
                <span className="text-sm font-bold text-white truncate max-w-[120px]">{selectedRegion}</span>
              </div>
            </div>
          </div>

          <button 
            onClick={handleCloseCard}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-colors shrink-0"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* BOTÃO VOLTAR (Movido para a esquerda) */}
      <div className="absolute top-4 left-4 z-[2100]">
        <Link href="/game/home" className="flex items-center gap-2 bg-black/60 hover:bg-black/90 text-white px-4 py-2 rounded-lg border border-white/10 transition-colors backdrop-blur-md text-xs font-bold uppercase tracking-widest">
          <ArrowLeft size={16} /> Voltar
        </Link>
      </div>

    </div>
  )
}