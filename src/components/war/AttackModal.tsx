'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import { X, ShieldAlert, Loader2, Sword } from 'lucide-react';

interface AttackModalProps {
  warId: string;
  countryId: number;
  originRegionId: string;
  targetRegionId: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function AttackModal({ warId, countryId, originRegionId, targetRegionId, onClose, onSuccess }: AttackModalProps) {
  const [catalog, setCatalog] = useState<any[]>([]);
  const [military, setMilitary] = useState<any>(null);
  const [xpMultiplier, setXpMultiplier] = useState(1);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Mapeamento do type do banco para a coluna da tabela military
  const militaryMap: Record<string, string> = {
    infantry: 'soldiers', tank: 'tanks', artillery: 'artillery', bomber: 'aircraft',
    helicopter: 'helicopters', drone: 'drones', missile: 'missiles', 
    nuclear_warhead: 'warheads', destroyer: 'ships', submarine: 'submarines'
  };

  useEffect(() => {
    async function loadData() {
      // 1. Busca Catálogo
      const { data: catData } = await supabase.from('equipment_catalog').select('*');
      if (catData) setCatalog(catData);

      // 2. Busca Militar do País
      const { data: milData } = await supabase.from('military').select('*').eq('country_id', countryId).single();
      if (milData) setMilitary(milData);

      // 3. Busca XP do País
      const { data: xpData } = await supabase.from('combat_xp').select('experience').eq('country_id', countryId).maybeSingle();
      const xp = xpData?.experience || 0;
      
      // Calcula o multiplicador localmente para a prévia
      let mult = 1.0;
      if (xp >= 55000) mult = 1.9;
      else if (xp >= 40000) mult = 1.8;
      else if (xp >= 30000) mult = 1.7;
      else if (xp >= 22000) mult = 1.6;
      else if (xp >= 15000) mult = 1.5;
      else if (xp >= 10000) mult = 1.4;
      else if (xp >= 6000) mult = 1.3;
      else if (xp >= 3000) mult = 1.2;
      else if (xp >= 1000) mult = 1.1;
      
      setXpMultiplier(mult);
      setLoading(false);
    }
    loadData();
  }, [countryId]);

  const handleQtyChange = (type: string, val: string) => {
    const qty = parseInt(val) || 0;
    setQuantities(prev => ({ ...prev, [type]: qty }));
  };

  // --- CÁLCULOS DA PRÉVIA ---
  let totalDamage = 0;
  let totalCostMoney = 0;
  let totalCostOil = 0;
  let totalCostFood = 0;
  let totalSoldiersSent = 0;

  catalog.forEach(item => {
    const qty = quantities[item.type] || 0;
    if (qty > 0) {
      totalDamage += (qty * item.damage) * xpMultiplier;
      totalCostMoney += qty * (item.cost_money || 0);
      totalCostOil += qty * (item.cost_oil || 0);
      totalCostFood += qty * (item.cost_food || 0);
      if (item.type === 'infantry') totalSoldiersSent += qty;
    }
  });

  async function handleSubmit() {
    setSubmitting(true);
    setError('');

    // Formata o JSON para enviar ao banco
    const itemsPayload = Object.entries(quantities)
      .filter(([_, qty]) => qty > 0)
      .map(([type, quantity]) => ({ unit_type: type, quantity }));

    if (itemsPayload.length === 0) {
      setError('Selecione pelo menos uma unidade para atacar.');
      setSubmitting(false);
      return;
    }

    const { data, error: rpcError } = await supabase.rpc('submit_war_attack', {
      p_war_id: warId,
      p_country_id: countryId,
      p_origin_region_id: originRegionId,
      p_target_region_id: targetRegionId,
      p_items: itemsPayload
    });

    // ✅ CORREÇÃO: Tipando a resposta da RPC para o TypeScript parar de reclamar
    const result = data as { success: boolean; error?: string; damage?: number } | null;

    if (rpcError) {
      setError(rpcError.message);
    } else if (!result || !result.success) {
      setError(result?.error || 'Erro desconhecido ao enviar ataque.');
    } else {
      onSuccess();
      onClose();
    }
    
    setSubmitting(false);
  }

  if (loading) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-2xl flex flex-col shadow-2xl">
        
        {/* Header */}
        <div className="flex justify-between items-center p-4 border-b border-slate-700">
          <h2 className="text-white font-bold text-xl flex items-center gap-2">
            <Sword className="text-red-500" /> Enviar Ataque
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Corpo do Modal */}
        <div className="p-6 overflow-y-auto max-h-[70vh] custom-scrollbar">
          {error && (
            <div className="mb-4 bg-red-900/50 border border-red-700 text-red-200 p-3 rounded-lg text-sm flex items-center gap-2">
              <ShieldAlert size={16} /> {error}
            </div>
          )}

          <div className="mb-4 bg-yellow-900/20 border border-yellow-700/50 p-3 rounded-lg text-yellow-200 text-sm">
            ⚡ Multiplicador de Dano (XP): <strong className="text-yellow-400">{xpMultiplier}x</strong>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {catalog.map(item => {
              const stock = military ? military[militaryMap[item.type]] || 0 : 0;
              if (stock <= 0) return null; // Só mostra se tiver no estoque

              return (
                <div key={item.type} className="flex items-center justify-between bg-slate-800 p-3 rounded-lg border border-slate-700">
                  <div>
                    <p className="text-white font-bold">{item.name}</p>
                    <p className="text-slate-400 text-xs">
                      Estoque: {stock} | Dano base: {item.damage}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <input 
                      type="number" 
                      min={0} 
                      max={stock}
                      value={quantities[item.type] || ''}
                      onChange={(e) => handleQtyChange(item.type, e.target.value)}
                      className="w-24 bg-slate-900 border border-slate-600 text-white text-center rounded p-2 focus:ring-2 focus:ring-red-500 outline-none"
                      placeholder="0"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Resumo e Botão */}
        <div className="p-6 border-t border-slate-700 bg-slate-800/50 rounded-b-xl">
          <div className="grid grid-cols-2 gap-4 mb-6 text-sm">
            <div>
              <p className="text-slate-400">Dano Estimado:</p>
              <p className="text-red-400 font-bold text-lg">{Math.round(totalDamage).toLocaleString()}</p>
            </div>
            <div>
              <p className="text-slate-400">Baixas de Soldados:</p>
              <p className="text-white font-bold text-lg">{totalSoldiersSent}</p>
            </div>
            <div>
              <p className="text-slate-400">Custo ($ / Petróleo / Comida):</p>
              <p className="text-yellow-400 font-bold">
                ${totalCostMoney.toLocaleString()} / {totalCostOil} / {totalCostFood}
              </p>
            </div>
          </div>

          <button 
            onClick={handleSubmit}
            disabled={submitting || totalDamage === 0}
            className="w-full bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            {submitting ? <Loader2 className="animate-spin" size={20} /> : 'Confirmar Ataque'}
          </button>
        </div>

      </div>
    </div>
  );
}