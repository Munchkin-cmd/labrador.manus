'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import { Database } from '@/lib/database'
import {
  ArrowLeft, Shield, Landmark, Flag, Crown, X,
  Package, Swords, Ban, FileText,
  Mail, ArrowRightLeft, Activity, Coins, ThumbsUp, Image as ImageIcon,
  ChevronDown, ChevronUp, Music,
  Handshake, // ✅ FIX: novo ícone para o bloco de aliados
} from 'lucide-react'
import { formatMoney, formatNumber } from '@/utils/format'

type CountryRow = Database['public']['Tables']['countries']['Row']
type DiplomacyRow = Database['public']['Tables']['diplomacy']['Row']
type UserRow = Database['public']['Tables']['users']['Row']
type EconomyRow = Database['public']['Tables']['economy']['Row']

type CountryInfo = {
  id: number
  name: string
  flag_emoji: string
  slug: string | null
}

// ✅ FIX: normalização de relação — status é fonte de verdade,
// score só como fallback (thresholds corrigidos: 80+ = ally).
// Idêntico ao State e ao filtro do mapa.
type RelationStatus = 'ally' | 'friend' | 'neutral' | 'enemy'

function normalizeRelation(status: string | null, score: number): RelationStatus {
  const s = (status ?? '').toLowerCase().trim()
  if (s === 'ally' || s === 'alliance' || s === 'aliado' || s === 'alianca' || s === 'aliança') return 'ally'
  if (s === 'friend' || s === 'amigo') return 'friend'
  if (s === 'enemy' || s === 'hostile' || s === 'war' || s === 'inimigo' || s === 'guerra') return 'enemy'
  if (s === 'neutral' || s === 'neutro') return 'neutral'
  if (score >= 80) return 'ally'
  if (score >= 50) return 'friend'
  if (score <= -50) return 'enemy'
  return 'neutral'
}

const DIPLOMATIC_MESSAGES = [
  { id: 'formal_positive', title: 'Mensagem de Amizade', content: 'O governo do seu país envia suas mais sinceras saudações e deseja estabelecer laços de cooperação e prosperidade mútua.', effect_relation: 15, effect_approval: 5, effect_trust: 5 },
  { id: 'formal_negative', title: 'Nota de Repúdio', content: 'O governo do seu país expressa sua profunda preocupação com as recentes ações do seu governo, que consideramos uma ameaça à estabilidade regional.', effect_relation: -20, effect_approval: -5, effect_trust: -10 },
  { id: 'insult', title: 'Insulto Grave', content: 'Vocês são um bando de incompetentes e a sua liderança é um lixo! Não passam de um país de terceira categoria!', effect_relation: -50, effect_approval: -20, effect_trust: -30 },
  { id: 'threat', title: 'Ameaça de Guerra', content: 'Seu país está brincando com fogo. Se continuar com essa atitude, não hesitaremos em usar todos os meios necessários para proteger nossos interesses.', effect_relation: -40, effect_approval: -15, effect_trust: -20 },
]

