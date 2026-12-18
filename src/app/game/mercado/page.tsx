'use client'

import { useState, useEffect, useCallback } from 'react'
import { useMarket } from '@/hooks/useMenu'
import { useAuthStore } from '@/store/authStore'
import { formatMoney, formatNumber } from '@/utils/format'
import { supabase } from '@/lib/supabase/client'
import {
  Coins, Pickaxe, Droplet, Wheat, Trees, Radiation,
  Hammer, Anvil, User, Shield, Bomb, Plane, Target,
  Skull, Swords, History, X, ArrowRightLeft,
  ShoppingCart, Tag, Loader2, ChevronDown, Package,
  CheckCircle, AlertCircle, Flag,
  type LucideIcon
} from 'lucide-react'

// ─── ITENS COMERCIAIS ──────────
type TradeCategory = 'resource' | 'military'

type TradeItem = {
  id: string
  label: string
  icon: LucideIcon
  category: TradeCategory
}

const TRADE_ITEMS: TradeItem[] = [
  { id: 'gold',     label: 'Ouro',       icon: Coins,     category: 'resource' },
  { id: 'iron',     label: 'Ferro',      icon: Pickaxe,   category: 'resource' },
  { id: 'oil',      label: 'Petróleo',   icon: Droplet,   category: 'resource' },
  { id: 'food',     label: 'Comida',     icon: Wheat,     category: 'resource' },
  { id: 'wood',     label: 'Madeira',    icon: Trees,     category: 'resource' },
  { id: 'uranium',  label: 'Urânio',     icon: Radiation, category: 'resource' },
  { id: 'coal',     label: 'Carvão',     icon: Anvil,     category: 'resource' },
  { id: 'steel',    label: 'Aço',        icon: Hammer,    category: 'resource' },

  { id: 'soldiers',    label: 'Soldados',     icon: User,   category: 'military' },
  { id: 'tanks',       label: 'Tanques',      icon: Shield, category: 'military' },
  { id: 'artillery',   label: 'Artilharia',   icon: Bomb,   category: 'military' },
  { id: 'aircraft',    label: 'Aeronaves',    icon: Plane,  category: 'military' },
  { id: 'helicopters', label: 'Helicópteros', icon: Plane,  category: 'military' },
  { id: 'drones',      label: 'Drones',       icon: Target, category: 'military' },
  { id: 'missiles',    label: 'Mísseis',      icon: Swords, category: 'military' },
  { id: 'warheads',    label: 'Ogivas',       icon: Skull,  category: 'military' },
]

const ITEM_MAP: Record<string, TradeItem> = Object.fromEntries(
  TRADE_ITEMS.map((item) => [item.id, item]),
)

type OfferCountry = {
  name?: string | null
  flag_emoji?: string | null
  flag_url?: string | null
}

type OfferLike = {
  id: string
  resource_type: string
  price_per_unit: number
  available_qty: number
  quantity: number
  order_type: string
  status: string
  countries?: unknown
}

type Transaction = {
  id: string
  created_at: string
  resource_type: string
  quantity: number
  price_per_unit: number
  total_value: number
  buyer_id: number
  seller_id: number
  buyer: { name: string; flag_emoji: string } | null
  seller: { name: string; flag_emoji: string } | null
}

type FeedbackState = { type: 'success' | 'error' | 'info'; message: string } | null

type DropdownOption = {
  id: string
  label: string
  icon: LucideIcon
}

function isValidEmoji(value?: string | null): boolean {
  if (!value) return false
  return /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(value)
}

