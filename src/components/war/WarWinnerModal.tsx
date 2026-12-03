'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Trophy, Crown, Map, Flag, Crosshair, Landmark, X, Loader2 } from 'lucide-react'

export function WarWinnerModal({ war, onClose, onRefresh }: { war: any, onClose: () => void, onRefresh: () => void }) {
  const [activeTab, setActiveTab] = useState<'annex' | 'independent' | 'loot' | 'impose'>('annex')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Estados dos formulários
  const [newName, setNewName] = useState('')
  const [newFlag, setNewFlag] = useState('🏴')
  const [lootResource, setLootResource] = useState('money')
  const [imposeName, setImposeName] = useState('')
  const [imposeRegime, setImposeRegime] = useState('')
  const [callElections, setCallElections] = useState(false)

  async function handleAction(rpcName: string, params: any) {
    setLoading(true)
    setError('')
    
    const { data, error: rpcError } = await supabase.rpc(rpcName, { p_war_id: war.id, ...params })
    
    if (rpcError || !data?.success) {
      setError(rpcError?.message || data?.error || 'Erro ao processar ação.')
      setLoading(false)
    } else {
      alert(data.message)
      onRefresh()
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#1a1a2e] border border-yellow-500/30 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl shadow-yellow-500/10">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-yellow-900/40 to-black p-6 border-b border-yellow-500/20 text-center relative">
          <button onClick={onClose} className="absolute top-4 right-4 text-white/40 hover:text-white transition">
            <X size={20} />
          </button>
          <Trophy size={48} className="text-yellow-400 mx-auto mb-2 drop-shadow-[0_0_15px_rgba(250,204,21,0.5)]" />
          <h2 className="text-2xl font-black text-white uppercase tracking-widest">Vitória!</h2>
          <p className="text-yellow-200/60 text-sm mt-1">Você venceu a guerra. Escolha o destino da nação derrotada.</p>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-white/10 bg-black/40">
          <button onClick={() => setActiveTab('annex')} className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 ${activeTab === 'annex' ? 'text-yellow-400 border-b-2 border-yellow-400' : 'text-white/40 hover:text-white'}`}>
            <Map size={16} /> Anexar
          </button>
          <button onClick={() => setActiveTab('independent')} className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 ${activeTab === 'independent' ? 'text-yellow-400 border-b-2 border-yellow-400' : 'text-white/40 hover:text-white'}`}>
            <Flag size={16} /> Independência
          </button>
          <button onClick={() => setActiveTab('loot')} className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 ${activeTab === 'loot' ? 'text-yellow-400 border-b-2 border-yellow-400' : 'text-white/40 hover:text-white'}`}>
            <Crosshair size={16} /> Saquear
          </button>
          <button onClick={() => setActiveTab('impose')} className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 ${activeTab === 'impose' ? 'text-yellow-400 border-b-2 border-yellow-400' : 'text-white/40 hover:text-white'}`}>
            <Landmark size={16} /> Impor
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {error && <div className="mb-4 bg-red-500/20 text-red-400 text-sm p-3 rounded-lg border border-red-500/30">{error}</div>}

          {activeTab === 'annex' && (
            <div className="text-center space-y-4">
              <p className="text-white/70 text-sm">A região conquistada passará a pertencer ao seu país. Todos os edifícios e terrenos continuarão funcionando, mas produzirão para você.</p>
              <button onClick={() => handleAction('finalize_war_annex', {})} disabled={loading} className="w-full bg-yellow-600 hover:bg-yellow-500 text-black font-black py-3 rounded-xl transition-colors">
                {loading ? <Loader2 className="animate-spin mx-auto" /> : 'CONFIRMAR ANEXAÇÃO'}
              </button>
            </div>
          )}

          {activeTab === 'independent' && (
            <div className="space-y-4">
              <p className="text-white/70 text-sm text-center mb-4">A região se tornará um novo país NPC independente.</p>
              <div>
                <label className="text-xs text-white/50 uppercase font-bold mb-1 block">Nome do Novo País</label>
                <input type="text" value={newName} onChange={e => setNewName(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-lg p-3 text-white" placeholder="Ex: República de Atacama" />
              </div>
              <div>
                <label className="text-xs text-white/50 uppercase font-bold mb-1 block">Emoji da Bandeira</label>
                <input type="text" value={newFlag} onChange={e => setNewFlag(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-lg p-3 text-white" placeholder="🏴" />
              </div>
              <button onClick={() => handleAction('finalize_war_independence', { p_new_name: newName, p_flag_emoji: newFlag })} disabled={loading || !newName} className="w-full bg-yellow-600 hover:bg-yellow-500 text-black font-black py-3 rounded-xl transition-colors mt-2">
                {loading ? <Loader2 className="animate-spin mx-auto" /> : 'CRIAR NAÇÃO INDEPENDENTE'}
              </button>
            </div>
          )}

          {activeTab === 'loot' && (
            <div className="space-y-4 text-center">
              <p className="text-white/70 text-sm mb-4">Você levará 10% de todo o estoque atual do país derrotado do recurso escolhido.</p>
              <select value={lootResource} onChange={e => setLootResource(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-lg p-3 text-white mb-2">
                <option value="money">Dinheiro</option>
                <option value="food">Comida</option>
                <option value="gold">Ouro</option>
                <option value="iron">Ferro</option>
                <option value="oil">Petróleo</option>
                <option value="wood">Madeira</option>
                <option value="steel">Aço</option>
              </select>
              <button onClick={() => handleAction('finalize_war_loot', { p_resource: lootResource })} disabled={loading} className="w-full bg-yellow-600 hover:bg-yellow-500 text-black font-black py-3 rounded-xl transition-colors">
                {loading ? <Loader2 className="animate-spin mx-auto" /> : 'SAQUEAR 10%'}
              </button>
            </div>
          )}

          {activeTab === 'impose' && (
            <div className="space-y-4">
              <p className="text-white/70 text-sm text-center mb-4">Force mudanças políticas na nação derrotada.</p>
              
              <div>
                <label className="text-xs text-white/50 uppercase font-bold mb-1 block">Novo Nome (Opcional)</label>
                <input type="text" value={imposeName} onChange={e => setImposeName(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-lg p-3 text-white" placeholder="Deixe em branco para não mudar" />
              </div>

              <div>
                <label className="text-xs text-white/50 uppercase font-bold mb-1 block">Novo Regime (Opcional)</label>
                <select value={imposeRegime} onChange={e => setImposeRegime(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-lg p-3 text-white">
                  <option value="">Não alterar</option>
                  <option value="Democracia">Democracia</option>
                  <option value="Autoritário">Autoritário</option>
                  <option value="Monarquia">Monarquia</option>
                </select>
              </div>

              <label className="flex items-center gap-3 cursor-pointer p-3 bg-white/5 rounded-lg border border-white/10">
                <input type="checkbox" checked={callElections} onChange={e => setCallElections(e.target.checked)} className="w-5 h-5 accent-yellow-500" />
                <span className="text-sm text-white font-bold">Convocar Novas Eleições</span>
              </label>

              <button onClick={() => handleAction('finalize_war_impose', { p_new_name: imposeName, p_new_regime: imposeRegime, p_call_elections: callElections })} disabled={loading} className="w-full bg-yellow-600 hover:bg-yellow-500 text-black font-black py-3 rounded-xl transition-colors mt-2">
                {loading ? <Loader2 className="animate-spin mx-auto" /> : 'IMPOR MUDANÇAS'}
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  )
}