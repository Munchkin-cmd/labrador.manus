'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Trophy, Map, Coins, X, Loader2 } from 'lucide-react'

export function WarWinnerModal({ war, onClose, onRefresh }: { war: any, onClose: () => void, onRefresh: () => void }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Função para Anexar Região (Atacante venceu)
  async function handleAnnex() {
    setLoading(true)
    setError('')
    
    const { data, error: rpcError } = await supabase.rpc('finalize_war_annex', { p_war_id: war.id })
    
    // Type Guard para o TypeScript não reclamar do 'data'
    const result = data as { success: boolean; message?: string; error?: string } | null
    
    if (rpcError || !result?.success) {
      setError(rpcError?.message || result?.error || 'Erro ao processar anexação.')
      setLoading(false)
    } else {
      alert(result.message || 'Região anexada com sucesso!')
      onRefresh()
      onClose()
    }
  }

  // Função para Cobrar Indenização (Defensor venceu)
  async function handleIndemnity() {
    setLoading(true)
    setError('')
    
    const { data, error: rpcError } = await supabase.rpc('finalize_war_indemnity', { p_war_id: war.id })
    
    // Type Guard
    const result = data as { success: boolean; message?: string; error?: string } | null
    
    if (rpcError || !result?.success) {
      setError(rpcError?.message || result?.error || 'Erro ao cobrar indenização.')
      setLoading(false)
    } else {
      alert(result.message || 'Indenização cobrada com sucesso!')
      onRefresh()
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#1a1a2e] border border-yellow-500/30 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl shadow-yellow-500/10">
        
        {/* Header */}
        <div className="bg-gradient-to-b from-yellow-900/40 to-black p-6 border-b border-yellow-500/20 text-center relative">
          <button onClick={onClose} className="absolute top-4 right-4 text-white/40 hover:text-white transition">
            <X size={20} />
          </button>
          <Trophy size={48} className="text-yellow-400 mx-auto mb-2 drop-shadow-[0_0_15px_rgba(250,204,21,0.5)]" />
          <h2 className="text-2xl font-black text-white uppercase tracking-widest">Vitória!</h2>
          <p className="text-yellow-200/60 text-sm mt-1">
            {war.winner_side === 'attacker' ? 'Você dominou o campo de batalha.' : 'Você defendeu seu território com sucesso.'}
          </p>
        </div>

        {/* Content */}
        <div className="p-6">
          {error && (
            <div className="mb-4 bg-red-500/20 text-red-400 text-sm p-3 rounded-lg border border-red-500/30">
              {error}
            </div>
          )}

          {/* Se o atacante ganhou -> Anexar */}
          {war.winner_side === 'attacker' && (
            <div className="text-center space-y-4">
              <div className="bg-black/40 border border-white/10 rounded-xl p-4 mb-2">
                <p className="text-xs text-white/50 uppercase tracking-widest mb-2">Região Conquistada</p>
                <p className="text-xl font-bold text-white flex items-center justify-center gap-2">
                  <Map className="text-emerald-400" size={20} />
                  {war.defender_region?.name || 'Região Alvo'}
                </p>
                <p className="text-[11px] text-white/40 mt-2">Os edifícios e terrenos serão transferidos para o seu controle.</p>
              </div>
              
              <button onClick={handleAnnex} disabled={loading} className="w-full bg-yellow-600 hover:bg-yellow-500 disabled:opacity-50 text-black font-black py-3 rounded-xl transition-colors flex items-center justify-center gap-2">
                {loading ? <Loader2 className="animate-spin" size={20} /> : <><Map size={20} /> CONFIRMAR ANEXAÇÃO</>}
              </button>
            </div>
          )}

          {/* Se o defensor ganhou -> Cobrar Indenização */}
          {war.winner_side === 'defender' && (
            <div className="text-center space-y-4">
              <div className="bg-black/40 border border-white/10 rounded-xl p-4 mb-2">
                <p className="text-xs text-white/50 uppercase tracking-widest mb-2">Recompensa de Guerra</p>
                <p className="text-xl font-bold text-white flex items-center justify-center gap-2">
                  <Coins className="text-yellow-400" size={20} />
                  Indenização de 30%
                </p>
                <p className="text-[11px] text-white/40 mt-2">Cobre 30% do dinheiro total do país invasor.</p>
              </div>
              
              <button onClick={handleIndemnity} disabled={loading} className="w-full bg-yellow-600 hover:bg-yellow-500 disabled:opacity-50 text-black font-black py-3 rounded-xl transition-colors flex items-center justify-center gap-2">
                {loading ? <Loader2 className="animate-spin" size={20} /> : <><Coins size={20} /> COBRAR INDENIZAÇÃO</>}
              </button>
            </div>
          )}

        </div>

      </div>
    </div>
  )
}