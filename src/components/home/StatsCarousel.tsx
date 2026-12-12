'use client'

import { WorldStats } from '@/hooks/useWorldStats'
import { formatMoney, formatNumber, formatPopulation } from '@/utils/format'

// ── World Stats ─────────────────────────────────────────────
interface WorldProps { stats: WorldStats }

export function WorldStatsCarousel({ stats }: WorldProps) {
  // ✅ Dados unificados em uma única lista
  const statsList = [
    { label: 'Países',      value: formatNumber(stats.total_countries) },
    { label: 'Ativos',      value: formatNumber(stats.active_countries) },
    { label: 'Edifícios',   value: formatNumber(stats.total_buildings) },
    { label: 'Dinheiro',    value: formatMoney(stats.total_money) },
    { label: 'População',   value: formatPopulation(stats.total_population) },
  ]

  return (
    <div className="px-1">
      {/* Label Superior */}
      <div className="flex items-center gap-2 mb-2 pl-1">
        <div className="w-1 h-3 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)] shrink-0" />
        <p className="text-[10px] font-bold tracking-widest text-white uppercase font-mono">
          ESTATÍSTICAS MUNDIAIS
        </p>
      </div>

      {/* Container Fixo (Sem carrossel) */}
      <div className="bg-surface-card border border-surface-border rounded-lg p-4 shadow-lg hover:border-primary/30 transition-colors">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
          {statsList.map((stat) => (
            <div key={stat.label} className="flex flex-col items-center justify-center text-center w-full">
              <span className="text-sm font-black font-mono tracking-tight text-yellow-400 drop-shadow-md">
                {stat.value}
              </span>
              <span className="text-white/40 text-[9px] font-bold font-mono uppercase tracking-widest mt-1">
                {stat.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}