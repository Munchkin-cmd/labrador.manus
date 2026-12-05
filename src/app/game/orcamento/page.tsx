'use client'

import { useEco } from '@/hooks/useEco'
import { formatMoney, formatNumber } from '@/utils/format'
import { 
  Coins, Wheat, Pickaxe, Factory, Droplet, Zap, ArrowRightLeft, 
  Users, TrendingUp, AlertTriangle, Trees, Droplets, Box, Home, UserPlus
} from 'lucide-react'

const RESOURCE_ICONS: Record<string, React.ReactNode> = {
  food: <Wheat size={16} />, gold: <Coins size={16} />, iron: <Pickaxe size={16} />,
  oil: <Droplet size={16} />, wood: <Trees size={16} />, uranium: <Zap size={16} />,
  coal: <Factory size={16} />, steel: <Box size={16} />, water: <Droplets size={16} />,
  concrete: <Box size={16} />, energy: <Zap size={16} />,
}

const RESOURCE_NAMES: Record<string, string> = {
  food: 'Comida', gold: 'Ouro', iron: 'Ferro', oil: 'Petróleo', wood: 'Madeira',
  uranium: 'Urânio', coal: 'Carvão', steel: 'Aço', water: 'Água', concrete: 'Concreto', energy: 'Energia'
}

export default function OrcamentoPage() {
  const { economy, buildings, economyRpc, loading, error } = useEco()

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <AlertTriangle size={48} className="text-red-400 mb-4" />
        <p className="text-white/80 font-bold mb-2 uppercase tracking-widest">Erro no Banco de Dados</p>
        <p className="text-red-400 font-mono text-sm max-w-lg mb-4">{error}</p>
        <button onClick={() => window.location.reload()} className="px-6 py-2 bg-primary hover:bg-primary-light rounded-lg text-white font-bold transition">
          Recarregar Página
        </button>
      </div>
    )
  }

  if (loading || !economy || !economyRpc) return <Loading />

  // ─── 1. DADOS FINANCEIROS ──
  const taxRevenue = economyRpc.gross_revenue || 0
  
  const grossProfit = (buildings || [])
    .filter(b => b.is_built && b.is_active)
    .reduce((acc, b) => acc + (Number((b.building_catalog as any)?.profit_money || 0) * Number(b.quantity || 0)), 0)

  const totalTurnRevenue = taxRevenue + grossProfit
  const totalTurnExpenses = economyRpc.expenses || 0
  const netTurn = totalTurnRevenue - totalTurnExpenses
  
  const exports = Number(economy.exports || 0)
  const imports = Number(economy.imports || 0)
  const tradeBalance = exports - imports

  const inflation = economyRpc.inflation || 0
  const idh = Number((economy as any).idh || 0)
  const popGrowth = Number((economy as any).population_growth || 0)
  
  const incomeRate = economyRpc.income_rate || 0
  const manufacturingRate = economyRpc.manufacturing_rate || 0
  const propertyRate = economyRpc.property_rate || 0

  // ✅ RECURSOS (PROD VS CONS)
  const resources = economyRpc.resources_balance || {}

  return (
    <div className="flex flex-col gap-6 pb-10 min-h-screen w-full max-w-4xl mx-auto px-4 sm:px-6 pt-68">
      
      <div className="flex items-center gap-2 mb-2 pl-1">
        <div className="w-1 h-4 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)]" />
        <p className="text-xs font-bold tracking-widest text-white uppercase font-mono">Orçamento</p>
      </div>

      {/* 4 CARDS NO TOPO */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-surface-card border border-surface-border rounded-lg p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-[10px] text-white/40 uppercase font-mono tracking-widest mb-1">IDH</p>
            <p className="text-xl font-bold font-mono text-blue-400">{idh.toFixed(3)}</p>
          </div>
          <div className="p-2 bg-blue-500/10 rounded-lg"><TrendingUp size={20} className="text-blue-400" /></div>
        </div>
        
        <div className="bg-surface-card border border-surface-border rounded-lg p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-[10px] text-white/40 uppercase font-mono tracking-widest mb-1">População</p>
            <p className="text-xl font-bold font-mono text-purple-400">{formatNumber(economyRpc.total_population)}</p>
          </div>
          <div className="p-2 bg-purple-500/10 rounded-lg"><Users size={20} className="text-purple-400" /></div>
        </div>

        <div className="bg-surface-card border border-surface-border rounded-lg p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-[10px] text-white/40 uppercase font-mono tracking-widest mb-1">Cresc. Populacional</p>
            <p className="text-xl font-bold font-mono text-green-400">+{popGrowth.toFixed(1)}%</p>
          </div>
          <div className="p-2 bg-green-500/10 rounded-lg"><UserPlus size={20} className="text-green-400" /></div>
        </div>

        <div className="bg-surface-card border border-surface-border rounded-lg p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-[10px] text-white/40 uppercase font-mono tracking-widest mb-1">Inflação do Ciclo</p>
            <p className={`text-xl font-bold font-mono ${inflation > 10 ? 'text-red-400' : 'text-yellow-400'}`}>
              {inflation.toFixed(1)}%
            </p>
          </div>
          <div className={`p-2 rounded-lg ${inflation > 10 ? 'bg-red-500/10' : 'bg-yellow-500/10'}`}>
            <AlertTriangle size={20} className={inflation > 10 ? 'text-red-400' : 'text-yellow-400'} />
          </div>
        </div>
      </div>

      {/* RECEITAS */}
      <Section title="Receitas Brutas" color="bg-blue-500">
        <TableRow label={`Imposto de Renda (${incomeRate}%)`} value={economyRpc.income_tax} icon={<Users size={16} />} />
        <TableRow label={`Imposto Manufatureiro (${manufacturingRate}%)`} value={economyRpc.manufacturing_tax} icon={<Factory size={16} />} />
        <TableRow label={`Imposto Predial (${propertyRate}%)`} value={economyRpc.property_tax} icon={<Home size={16} />} />
        <TableRow label="Lucro Bruto (Edifícios)" value={grossProfit} icon={<Coins size={16} />} />
        <div className="mt-2 border-t border-surface-border pt-2">
          <TableRow label="Total de Receitas" value={totalTurnRevenue} isTotal />
        </div>
      </Section>

      {/* DESPESAS */}
      <Section title="Despesas Brutas" color="bg-red-500">
        <TableRow label="Manutenção de Infraestrutura" value={economyRpc.building_maintenance} />
        <TableRow label="Manutenção Militar" value={economyRpc.military_maintenance} />
        <div className="mt-2 border-t border-surface-border pt-2">
          <TableRow label="Total de Despesas" value={totalTurnExpenses} isTotal />
        </div>
      </Section>

      {/* COMÉRCIO EXTERIOR */}
      <Section title="Comércio Exterior" color="bg-indigo-500">
        <TableRow label="Exportações" value={exports} icon={<ArrowRightLeft size={16} />} />
        <TableRow label="Importações" value={imports} />
        <div className="mt-2 border-t border-surface-border pt-2">
          <TableRow label="Saldo Comercial" value={tradeBalance} isTotal moneyColor={tradeBalance >= 0 ? 'text-green-400' : 'text-red-400'} />
        </div>
      </Section>

      {/* RESULTADO */}
      <Section title="Resultado Líquido do Ciclo" color="bg-green-500">
        <TableRow label="Dinheiro" value={netTurn} isTotal moneyColor={netTurn >= 0 ? 'text-green-400' : 'text-red-400'} />
      </Section>

      {/* ✅ UTILIZAÇÃO DE RECURSOS (Ficou só aqui no Orçamento, como deve ser) */}
      <Section title="Utilização de Recursos (por turno)" color="bg-purple-500">
        {Object.keys(RESOURCE_NAMES).map((key) => {
          const data = resources[key] || { prod: 0, cons: 0 }
          const balance = (data.prod || 0) - (data.cons || 0)
          const isPositive = balance >= 0

          return (
            <div key={key} className="flex items-center justify-between py-2 border-b border-surface-border last:border-0">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-white/70">
                <span className="text-primary/60">{RESOURCE_ICONS[key] || <Box size={16} />}</span>
                <span>{RESOURCE_NAMES[key]}</span>
              </div>
              <div className="flex items-center gap-4 text-[10px] font-mono">
                <span className="text-white/50">PROD: {formatNumber(data.prod || 0)}</span>
                <span className="text-white/30">/</span>
                <span className="text-white/50">CONS: {formatNumber(data.cons || 0)}</span>
                <span className={`font-bold ${isPositive ? 'text-green-400' : 'text-red-400'}`}>
                  {isPositive ? '+' : ''}{formatNumber(balance)}
                </span>
              </div>
            </div>
          )
        })}
      </Section>

    </div>
  )
}