export default function PaisPage() {
  const params = useParams()
  const router = useRouter()
  const { user, country: myCountry } = useAuthStore()
  const slug = params.slug as string

  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [country, setCountry] = useState<any>(null)
  const [userProfile, setUserProfile] = useState<UserRow | null>(null)
  const [economy, setEconomy] = useState<EconomyRow | null>(null)
  const [relation, setRelation] = useState<DiplomacyRow | null>(null)
  const [regions, setRegions] = useState<any[]>([])
  const [buildingsCount, setBuildingsCount] = useState<Record<string, number>>({})

  const [totalPop, setTotalPop] = useState(0)

  const [allies, setAllies] = useState<CountryInfo[]>([])
  const [enemies, setEnemies] = useState<CountryInfo[]>([])
  const [sanctioned, setSanctioned] = useState<CountryInfo[]>([])
  const [warStats, setWarStats] = useState({ wins: 0, losses: 0 })

  const [expandedRegions, setExpandedRegions] = useState(false)
  const [hasRecommended, setHasRecommended] = useState(false)

  const [isFightingAlongside, setIsFightingAlongside] = useState(false)
  const [isFightingAgainst, setIsFightingAgainst] = useState(false)

  const [bannerIndex, setBannerIndex] = useState(0)
  const bannerImages: string[] = country?.banner_urls || []
  const hasBanner = bannerImages.length > 0
  const intervalRef = useRef<NodeJS.Timeout | null>(null)

  const audioRef = useRef<HTMLAudioElement | null>(null)

  const startTimer = () => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    if (hasBanner && bannerImages.length > 1) {
      intervalRef.current = setInterval(() => {
        setBannerIndex((prev) => (prev + 1) % bannerImages.length)
      }, 5000)
    }
  }

  useEffect(() => {
    startTimer()
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [bannerImages.length])

  const [showMessageModal, setShowMessageModal] = useState(false)
  const [showGalleryModal, setShowGalleryModal] = useState(false)
  const [selectedMessage, setSelectedMessage] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [sending, setSending] = useState(false)

  const isMyCountry = myCountry?.id === country?.id

  useEffect(() => {
    async function fetchCountry() {
      setLoading(true)
      setNotFound(false)

      if (user?.id && myCountry?.id) {
        await supabase.from('users').update({ last_login: new Date().toISOString() }).eq('user_id', user.id)
      }

      let query = supabase.from('countries').select('*')
      if (!isNaN(Number(slug))) {
        query = query.eq('id', Number(slug))
      } else {
        query = query.eq('slug', slug)
      }

      const { data: countryData, error: countryError } = await query.maybeSingle()

      if (countryError || !countryData) {
        setNotFound(true)
        setLoading(false)
        return
      }
      setCountry(countryData)

      const { data: userData } = await supabase.from('users').select('*').eq('country_id', countryData.id).maybeSingle<UserRow>()
      if (userData) setUserProfile(userData)

      const { data: econData } = await supabase.from('economy').select('*').eq('country_id', countryData.id).maybeSingle<EconomyRow>()
      if (econData) setEconomy(econData)

      const { data: regionsData } = await supabase.from('regions').select('*').eq('country_id', countryData.id)
      if (regionsData && regionsData.length > 0) {
        setRegions(regionsData)

        const popSum = regionsData.reduce((acc: number, r: any) => acc + (r.population || 0), 0)
        setTotalPop(popSum)

        const regionIds = regionsData.map((r: any) => r.id)
        if (regionIds.length > 0) {
          // ✅ FIX: seleciona is_built e filtra prédios prontos
          // (antes contava em obra também e inflava o total de prédios)
          const { data: buildingsData } = await supabase
            .from('buildings')
            .select('region_id, quantity, is_built')
            .in('region_id', regionIds)
          if (buildingsData) {
            const count: Record<string, number> = {}
            buildingsData.forEach((b: any) => {
              if (b.is_built !== true) return
              count[b.region_id] = (count[b.region_id] || 0) + (b.quantity || 1)
            })
            setBuildingsCount(count)
          }
        }
      }

      const { data: warsData } = await supabase
        .from('wars').select('*').or(`attacker_id.eq.${countryData.id},defender_id.eq.${countryData.id}`).eq('status', 'active')

      if (myCountry?.id) {
        let fightingAgainst = false
        let fightingAlongside = false
        for (const w of warsData || []) {
          if ((w.attacker_id === myCountry.id && w.defender_id === countryData.id) || (w.defender_id === myCountry.id && w.attacker_id === countryData.id)) fightingAgainst = true
          else if (w.attacker_id === countryData.id || w.defender_id === countryData.id) {
            const { data: myPart } = await supabase.from('war_participants').select('side').eq('war_id', w.id).eq('country_id', myCountry.id).maybeSingle()
            if (myPart) fightingAlongside = true
          }
        }
        setIsFightingAgainst(fightingAgainst)
        setIsFightingAlongside(fightingAlongside)
      }

      if (user && myCountry?.id && countryData.id !== myCountry.id) {
        const { data: relData } = await supabase
          .from('diplomacy').select('*').or(`country_a_id.eq.${myCountry.id},country_b_id.eq.${myCountry.id}`).or(`country_a_id.eq.${countryData.id},country_b_id.eq.${countryData.id}`).maybeSingle<DiplomacyRow>()

        if (relData) setRelation(relData)
        else {
          const { data: newRel } = await supabase.from('diplomacy').insert({
            country_a_id: Math.min(myCountry.id, countryData.id),
            country_b_id: Math.max(myCountry.id, countryData.id),
            status: 'neutral', relation_score: 50, has_embassy: false, sanctions_active: false,
          }).select().single<DiplomacyRow>()
          if (newRel) setRelation(newRel)
        }
      }

      const { data: allWars } = await supabase.from('wars').select('winner_id').or(`attacker_id.eq.${countryData.id},defender_id.eq.${countryData.id}`).in('status', ['ended', 'peace'])
      let wins = 0, losses = 0
      allWars?.forEach(w => {
        if (w.winner_id === countryData.id) wins++
        else if (w.winner_id !== null) losses++
      })
      setWarStats({ wins, losses })

      const { data: relsData } = await supabase
        .from('diplomacy')
        .select(`
          country_a_id, country_b_id, status, sanctions_active, relation_score,
          country_a:countries!diplomacy_country_a_id_fkey(id, name, flag_emoji, slug),
          country_b:countries!diplomacy_country_b_id_fkey(id, name, flag_emoji, slug)
        `)
        .or(`country_a_id.eq.${countryData.id},country_b_id.eq.${countryData.id}`)

      const alliesList: CountryInfo[] = []
      const sanctionedList: CountryInfo[] = []

      if (relsData) {
        relsData.forEach((r: any) => {
          const isA = r.country_a_id === countryData.id
          const other = isA ? r.country_b : r.country_a
          // ✅ FIX: normalizeRelation (status-first, thresholds corretos)
          // Antes usava `status === 'ally' || relation_score >= 76` — o 76 divergia
          // do State (80) e do mapa, causando "abri a página e virou aliado".
          if (normalizeRelation(r.status, Number(r.relation_score ?? 0)) === 'ally') {
            alliesList.push(other)
          }
          if (r.sanctions_active) sanctionedList.push(other)
        })
      }
      setAllies(alliesList)
      setSanctioned(sanctionedList)

      if (warsData && warsData.length > 0) {
        const enemyIds = warsData.map(w => w.attacker_id === countryData.id ? w.defender_id : w.attacker_id)
        const { data: enemyData } = await supabase.from('countries').select('id, name, flag_emoji, slug').in('id', enemyIds)
        setEnemies(enemyData || [])
      } else setEnemies([])

      setLoading(false)
    }

    if (slug) fetchCountry()
  }, [slug, user, myCountry])

  async function handleSendMessage() {
    if (!selectedMessage || !user || !myCountry || !country || isMyCountry) return
    setError(''); setSuccess(''); setSending(true)

    const msg = DIPLOMATIC_MESSAGES.find(m => m.id === selectedMessage)
    if (!msg) { setError('Mensagem não encontrada'); setSending(false); return }

    try {
      await supabase.from('country_messages').insert({ from_country: myCountry.id, to_country: country.id, content: msg.content, is_read: false })

      const currentScore = relation?.relation_score ?? 50
      const newScore = Math.max(0, Math.min(100, currentScore + msg.effect_relation))
      await supabase.from('diplomacy').upsert({
        country_a_id: Math.min(myCountry.id, country.id),
        country_b_id: Math.max(myCountry.id, country.id),
        relation_score: newScore, updated_at: new Date().toISOString(),
      }, { onConflict: 'country_a_id,country_b_id' })

      const { data: fromCountry } = await supabase.from('countries').select('governability').eq('id', myCountry.id).single()
      if (fromCountry) {
        const typedFromCountry = fromCountry as unknown as { governability: number | null }
        const currentGov = typedFromCountry.governability ?? 50
        const newGov = Math.max(0, Math.min(100, currentGov + msg.effect_trust))
        await supabase.from('countries').update({ governability: newGov }).eq('id', myCountry.id)
      }

      await supabase.rpc('notify_country', { p_country_id: country.id, p_message: msg.content, p_title: `${msg.title} de ${myCountry.name}`, p_type: 'message' })

      setSuccess(`${msg.title} enviada com sucesso!`)
      setShowMessageModal(false)
      setSelectedMessage('')
      setRelation(prev => prev ? { ...prev, relation_score: newScore } : null)
    } catch (err: any) {
      setError(err.message || 'Erro ao enviar mensagem')
    } finally {
      setSending(false)
      setTimeout(() => setSuccess(''), 4000)
    }
  }

  async function handleEmbassy(e?: React.MouseEvent) {
    if (e) e.preventDefault()
    if (!user || !myCountry || !country || isMyCountry) return

    setError('')
    setSuccess('')

    const hasEmbassy = relation?.has_embassy === true

    const { data, error: rpcError } = hasEmbassy
      ? await supabase.rpc('destroy_embassy', { p_from_country: myCountry.id, p_to_country: country.id })
      : await supabase.rpc('build_embassy', { p_from_country: myCountry.id, p_to_country: country.id })

    if (rpcError) {
      setError(rpcError.message)
      setTimeout(() => setError(''), 4000)
      return
    }

    const res = data as { success?: boolean; message?: string; error?: string } | null
    if (!res?.success) {
      setError(res?.error || 'Erro desconhecido')
      setTimeout(() => setError(''), 4000)
      return
    }

    const newHasEmbassy = !hasEmbassy
    const newScore = Math.max(0, Math.min(100, (relation?.relation_score ?? 50) + (newHasEmbassy ? 10 : -20)))
    setRelation(prev => prev ? { ...prev, has_embassy: newHasEmbassy, relation_score: newScore } : null)

    setSuccess(res.message || (newHasEmbassy ? 'Embaixada construída.' : 'Embaixada destruída.'))
    setTimeout(() => setSuccess(''), 4000)
  }

  async function handleRecommend() {
    if (isMyCountry || !country) return
    const action = hasRecommended ? 'remove' : 'add'

    setHasRecommended(!hasRecommended)
    setCountry((prev: any) => prev ? {
      ...prev,
      recommendations_count: Math.max(0, (prev.recommendations_count ?? 0) + (action === 'add' ? 1 : -1))
    } : null)

    await supabase.rpc('toggle_country_recommendation', {
      p_country_id: country.id,
      p_action: action
    })
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }
  if (notFound || !country) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <h1 className="text-4xl font-bold text-white">404</h1>
        <Link href="/game/home" className="btn-primary max-w-xs">Voltar</Link>
      </div>
    )
  }

  const relationScore = relation?.relation_score ?? 50
  let relColor = 'text-white/70', relBg = 'bg-white/10', relBorder = 'border-white/20', relLabel = 'Neutro', progressColor = 'bg-white/50'
  if (relationScore >= 76) { relLabel = 'Aliado'; relColor = 'text-blue-400'; relBg = 'bg-blue-500/20'; relBorder = 'border-blue-500/30'; progressColor = 'bg-blue-500'; }
  else if (relationScore >= 56) { relLabel = 'Amigo'; relColor = 'text-green-400'; relBg = 'bg-green-500/20'; relBorder = 'border-green-500/30'; progressColor = 'bg-green-500'; }
  else if (relationScore >= 46) { relLabel = 'Neutro'; relColor = 'text-white/70'; relBg = 'bg-white/10'; relBorder = 'border-white/20'; progressColor = 'bg-white/50'; }
  else if (relationScore >= 26) { relLabel = 'Tensão'; relColor = 'text-yellow-400'; relBg = 'bg-yellow-500/20'; relBorder = 'border-yellow-500/30'; progressColor = 'bg-yellow-500'; }
  else { relLabel = 'Inimigo'; relColor = 'text-red-400'; relBg = 'bg-red-500/20'; relBorder = 'border-red-500/30'; progressColor = 'bg-red-500'; }

  const hasEmbassy = relation?.has_embassy === true
  const countryGov = country.governability ?? 0
  const totalBuildings = Object.values(buildingsCount).reduce((a, b) => a + b, 0)

  const lastLogin = userProfile?.last_login ? new Date(userProfile.last_login).getTime() : 0
  const isOnline = Date.now() - lastLogin < 5 * 60 * 1000
  const roleLabel = country.is_active ? 'Jogador' : 'NPC'

  // ✅ FIX: habitantes = só população das regiões (não soma prédios)
  // Antes: totalHabitantes = totalPop + totalBuildings → 3.000 + 37 = 3.037.
  const totalHabitantes = totalPop

  const displayedRegions = expandedRegions ? regions : regions.slice(0, 1)

  return (
    <div className="flex flex-col w-full pb-12 pt-68">

      {/* BANNER FULL WIDTH */}
      <div className="relative w-full h-[280px] md:h-[380px] overflow-hidden shadow-lg bg-black">
        {hasBanner ? (
          <img
            src={bannerImages[bannerIndex]}
            alt={country.name}
            className="w-full h-full object-cover object-center transition-transform duration-700"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-white/5">
            <Flag size={96} />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/40 to-transparent" />

        <div className="absolute top-3 left-3 z-20">
          <button
            onClick={() => router.back()}
            className="bg-black/60 hover:bg-black/90 text-white p-2 rounded-sm backdrop-blur-md border border-[#1B2A44] transition-all"
          >
            <ArrowLeft size={16} />
          </button>
        </div>

        <div className="absolute inset-x-0 bottom-0 z-10">
          <div className="w-full max-w-[960px] mx-auto px-2 md:px-3 pb-6 flex items-end gap-3 md:gap-5">
            <div className="w-16 h-11 md:w-24 md:h-16 rounded-sm border border-[#1B2A44] overflow-hidden shadow-lg bg-black/50 shrink-0 flex items-center justify-center">
              {country.flag_url ? (
                <img src={country.flag_url} alt="Flag" className="w-full h-full object-cover" />
              ) : (
                <Flag size={24} className="text-white/30" />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl md:text-3xl font-black text-white uppercase tracking-wider leading-none drop-shadow-xl truncate">
                {country.name}
              </h1>
              <p className="text-primary text-[11px] md:text-xs font-mono font-bold uppercase tracking-widest mt-1.5">
                CAPITAL: {country.capital}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* CONTENT */}
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3 mt-2">

        {/* RELAÇÃO */}
        {relation && (
          <Section title={
            <div className="flex items-center justify-between w-full">
              <span className="flex items-center gap-1.5">
                <Shield size={13} className="text-primary" /> RELAÇÃO DIPLOMÁTICA
              </span>
              <span className={`text-[11px] font-bold normal-case tracking-normal ${relColor}`}>
                {relationScore}% {relLabel}
              </span>
            </div>
          }>
            <div className="w-full h-1.5 bg-black/50 rounded-sm overflow-hidden flex relative mb-2">
              <div
                className={`h-full ${progressColor} transition-all duration-500`}
                style={{ width: `${Math.max(0, Math.min(100, relationScore))}%` }}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className={`inline-flex items-center px-1.5 py-0.5 rounded-sm text-[10px] font-bold border ${relBg} ${relColor} ${relBorder}`}>
                {relLabel}
              </span>
              {hasEmbassy && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[10px] font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">
                  <Landmark size={10} /> Embaixada
                </span>
              )}
              {relation.sanctions_active && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[10px] font-bold bg-orange-500/15 text-orange-400 border border-orange-500/30">
                  <Ban size={10} /> Sancionado
                </span>
              )}
              {isFightingAgainst && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[10px] font-bold bg-red-500/15 text-red-400 border border-red-500/30">
                  <Swords size={10} /> Em Guerra
                </span>
              )}
            </div>
          </Section>
        )}

        {/* AÇÕES */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5">
          <ActionButton icon={<Mail size={14} />} label="Mensagem" onClick={() => setShowMessageModal(true)} disabled={isMyCountry} />
          <ActionButton icon={<Landmark size={14} />} label={hasEmbassy ? 'Destruir Embaixada' : 'Construir Embaixada'} onClick={handleEmbassy} disabled={isMyCountry} />

          {isMyCountry ? (
            <ActionButton icon={<FileText size={14} />} label="Políticas" disabled />
          ) : (
            <Link href={`/game/politicas/${country.id}`} className="contents">
              <ActionButton icon={<FileText size={14} />} label="Políticas" />
            </Link>
          )}

          {isMyCountry ? (
            <ActionButton icon={<ArrowRightLeft size={14} />} label="Oferta Comercial" disabled />
          ) : (
            <Link href="/game/mercado" className="contents">
              <ActionButton icon={<ArrowRightLeft size={14} />} label="Oferta Comercial" />
            </Link>
          )}

          {isMyCountry ? (
            <ActionButton icon={<Swords size={14} />} label="Declarar Guerra" disabled />
          ) : (
            <Link href="/game/parlamento" className="contents">
              <ActionButton icon={<Swords size={14} />} label="Declarar Guerra" />
            </Link>
          )}

          <Link href="/game/orcamento" className="contents">
            <ActionButton icon={<Activity size={14} />} label="Atividade" />
          </Link>

          {isMyCountry ? (
            <ActionButton icon={<Ban size={14} />} label="Sanções" disabled />
          ) : (
            <Link href="/game/parlamento" className="contents">
              <ActionButton icon={<Ban size={14} />} label="Sanções" />
            </Link>
          )}

          <ActionButton icon={<ImageIcon size={14} />} label="Galeria" onClick={() => setShowGalleryModal(true)} />
        </div>

        {/* GRID PRINCIPAL */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-start">

          {/* LEFT COLUMN */}
          <div className="lg:col-span-7 flex flex-col gap-2">

            <Section title={<span className="flex items-center gap-1.5"><Landmark size={13} className="text-primary" /> INFORMAÇÕES BÁSICAS</span>}>
              <TableRow label="Nação" value={country.name} />
              <TableRow label={country.leader_title || 'Líder'} value={country.leader_name || 'Desconhecido'} />
              <TableRow label="ID da Nação" value={`${country.id}`} icon={<Shield size={11} className="text-primary" />} />
              <TableRow label="Role" value={roleLabel} />
              <TableRow label="Atividade" value={isOnline ? 'Online' : 'Offline'} bold />
            </Section>

            <Section title={<span className="flex items-center gap-1.5"><Flag size={13} className="text-primary" /> DOMÉSTICO</span>}>
              <TableRow label="Regime" value={country.regime || 'Não definido'} />
              <TableRow label="Estrutura" value={country.state_structure || 'República'} />
              <TableRow label="Religião" value={country.religion || 'Nenhuma'} />
              <TableRow label="Lema" value={country.motto || 'Nenhum'} />
              <TableRow label="Idioma" value={country.language || 'Inglês'} />
              <TableRow label="Governabilidade" value={`${countryGov}%`} />
              <TableRow label="Política Doméstica" value={country.domestic_policy || 'Não definida'} />
              <TableRow label="Políticas Sociais" value={country.social_policies || 'Não definidas'} />
              <TableRow label="Política de Guerra" value={country.war_policy || 'Não definida'} />
            </Section>

            {/* ✅ FIX: Relações internacionais em blocos com chips (igual ao State)
                - não trunca mais na borda
                - "Sancionado" único (sanção é mútua no schema) */}
            <Section title={<span className="flex items-center gap-1.5"><Flag size={13} className="text-primary" /> RELAÇÕES INTERNACIONAIS</span>}>
              <TableRow label="Recomendação" value={
                <button
                  onClick={handleRecommend}
                  disabled={isMyCountry}
                  className={`flex items-center gap-1 ${hasRecommended ? 'text-primary' : 'text-white/60 hover:text-white disabled:opacity-50'}`}
                >
                  <ThumbsUp size={12} fill={hasRecommended ? 'currentColor' : 'none'} /> {country.recommendations_count ?? 0}
                </button>
              } />
              <TableRow label="Guerras Vencidas" value={warStats.wins} />
              <TableRow label="Guerras Perdidas" value={warStats.losses} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
                <DiplomacyBlock
                  label="Aliados" icon={<Handshake size={12} className="text-primary" />}
                  items={allies} empty="Nenhum aliado."
                  itemClass="bg-[#101A2E] border border-[#1B2A44] hover:border-primary/50 hover:bg-primary/10"
                  textClass="text-white/80 group-hover:text-primary"
                />
                <DiplomacyBlock
                  label="Inimigos" icon={<Swords size={12} className="text-red-400" />}
                  items={enemies} empty="Nenhum inimigo."
                  itemClass="bg-red-500/10 border border-red-500/20 hover:border-red-500/50 hover:bg-red-500/20"
                  textClass="text-red-400"
                />
                <DiplomacyBlock
                  label="Sancionado" icon={<Ban size={12} className="text-yellow-400" />}
                  items={sanctioned} empty="Nenhuma sanção."
                  itemClass="bg-yellow-500/10 border border-yellow-500/20 hover:border-yellow-500/50 hover:bg-yellow-500/20"
                  textClass="text-yellow-400"
                />
              </div>
            </Section>

            <Section title={<span className="flex items-center gap-1.5"><Coins size={13} className="text-primary" /> ECONOMIA</span>}>
              <TableRow label="Habitantes" value={formatNumber(totalHabitantes)} />
              <TableRow label="Dinheiro" value={formatMoney(economy?.money || 0)} bold />
              <TableRow label="Receitas" value={formatMoney(economy?.revenue || 0)} />
              <TableRow label="Despesas" value={formatMoney(economy?.expenses || 0)} />
              <TableRow label="Exportação" value={formatMoney(economy?.exports || 0)} />
              <TableRow label="Importação" value={formatMoney(economy?.imports || 0)} />
              <TableRow label="Inflação" value={`${Number(economy?.inflation || 0).toFixed(1)}%`} />
              <TableRow label="Edifícios" value={totalBuildings} />
            </Section>

          </div>

          {/* RIGHT COLUMN */}
          <div className="lg:col-span-5 flex flex-col gap-2">

            {/* CHEFE DE ESTADO + HINO */}
            <Section title={<span className="flex items-center gap-1.5"><Crown size={13} className="text-primary" /> CHEFE DE ESTADO</span>}>
              <div className="flex flex-col items-center text-center">
                <div className="w-32 h-40 rounded-sm overflow-hidden border border-[#1B2A44] bg-black/50 mb-2 relative shadow-inner">
                  {country.leader_url ? (
                    <img src={country.leader_url} alt="Líder" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-white/20">
                      <Crown size={36} />
                    </div>
                  )}
                </div>
                <p className="text-white font-bold text-sm">{country.leader_name || 'Sem Líder'}</p>
                <p className="text-primary text-[10px] uppercase font-bold tracking-widest mb-3">{country.leader_title}</p>

                <div className="w-full bg-black/30 border border-[#1B2A44] rounded-sm p-2.5 text-left">
                  <div className="flex items-center gap-2 text-white/70 mb-2">
                    <Music size={13} className="text-primary" />
                    <span className="text-[10px] font-bold uppercase tracking-widest">HINO NACIONAL</span>
                  </div>

                  {country.anthem_audio_url ? (
                    <div className="flex flex-col gap-2">
                      <p className="text-white text-[11px] font-bold truncate">{country.anthem_name || 'Hino Oficial'}</p>
                      <audio
                        ref={audioRef}
                        src={country.anthem_audio_url}
                        className="w-full h-8"
                        controls
                      />
                    </div>
                  ) : (
                    <p className="text-[10px] text-white/30 italic">Nenhum áudio registrado.</p>
                  )}
                </div>
              </div>
            </Section>

            {/* REGIÕES */}
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Landmark size={13} className="text-primary" /> REGIÕES [{regions.length}]
                  </span>
                  {regions.length > 1 && (
                    <button onClick={() => setExpandedRegions(!expandedRegions)} className="text-white/50 hover:text-white transition-colors">
                      {expandedRegions ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  )}
                </div>
              </div>
              <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm overflow-hidden shadow-lg">
                {regions.length === 0 ? (
                  <p className="text-white/30 text-[11px] font-mono text-center py-3 uppercase tracking-widest">Nenhuma região cadastrada</p>
                ) : (
                  <>
                    {displayedRegions.map((r: any) => {
                      const terrainString = `${r.biome || 'Desconhecido'} / ${r.relief || 'Desconhecido'} ${r.is_coast ? '(Anfíbio)' : ''}`
                      return (
                        <div key={r.id} className="flex border-b border-[#1B2A44] last:border-0 group hover:bg-white/5 transition-colors">
                          <div className="w-1/2 p-2.5 border-r border-[#1B2A44] flex flex-col justify-center">
                            <Link href={`/game/regiao/${r.id}`} className="text-primary-light font-bold text-xs hover:underline block mb-1 truncate">
                              {r.name}
                            </Link>
                            <p className="text-white/70 text-[9px] font-mono">Habitantes: {formatNumber(r.population || 0)}</p>
                            <p className="text-white/70 text-[9px] font-mono">Poluição: {formatNumber(r.pollution || 0)}</p>
                            <p className="text-white/70 text-[9px] font-mono">IDH: {Number(r.hdi || 0).toFixed(3)}</p>
                            <p className="text-[9px] font-mono text-primary/80 uppercase mt-1 truncate" title={terrainString}>{terrainString}</p>
                          </div>

                          <div className="w-1/2 bg-black/50 relative overflow-hidden min-h-[88px]">
                            {r.image_url ? (
                              <img src={r.image_url} alt={r.name} className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-500" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-white/10"><Landmark size={22} /></div>
                            )}

                            {r.coat_of_arms_source_url && (
                              <div className="absolute top-1.5 left-1.5 w-8 h-8 rounded-full border border-primary/50 bg-black/80 flex items-center justify-center overflow-hidden shadow-lg p-0.5 z-10">
                                <img src={r.coat_of_arms_source_url} alt="Brasão" className="w-full h-full object-contain drop-shadow-md" />
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </>
                )}
              </div>
            </div>

          </div>
        </div>

        {/* RECURSOS */}
        <Section title={<span className="flex items-center gap-1.5"><Package size={13} className="text-primary" /> RECURSOS</span>}>
          {economy ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
              {[
                { label: 'Comida', value: economy.food },
                { label: 'Ouro', value: economy.gold },
                { label: 'Ferro', value: economy.iron },
                { label: 'Petróleo', value: economy.oil },
                { label: 'Madeira', value: economy.wood },
                { label: 'Urânio', value: economy.uranium },
                { label: 'Carvão', value: economy.coal },
                { label: 'Aço', value: economy.steel },
                { label: 'Energia', value: economy.energy },
                { label: 'Água', value: (economy as any).water },
                { label: 'Concreto', value: (economy as any).concrete },
              ].map((res, i) => (
                <div key={i} className="bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 flex flex-col items-center justify-center">
                  <p className="text-white font-bold text-[12px] font-mono leading-none mb-0.5">{formatNumber(res.value || 0)}</p>
                  <p className="text-white/40 text-[9px] uppercase font-bold tracking-wider">{res.label}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-white/30 text-[11px] font-mono text-center py-2 uppercase tracking-widest">Sem dados de economia</p>
          )}
        </Section>

      </div>

      {/* TOASTS */}
      {(success || error) && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[100] max-w-md w-[calc(100%-1rem)] pointer-events-none">
          {success && (
            <div className="flex items-start gap-2 rounded-sm border border-green-500/20 bg-green-500/10 px-3 py-2 text-[11px] text-green-400 shadow-lg backdrop-blur-md pointer-events-auto">
              <span>{success}</span>
              <button onClick={() => setSuccess('')} className="ml-auto text-green-400/60 hover:text-green-400">
                <X size={12} />
              </button>
            </div>
          )}
          {error && (
            <div className="flex items-start gap-2 rounded-sm border border-red-500/20 bg-red-500/10 px-3 py-2 text-[11px] text-red-400 shadow-lg backdrop-blur-md pointer-events-auto mt-1.5">
              <span>{error}</span>
              <button onClick={() => setError('')} className="ml-auto text-red-400/60 hover:text-red-400">
                <X size={12} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* MODAL MENSAGEM */}
      {showMessageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-sm border border-[#1B2A44] bg-[#0B1220] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1B2A44] p-3">
              <div className="flex items-center gap-1.5">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-white flex items-center gap-1.5">
                  <Mail size={13} className="text-primary" /> Enviar Mensagem
                </h3>
              </div>
              <button onClick={() => setShowMessageModal(false)} className="rounded-sm bg-[#101A2E] border border-[#1B2A44] p-1.5 text-white/60 hover:text-white transition-colors" aria-label="Fechar">
                <X size={15} />
              </button>
            </div>
            <div className="p-3 flex flex-col gap-2">
              <select
                value={selectedMessage}
                onChange={(e) => setSelectedMessage(e.target.value)}
                className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-[11px] text-white focus:outline-none focus:border-primary"
              >
                <option value="">Selecione uma mensagem...</option>
                {DIPLOMATIC_MESSAGES.map((msg) => (
                  <option key={msg.id} value={msg.id}>{msg.title} ({msg.effect_relation > 0 ? '+' : ''}{msg.effect_relation} relação)</option>
                ))}
              </select>
              <button
                onClick={handleSendMessage}
                disabled={!selectedMessage || sending}
                className="bg-primary hover:bg-primary-dark disabled:opacity-50 text-[#05202E] font-black py-2 rounded-sm text-[11px] uppercase tracking-wider shadow-[0_0_10px_rgba(56,189,248,0.25)] transition-colors"
              >
                {sending ? 'Enviando...' : 'Enviar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GALERIA */}
      {showGalleryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-sm border border-[#1B2A44] bg-[#0B1220] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1B2A44] p-3">
              <div className="flex items-center gap-1.5">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-white flex items-center gap-1.5">
                  <ImageIcon size={13} className="text-primary" /> Galeria - {country.name}
                </h3>
              </div>
              <button onClick={() => setShowGalleryModal(false)} className="rounded-sm bg-[#101A2E] border border-[#1B2A44] p-1.5 text-white/60 hover:text-white transition-colors" aria-label="Fechar">
                <X size={15} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              {bannerImages.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {bannerImages.map((url: string, i: number) => (
                    <div key={i} className="aspect-video bg-black/50 rounded-sm overflow-hidden border border-[#1B2A44]">
                      <img src={url} alt={`Galeria ${i + 1}`} className="w-full h-full object-cover hover:scale-105 transition-transform duration-500" />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-white/40 text-[11px] font-mono text-center py-8 uppercase tracking-widest">Nenhuma imagem na galeria.</p>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

function Section({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
        <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
        <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1 flex items-center justify-between">
          {title}
        </div>
      </div>
      <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg">
        {children}
      </div>
    </div>
  )
}

function ActionButton({ icon, label, onClick, disabled }: { icon: React.ReactNode; label: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="bg-[#0B1220] border border-[#1B2A44] rounded-sm px-2 py-2 flex items-center justify-center gap-1.5 text-[10px] font-bold text-white/70 transition-colors shadow-sm uppercase tracking-wider
                 disabled:opacity-40 disabled:cursor-not-allowed hover:enabled:border-primary/50 hover:enabled:text-white"
    >
      <span className="text-primary">{icon}</span> {label}
    </button>
  )
}

// ✅ FIX: TableRow sem truncate — quebra linha em vez de cortar na borda
function TableRow({ label, value, bold, icon }: { label: string; value: React.ReactNode; bold?: boolean; icon?: React.ReactNode }) {
  return (
    <div className="flex text-[11px] border-b border-[#1B2A44] last:border-0">
      <div className="w-[45%] bg-black/20 p-2 font-semibold text-white/60 flex items-start gap-1.5 shrink-0">
        {label} {icon}
      </div>
      <div className={`w-[55%] p-2 font-mono flex items-start break-words whitespace-normal min-w-0 ${bold ? 'text-white font-bold bg-white/5' : 'text-white/80'}`}>
        <span className="w-full">{value}</span>
      </div>
    </div>
  )
}

// ✅ FIX: bloco de diplomacia com chips (igual ao State)
function DiplomacyBlock({
  label, icon, items, empty, itemClass, textClass
}: {
  label: string
  icon: React.ReactNode
  items: CountryInfo[]
  empty: string
  itemClass: string
  textClass: string
}) {
  return (
    <div className="flex flex-col">
      <p className="text-white/50 text-[10px] font-mono uppercase tracking-widest mb-1 flex items-center gap-1.5 border-b border-white/10 pb-1">
        {icon} {label}
      </p>
      {items.length === 0 ? (
        <p className="text-white/30 text-[10px] font-mono italic mt-0.5">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {items.map((c) => (
            <Link key={c.id} href={`/game/pais/${c.slug || c.id}`}
              className={`flex items-center gap-1 rounded-sm px-1.5 py-0.5 transition-colors group ${itemClass}`}>
              <span className={`text-[10px] font-bold uppercase ${textClass}`}>{c.name}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}