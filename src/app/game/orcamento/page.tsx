'use client'

import { useEco } from '@/hooks/useEco'
import { formatMoney, formatNumber } from '@/utils/format'
import {
  Coins, Wheat, Pickaxe, Factory, Droplet, Zap, ArrowRightLeft,
  Users, TrendingUp, AlertTriangle, Trees, Droplets, Box, Home, UserPlus
} from 'lucide-react'

const RESOURCE_ICONS: Record<string, React.ReactNode> = {
  food: <Wheat size={13} />,
  gold: <Coins size={13} />,
  iron: <Pickaxe size={13} />,
  oil: <Droplet size={13} />,
  wood: <Trees size={13} />,
  uranium: <Zap size={13} />,
  coal: <Factory size={13} />,
  steel: <Box size={13} />,
  water: <Droplets size={13} />,
  concrete: <Box size={13} />,
  energy: <Zap size={13} />,
}

const RESOURCE_NAMES: Record<string, string> = {
  food: 'Comida',
  gold: 'Ouro',
  iron: 'Ferro',
  oil: 'Petróleo',
  wood: 'Madeira',
  uranium: 'Urânio',
  coal: 'Carvão',
  steel: 'Aço',
  water: 'Água',
  concrete: 'Concreto',
  energy: 'Energia',
}

type ResourceBalance = { prod?: number; cons?: number }

export default function OrcamentoPage() {
  const { economy, buildings, economyRpc, loading, error } = useEco()

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <AlertTriangle size={40} className="text-red-400 mb-3" />
        <p className="text-white/80 font-bold mb-1 text-[11px] uppercase tracking-widest">Erro no Banco de Dados</p>
        <p className="text-red-400 font-mono text-[11px] max-w-lg mb-3">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-primary hover:bg-primary-dark text-[#05202E] rounded-sm font-black text-[11px] uppercase tracking-wider transition-colors shadow-[0_0_10px_rgba(56,189,248,0.25)]"
        >
          Recarregar Página
        </button>
      </div>
    )
  }

  if (loading || !economy || !economyRpc) return <Loading />

  const taxRevenue = Number(economyRpc.gross_revenue) || 0

  const grossProfit = (buildings || [])
    .filter(b => b.is_built && b.is_active)
    .reduce(
      (acc, b) => acc + (Number((b.building_catalog as { profit_money?: number } | null)?.profit_money || 0) * Number(b.quantity || 0)),
      0,
    )

  const totalTurnRevenue = taxRevenue + grossProfit
  const totalTurnExpenses = Number(economyRpc.expenses) || 0
  const netTurn = totalTurnRevenue - totalTurnExpenses

  const exportsValue = Number(economy.exports) || 0
  const importsValue = Number(economy.imports) || 0
  const tradeBalance = exportsValue - importsValue

  const inflation = Number(economyRpc.inflation) || 0
  const econExtra = economy as { idh?: number; population_growth?: number }
  const idh = Number(econExtra.idh) || 0
  const popGrowth = Number(econExtra.population_growth) || 0

  const incomeRate = Number(economyRpc.income_rate) || 0
  const manufacturingRate = Number(economyRpc.manufacturing_rate) || 0
  const propertyRate = Number(economyRpc.property_rate) || 0

  const resources = (economyRpc.resources_balance ?? {}) as Record<string, ResourceBalance>

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* HEADER */}
        <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
          <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
          <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1">
            ORÇAMENTO
          </div>
        </div>

        {/* MÉTRICAS PRINCIPAIS */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <MetricCard
            label="IDH"
            value={idh.toFixed(3)}
            valueColor="text-primary"
            icon={<TrendingUp size={14} />}
            iconBg="bg-primary/10 text-primary border-primary/20"
          />
          <MetricCard
            label="População"
            value={formatNumber(Number(economyRpc.total_population) || 0)}
            valueColor="text-purple-400"
            icon={<Users size={14} />}
            iconBg="bg-purple-500/10 text-purple-400 border-purple-500/20"
          />
          <MetricCard
            label="Cresc. Populacional"
            value={`+${popGrowth.toFixed(1)}%`}
            valueColor="text-green-400"
            icon={<UserPlus size={14} />}
            iconBg="bg-green-500/10 text-green-400 border-green-500/20"
          />
          <MetricCard
            label="Inflação do Ciclo"
            value={`${inflation.toFixed(1)}%`}
            valueColor={inflation > 10 ? 'text-red-400' : 'text-yellow-400'}
            icon={<AlertTriangle size={14} />}
            iconBg={inflation > 10
              ? 'bg-red-500/10 text-red-400 border-red-500/20'
              : 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'}
          />
        </div>

        {/* RECEITAS BRUTAS */}
        <Section title="Receitas Brutas">
          <TableRow label={`Imposto de Renda (${incomeRate}%)`} value={Number(economyRpc.income_tax) || 0} icon={<Users size={13} />} />
          <TableRow label={`Imposto Manufatureiro (${manufacturingRate}%)`} value={Number(economyRpc.manufacturing_tax) || 0} icon={<Factory size={13} />} />
          <TableRow label={`Imposto Predial (${propertyRate}%)`} value={Number(economyRpc.property_tax) || 0} icon={<Home size={13} />} />
          <TableRow label="Lucro Bruto (Edifícios)" value={grossProfit} icon={<Coins size={13} />} />
          <div className="mt-1 border-t border-[#1B2A44] pt-1">
            <TableRow label="Total de Receitas" value={totalTurnRevenue} isTotal moneyColor="text-primary" />
          </div>
        </Section>

        {/* DESPESAS BRUTAS */}
        <Section title="Despesas Brutas">
          <TableRow label="Manutenção de Infraestrutura" value={Number(economyRpc.building_maintenance) || 0} />
          <TableRow label="Manutenção Militar" value={Number(economyRpc.military_maintenance) || 0} />
          <div className="mt-1 border-t border-[#1B2A44] pt-1">
            <TableRow label="Total de Despesas" value={totalTurnExpenses} isTotal moneyColor="text-red-400" />
          </div>
        </Section>

        {/* COMÉRCIO EXTERIOR */}
        <Section title="Comércio Exterior">
          <TableRow label="Exportações" value={exportsValue} icon={<ArrowRightLeft size={13} />} />
          <TableRow label="Importações" value={importsValue} />
          <div className="mt-1 border-t border-[#1B2A44] pt-1">
            <TableRow
              label="Saldo Comercial"
              value={tradeBalance}
              isTotal
              moneyColor={tradeBalance >= 0 ? 'text-green-400' : 'text-red-400'}
            />
          </div>
        </Section>

        {/* RESULTADO LÍQUIDO */}
        <Section title="Resultado Líquido do Ciclo">
          <TableRow
            label="Dinheiro"
            value={netTurn}
            isTotal
            moneyColor={netTurn >= 0 ? 'text-green-400' : 'text-red-400'}
          />
        </Section>

        {/* UTILIZAÇÃO DE RECURSOS */}
        <Section title="Utilização de Recursos (por turno)">
          {Object.keys(RESOURCE_NAMES).map((key) => {
            const data = resources[key] || { prod: 0, cons: 0 }
            const prod = Number(data.prod) || 0
            const cons = Number(data.cons) || 0
            const balance = prod - cons
            const isPositive = balance >= 0

            return (
              <div
                key={key}
                className="flex items-center justify-between py-1.5 border-b border-[#1B2A44] last:border-0"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-white/70">
                  <span className="text-primary/70 shrink-0">{RESOURCE_ICONS[key] || <Box size={13} />}</span>
                  <span>{RESOURCE_NAMES[key]}</span>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-mono">
                  <span className="text-white/50">PROD: {formatNumber(prod)}</span>
                  <span className="text-white/25">/</span>
                  <span className="text-white/50">CONS: {formatNumber(cons)}</span>
                  <span className={`font-bold ${isPositive ? 'text-green-400' : 'text-red-400'}`}>
                    {isPositive ? '+' : ''}{formatNumber(balance)}
                  </span>
                </div>
              </div>
            )
          })}
        </Section>

      </div>
    </div>
  )
}