// ─── DROPDOWN CUSTOMIZADO ──────────────────
function CustomDropdown({
  options,
  value,
  onChange,
  placeholder = 'Selecionar...',
}: {
  options: DropdownOption[]
  value: string
  onChange: (val: string) => void
  placeholder?: string
}) {
  const [isOpen, setIsOpen] = useState(false)
  const selected = options.find((o) => o.id === value)
  const SelectedIcon = selected?.icon

  return (
    <div className="relative w-full z-10">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between bg-[#101A2E] border border-[#1B2A44] rounded-sm px-2.5 py-2 text-left focus:outline-none focus:border-primary transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          {selected ? (
            <>
              {SelectedIcon && <SelectedIcon size={14} className="text-primary shrink-0" />}
              <span className="text-white text-[11px] truncate">{selected.label}</span>
            </>
          ) : (
            <span className="text-white/40 text-[11px]">{placeholder}</span>
          )}
        </div>
        <ChevronDown
          size={14}
          className={`text-white/50 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute top-full left-0 right-0 mt-1 bg-[#0B1220] border border-[#1B2A44] rounded-sm shadow-2xl z-50 max-h-60 overflow-y-auto">
            {options.map((opt) => {
              const OptIcon = opt.icon
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChange(opt.id)
                    setIsOpen(false)
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 text-[11px] text-left hover:bg-white/5 transition-colors ${
                    value === opt.id ? 'bg-primary/10 text-primary font-bold' : 'text-white/80'
                  }`}
                >
                  <OptIcon size={14} />
                  {opt.label}
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

export default function MercadoPage() {
  const { country } = useAuthStore()
  const { offers, myOffers, loading, placeOrder, buyOffer, cancelOrder, refetch } = useMarket()

  const [tab, setTab] = useState<'comprar' | 'minhas'>('comprar')
  const [filterItem, setFilterItem] = useState('')
  const [filterCategory, setFilterCategory] = useState<'all' | TradeCategory>('all')

  const [newItem, setNewItem] = useState<string>('gold')
  const [newQty, setNewQty] = useState<number | ''>('')
  const [newPrice, setNewPrice] = useState<number | ''>('')
  const [buyQtys, setBuyQtys] = useState<Record<string, number | ''>>({})

  const [feedback, setFeedback] = useState<FeedbackState>(null)
  const [submitting, setSubmitting] = useState(false)

  const [showHistory, setShowHistory] = useState(false)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  const [myEconomy, setMyEconomy] = useState<Record<string, unknown> | null>(null)
  const [myMilitary, setMyMilitary] = useState<Record<string, unknown> | null>(null)

  useEffect(() => {
    if (!country?.id) return
    const countryId = country.id

    async function fetchOwnedResources() {
      const [ecoRes, milRes] = await Promise.all([
        supabase.from('economy').select('*').eq('country_id', countryId).single(),
        supabase.from('military').select('*').eq('country_id', countryId).single(),
      ])
      if (ecoRes.data) setMyEconomy(ecoRes.data as Record<string, unknown>)
      if (milRes.data) setMyMilitary(milRes.data as Record<string, unknown>)
    }

    void fetchOwnedResources()
  }, [country?.id, tab])

  const fetchHistory = useCallback(async () => {
    if (!country?.id) return
    const countryId = country.id
    setLoadingHistory(true)
    try {
      const { data } = await supabase
        .from('market_transactions')
        .select(`
          *,
          buyer:countries!market_transactions_buyer_id_fkey(name, flag_emoji),
          seller:countries!market_transactions_seller_id_fkey(name, flag_emoji)
        `)
        .or(`buyer_id.eq.${countryId},seller_id.eq.${countryId}`)
        .order('created_at', { ascending: false })

      if (data) setTransactions(data as unknown as Transaction[])
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingHistory(false)
    }
  }, [country?.id])

  useEffect(() => {
    if (showHistory) void fetchHistory()
  }, [showHistory, fetchHistory])

  const filteredDropdownItems = TRADE_ITEMS.filter(
    (item) => filterCategory === 'all' || item.category === filterCategory,
  )

  const filteredOffers = (offers as unknown as OfferLike[]).filter((o) => {
    if (filterItem && o.resource_type !== filterItem) return false
    if (filterCategory !== 'all') {
      const item = ITEM_MAP[o.resource_type]
      if (!item || item.category !== filterCategory) return false
    }
    return true
  })

  const getOwnedQuantity = (itemId: string): number => {
    const itemInfo = ITEM_MAP[itemId]
    if (!itemInfo) return 0

    if (itemInfo.category === 'military') {
      return Number(myMilitary?.[itemId] ?? 0)
    }
    return Number(myEconomy?.[itemId] ?? 0)
  }

  async function refreshOwnResources() {
    if (!country?.id) return
    const countryId = country.id
    const updated = await supabase.from('economy').select('*').eq('country_id', countryId).single()
    if (updated.data) setMyEconomy(updated.data as Record<string, unknown>)
    const updatedMil = await supabase.from('military').select('*').eq('country_id', countryId).single()
    if (updatedMil.data) setMyMilitary(updatedMil.data as Record<string, unknown>)
  }

  async function handlePlace() {
    const qty = Number(newQty)
    const price = Number(newPrice)
    if (!qty || qty <= 0 || !price || price <= 0) {
      setFeedback({ type: 'error', message: 'Preencha a quantidade e o preço corretamente.' })
      return
    }

    const available = getOwnedQuantity(newItem)
    if (qty > available) {
      setFeedback({ type: 'error', message: 'Você não tem essa quantidade disponível no armazém.' })
      return
    }

    setSubmitting(true)
    setFeedback(null)
    const res = await placeOrder(newItem, 'sell', qty, price)
    const typedRes = res as { success?: boolean; error?: string }

    if (typedRes?.success) {
      setFeedback({ type: 'success', message: 'Oferta publicada com sucesso.' })
      setNewQty('')
      setNewPrice('')
      refetch()
      await refreshOwnResources()
    } else {
      setFeedback({ type: 'error', message: typedRes?.error || 'Erro ao publicar' })
    }
    setSubmitting(false)
    setTimeout(() => setFeedback(null), 4000)
  }

  async function handleBuy(orderId: string) {
    const qty = Number(buyQtys[orderId])
    if (!qty || qty <= 0) {
      setFeedback({ type: 'error', message: 'Digite uma quantidade válida.' })
      return
    }

    setSubmitting(true)
    setFeedback(null)
    const res = await buyOffer(orderId, qty)
    const typedRes = res as { success?: boolean; error?: string }

    if (typedRes?.success) {
      setFeedback({ type: 'success', message: 'Compra realizada com sucesso.' })
      setBuyQtys((prev) => ({ ...prev, [orderId]: '' }))
      refetch()
      await refreshOwnResources()
    } else {
      setFeedback({ type: 'error', message: typedRes?.error || 'Erro ao comprar' })
    }
    setSubmitting(false)
    setTimeout(() => setFeedback(null), 4000)
  }

  async function handleCancel(orderId: string) {
    if (!confirm('Tem certeza que deseja cancelar esta oferta?')) return
    setSubmitting(true)
    setFeedback(null)
    const res = await cancelOrder(orderId)
    if (res.success) {
      setFeedback({ type: 'success', message: 'Oferta cancelada com sucesso.' })
      refetch()
      await refreshOwnResources()
    } else {
      setFeedback({ type: 'error', message: res.error || 'Erro ao cancelar' })
    }
    setSubmitting(false)
    setTimeout(() => setFeedback(null), 4000)
  }

  if (loading) return <Loading />

  const categoryOptions: DropdownOption[] = [
    { id: 'all', label: 'Todos os itens', icon: Package },
    { id: 'resource', label: 'Recursos', icon: Coins },
    { id: 'military', label: 'Equipamentos', icon: Shield },
  ]

  const itemFilterOptions: DropdownOption[] = [
    { id: '', label: 'Todos', icon: Package },
    ...filteredDropdownItems.map((i) => ({ id: i.id, label: i.label, icon: i.icon })),
  ]

  const allTradeOptions: DropdownOption[] = TRADE_ITEMS.map((i) => ({
    id: i.id,
    label: i.label,
    icon: i.icon,
  }))

  const currentAvailable = getOwnedQuantity(newItem)
  const myOffersList = myOffers as unknown as OfferLike[]

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* HEADER */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
            <h1 className="text-[11px] font-bold text-white uppercase tracking-widest">MERCADO GLOBAL</h1>
          </div>
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="flex items-center gap-1.5 bg-[#0B1220] border border-[#1B2A44] hover:border-primary/50 hover:text-white px-2.5 py-1.5 rounded-sm text-[10px] font-bold text-white/70 transition-colors uppercase tracking-wider"
          >
            <History size={12} className="text-primary" /> Histórico
          </button>
        </div>

        {/* TABS */}
        <div className="flex border border-[#1B2A44] bg-[#0B1220] rounded-sm overflow-hidden">
          <button
            type="button"
            onClick={() => setTab('comprar')}
            className={`flex-1 py-2 text-[10px] font-bold font-mono uppercase tracking-widest transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'comprar'
                ? 'bg-primary/10 text-primary border-b-2 border-primary'
                : 'text-white/50 hover:text-white'
            }`}
          >
            <ShoppingCart size={13} /> Comprar
          </button>
          <div className="w-px bg-[#1B2A44]" />
          <button
            type="button"
            onClick={() => setTab('minhas')}
            className={`flex-1 py-2 text-[10px] font-bold font-mono uppercase tracking-widest transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'minhas'
                ? 'bg-primary/10 text-primary border-b-2 border-primary'
                : 'text-white/50 hover:text-white'
            }`}
          >
            <Tag size={13} /> Minhas Ofertas
          </button>
        </div>

        {/* FEEDBACK */}
        {feedback && (
          <div
            className={`flex items-start gap-2 rounded-sm border px-2.5 py-2 text-[11px] ${
              feedback.type === 'success'
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                : feedback.type === 'error'
                  ? 'border-red-500/20 bg-red-500/10 text-red-400'
                  : 'border-yellow-500/20 bg-yellow-500/10 text-yellow-400'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle size={14} className="shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* TAB COMPRAR */}
        {tab === 'comprar' && (
          <div className="flex flex-col gap-2">

            {/* FILTROS */}
            <div className="flex flex-wrap gap-2 z-20">
              <div className="flex-1 min-w-[140px]">
                <CustomDropdown
                  options={categoryOptions}
                  value={filterCategory}
                  onChange={(val) => {
                    setFilterCategory(val as 'all' | TradeCategory)
                    setFilterItem('')
                  }}
                />
              </div>
              <div className="flex-1 min-w-[140px]">
                <CustomDropdown
                  options={itemFilterOptions}
                  value={filterItem}
                  onChange={(val) => setFilterItem(val)}
                />
              </div>
            </div>

            {/* LISTA DE OFERTAS */}
            {filteredOffers.length === 0 ? (
              <div className="rounded-sm border border-[#1B2A44] bg-[#0B1220] p-6 text-center shadow-lg">
                <Package size={36} className="mx-auto mb-2 text-white/20" />
                <p className="text-[11px] font-mono uppercase tracking-widest text-white/40">
                  Nenhuma oferta de venda disponível
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {filteredOffers.map((offer) => {
                  const item = ITEM_MAP[offer.resource_type]
                  const Icon = item?.icon || Coins
                  const qty = Number(buyQtys[offer.id]) || 0
                  const total = offer.price_per_unit * qty
                  const offerCountry = (offer.countries ?? null) as OfferCountry | null
                  const sellerName = offerCountry?.name ?? 'País'
                  const sellerFlag = offerCountry?.flag_url || null
                  const sellerEmoji = offerCountry?.flag_emoji ?? null

                  return (
                    <div
                      key={offer.id}
                      className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg"
                    >
                      <div className="flex items-center gap-2.5 mb-2">
                        <div className="w-8 h-8 rounded-full overflow-hidden border border-[#1B2A44] bg-black/50 flex items-center justify-center shrink-0">
                          {sellerFlag ? (
                            <img src={sellerFlag} alt={sellerName} className="w-full h-full object-cover" />
                          ) : isValidEmoji(sellerEmoji) ? (
                            <span className="text-base leading-none">{sellerEmoji}</span>
                          ) : (
                            <Flag size={13} className="text-white/40" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className="text-white text-[11px] font-bold uppercase tracking-wider truncate">
                            {sellerName}
                          </p>
                          <div className="flex items-center gap-1 text-primary/80 text-[10px] font-mono uppercase tracking-widest mt-0.5">
                            <Icon size={11} /> {item?.label || offer.resource_type}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-primary font-bold text-[11px] font-mono">
                            {formatMoney(offer.price_per_unit)}/un
                          </p>
                          <p className="text-white/40 text-[9px] font-mono mt-0.5">
                            DISP: {formatNumber(offer.available_qty)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 border-t border-[#1B2A44] pt-2">
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={offer.available_qty}
                            value={buyQtys[offer.id] === undefined ? '' : buyQtys[offer.id]}
                            onChange={(e) =>
                              setBuyQtys((prev) => ({
                                ...prev,
                                [offer.id]: e.target.value === '' ? '' : Number(e.target.value),
                              }))
                            }
                            className="w-20 bg-[#101A2E] border border-[#1B2A44] rounded-sm py-1.5 px-2 text-[11px] text-white text-center font-mono focus:outline-none focus:border-primary transition-colors"
                            placeholder="0"
                          />
                          {qty > 0 && (
                            <span className="text-white/60 text-[10px] font-mono flex items-center gap-1">
                              <ArrowRightLeft size={10} /> {formatMoney(total)}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleBuy(offer.id)}
                          disabled={submitting}
                          className="bg-primary hover:bg-primary-dark disabled:opacity-30 text-[#05202E] font-black px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-wider transition-colors shadow-[0_0_10px_rgba(56,189,248,0.25)] flex items-center gap-1.5"
                        >
                          {submitting ? <Loader2 size={12} className="animate-spin" /> : 'Comprar'}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* CRIAR OFERTA */}
            <div className="mt-2 pt-2 border-t border-[#1B2A44]">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <p className="text-[11px] font-bold tracking-widest text-white uppercase">
                  Criar Oferta de Venda
                </p>
              </div>

              <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg flex flex-col gap-2.5">
                <CustomDropdown options={allTradeOptions} value={newItem} onChange={setNewItem} />

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="flex-1">
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-white/50 text-[10px] font-mono uppercase tracking-widest">
                        Quantidade
                      </label>
                      <span className="text-[10px] font-mono text-primary font-bold">
                        Você tem: {formatNumber(currentAvailable)}
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        value={newQty}
                        onChange={(e) => setNewQty(e.target.value === '' ? '' : Number(e.target.value))}
                        className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm py-1.5 px-2.5 text-[11px] text-white font-mono pr-12 focus:outline-none focus:border-primary transition-colors"
                        placeholder="0"
                        min={1}
                        max={currentAvailable}
                      />
                      <button
                        type="button"
                        onClick={() => setNewQty(currentAvailable)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] bg-white/10 hover:bg-primary hover:text-[#05202E] text-white px-1.5 py-0.5 rounded-sm font-bold transition-colors"
                      >
                        MAX
                      </button>
                    </div>
                  </div>

                  <div className="flex-1">
                    <label className="text-white/50 text-[10px] font-mono uppercase tracking-widest block mb-1">
                      Preço Unitário
                    </label>
                    <input
                      type="number"
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm py-1.5 px-2.5 text-[11px] text-white font-mono focus:outline-none focus:border-primary transition-colors"
                      placeholder="0"
                      min={1}
                    />
                  </div>

                  <div className="flex items-end sm:w-28">
                    <button
                      type="button"
                      onClick={() => void handlePlace()}
                      disabled={submitting}
                      className="w-full bg-primary hover:bg-primary-dark disabled:opacity-30 text-[#05202E] font-black py-2 rounded-sm text-[10px] uppercase tracking-wider transition-colors shadow-[0_0_10px_rgba(56,189,248,0.25)] flex items-center justify-center"
                    >
                      {submitting ? <Loader2 size={14} className="animate-spin" /> : 'Publicar'}
                    </button>
                  </div>
                </div>

                {Number(newQty) > 0 && Number(newPrice) > 0 && (
                  <p className="text-white/40 text-[10px] font-mono uppercase text-right">
                    Total da oferta:{' '}
                    <span className="text-primary font-bold text-[11px]">
                      {formatMoney(Number(newQty) * Number(newPrice))}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB MINHAS OFERTAS */}
        {tab === 'minhas' && (
          <div className="flex flex-col gap-2">
            {myOffersList.length === 0 ? (
              <div className="rounded-sm border border-[#1B2A44] bg-[#0B1220] p-6 text-center shadow-lg">
                <Tag size={36} className="mx-auto mb-2 text-white/20" />
                <p className="text-[11px] font-mono uppercase tracking-widest text-white/40">
                  Nenhuma oferta ativa
                </p>
              </div>
            ) : (
              myOffersList.map((o) => {
                const item = ITEM_MAP[o.resource_type]
                const Icon = item?.icon || Coins
                const total = o.price_per_unit * o.quantity
                return (
                  <div
                    key={o.id}
                    className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                          <Icon size={13} className="text-primary shrink-0" />
                          <p className="text-white font-bold text-[11px] uppercase tracking-wider truncate">
                            {item?.label || o.resource_type}
                          </p>
                          <span className="text-primary text-[9px] font-bold uppercase tracking-wider">
                            {o.order_type === 'sell' ? 'VENDA' : 'COMPRA'}
                          </span>
                        </div>
                        <p className="text-white/50 text-[10px] font-mono uppercase tracking-widest">
                          {formatNumber(o.available_qty)}/{formatNumber(o.quantity)} · {formatMoney(o.price_per_unit)}/UN
                        </p>
                        <p className="text-white/30 text-[10px] font-mono uppercase mt-0.5">
                          Total: {formatMoney(total)}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span
                          className={`text-[9px] font-bold font-mono uppercase px-1.5 py-0.5 border rounded-sm ${
                            o.status === 'open'
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                              : 'bg-yellow-500/10 border-yellow-500/20 text-yellow-400'
                          }`}
                        >
                          {o.status === 'open' ? 'Ativa' : 'Parcial'}
                        </span>

                        {o.status === 'open' && o.available_qty > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleCancel(o.id)}
                            disabled={submitting}
                            className="text-red-400 hover:text-red-300 text-[10px] font-bold font-mono uppercase tracking-wider transition-colors disabled:opacity-50"
                          >
                            Cancelar
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}

      </div>

      {/* MODAL HISTÓRICO */}
      {showHistory && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl relative">

            <div className="flex items-center justify-between p-3 border-b border-[#1B2A44]">
              <div className="flex items-center gap-1.5">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <h2 className="text-[11px] font-bold uppercase tracking-widest text-white flex items-center gap-1.5">
                  <History size={13} className="text-primary" /> HISTÓRICO DE TRANSAÇÕES
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="text-white/50 hover:text-white bg-[#101A2E] border border-[#1B2A44] p-1.5 rounded-sm transition-colors"
                aria-label="Fechar"
              >
                <X size={15} />
              </button>
            </div>

            <div className="overflow-y-auto p-3 flex-1 space-y-2">
              {loadingHistory ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="animate-spin text-primary" size={24} />
                </div>
              ) : transactions.length === 0 ? (
                <p className="text-white/40 text-center py-6 text-[11px] font-mono uppercase tracking-widest">
                  Nenhuma transação realizada ainda.
                </p>
              ) : (
                transactions.map((tx) => {
                  const item = ITEM_MAP[tx.resource_type]
                  const Icon = item?.icon || Coins
                  const isBuyer = Number(tx.buyer_id) === Number(country?.id)

                  return (
                    <div
                      key={tx.id}
                      className="bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`p-1.5 rounded-sm border shrink-0 ${
                            isBuyer
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                              : 'bg-primary/10 border-primary/20 text-primary'
                          }`}
                        >
                          {isBuyer ? <ShoppingCart size={15} /> : <Tag size={15} />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-white text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 truncate">
                            <Icon size={11} /> {item?.label || tx.resource_type}
                          </p>
                          <p className="text-white/50 text-[10px] font-mono mt-0.5 truncate">
                            {isBuyer ? 'Comprado de' : 'Vendido para'}:{' '}
                            <span className="text-white">
                              {isBuyer ? tx.seller?.name ?? 'País' : tx.buyer?.name ?? 'País'}
                            </span>
                          </p>
                          <p className="text-white/30 text-[9px] font-mono uppercase mt-0.5">
                            {new Date(tx.created_at).toLocaleString('pt-BR')}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`font-bold text-[11px] font-mono ${
                            isBuyer ? 'text-red-400' : 'text-emerald-400'
                          }`}
                        >
                          {isBuyer ? '-' : '+'}
                          {formatMoney(tx.total_value)}
                        </p>
                        <p className="text-white/40 text-[9px] font-mono">
                          {formatNumber(tx.quantity)} un × {formatMoney(tx.price_per_unit)}
                        </p>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Loading() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  )
}