function Section({ title, children, color }: { title: string; children: React.ReactNode; color?: string }) {
  return (
    <div className="rounded-lg border border-surface-border overflow-hidden bg-surface-card shadow-lg">
      <div className="px-4 py-3 bg-surface-input border-b border-surface-border flex items-center gap-2">
        <div className={`w-1.5 h-3 rounded-full ${color || 'bg-primary'}`} />
        <p className="text-white font-bold text-xs font-mono uppercase tracking-widest">{title}</p>
      </div>
      <div className="p-4 flex flex-col gap-1">{children}</div>
    </div>
  )
}

function TableRow({ label, value, icon, isTotal = false, moneyColor = 'text-white' }: { label: string; value: number; icon?: React.ReactNode; isTotal?: boolean; moneyColor?: string }) {
  return (
    <div className={`flex items-center justify-between py-2 ${isTotal ? 'bg-surface-input -mx-2 px-2 rounded-md mt-1 border border-surface-border' : 'border-b border-surface-border last:border-0'}`}>
      <div className="flex items-center gap-2">
        {icon && <span className="text-primary/60">{icon}</span>}
        <span className={`text-[11px] font-mono uppercase tracking-wider ${isTotal ? 'text-white font-bold' : 'text-white/60'}`}>
          {label}
        </span>
      </div>
      <div className={`flex items-center gap-4 text-xs font-mono ${moneyColor}`}>
        <span className={isTotal ? 'font-bold text-sm' : ''}>{formatMoney(value)}</span>
      </div>
    </div>
  )
}

function Loading() {
  return <div className="flex items-center justify-center min-h-[60vh]"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
}