function MetricCard({
  label, value, valueColor, icon, iconBg,
}: {
  label: string
  value: string
  valueColor: string
  icon: React.ReactNode
  iconBg: string
}) {
  return (
    <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 shadow-lg flex items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="text-[9px] text-white/40 uppercase font-mono tracking-widest mb-0.5 truncate">
          {label}
        </p>
        <p className={`text-base font-bold font-mono ${valueColor} truncate`}>
          {value}
        </p>
      </div>
      <div className={`w-8 h-8 rounded-sm border flex items-center justify-center shrink-0 ${iconBg}`}>
        {icon}
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
        <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
        <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1">
          {title}
        </div>
      </div>
      <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg flex flex-col gap-0.5">
        {children}
      </div>
    </div>
  )
}

function TableRow({
  label, value, icon, isTotal = false, moneyColor = 'text-white',
}: {
  label: string
  value: number
  icon?: React.ReactNode
  isTotal?: boolean
  moneyColor?: string
}) {
  return (
    <div
      className={`flex items-center justify-between py-1.5 ${
        isTotal
          ? 'bg-[#101A2E] -mx-1.5 px-1.5 rounded-sm mt-0.5 border border-[#1B2A44]'
          : 'border-b border-[#1B2A44] last:border-0'
      }`}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        {icon && <span className="text-primary/70 shrink-0">{icon}</span>}
        <span className={`text-[11px] font-mono uppercase tracking-wider truncate ${isTotal ? 'text-white font-bold' : 'text-white/60'}`}>
          {label}
        </span>
      </div>
      <div className={`flex items-center gap-2 font-mono shrink-0 ${moneyColor}`}>
        <span className={isTotal ? 'font-bold text-[12px]' : 'text-[11px]'}>
          {formatMoney(Number(value) || 0)}
        </span>
      </div>
    </div>
  )
}

function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  )
}