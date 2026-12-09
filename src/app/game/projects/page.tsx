'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client'; 
import { ShieldCheck, ShieldAlert, Plus, Clock } from 'lucide-react'; 
import { useRouter } from 'next/navigation';
import { Database } from '@/lib/database';

type Policy = Database['public']['Tables']['policies']['Row'];

type RpcResponse = { success: boolean; error?: string };
function isRpcSuccess(data: unknown): data is RpcResponse {
  if (typeof data !== 'object' || data === null) return false;
  if (!('success' in data)) return false;
  return typeof data.success === 'boolean';
}

export default function ProjectsPage() {
  const router = useRouter();
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [myActivePolicies, setMyActivePolicies] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [message, setMessage] = useState({ text: '', type: '' });
  
  const [userCountryId, setUserCountryId] = useState<number | null>(null);

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (user) {
        const { data: userData } = await supabase
          .from('users')
          .select('country_id')
          .eq('user_id', user.id)
          .single();
          
        if (userData?.country_id) {
          setUserCountryId(userData.country_id);
          fetchData(userData.country_id);
        } else {
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    }
    init();
  }, []);

  async function fetchData(countryId: number) {
    setLoading(true);
    
    // 1. Busca políticas Ativas OU Pendentes que foram criadas por este país
    const { data: allPolicies } = await supabase
      .from('policies')
      .select('*')
      .or(`status.eq.active,and(status.eq.pending,author_country_id.eq.${countryId})`)
      .order('created_at', { ascending: false });

    // 2. Busca as políticas que o país já comprou
    const { data: activePolicies } = await supabase
      .from('country_active_policies')
      .select('policy_id')
      .eq('country_id', countryId)
      .is('revoked_at', null);

    if (allPolicies) setPolicies(allPolicies);
    
    if (activePolicies) {
      const validIds = activePolicies
        .map(p => p.policy_id)
        .filter((id): id is string => id !== null);
        
      setMyActivePolicies(validIds);
    }
    
    setLoading(false);
  }

  async function handleBuy(policyId: string) {
    if (!userCountryId) return;
    setProcessingId(policyId);
    setMessage({ text: '', type: '' });

    const { data, error } = await supabase.rpc('buy_policy', {
      p_country_id: userCountryId,
      p_policy_id: policyId
    });

    if (error || !isRpcSuccess(data) || !data.success) {
      const errorMsg = isRpcSuccess(data) && data.error ? data.error : 'Erro ao comprar política.';
      setMessage({ text: errorMsg, type: 'error' });
    } else {
      setMessage({ text: 'Política adotada com sucesso!', type: 'success' });
      await fetchData(userCountryId);
    }
    setProcessingId(null);
  }

  async function handleDeactivate(policyId: string) {
    if (!userCountryId) return;
    setProcessingId(policyId);
    setMessage({ text: '', type: '' });

    const { data, error } = await supabase.rpc('deactivate_policy', {
      p_country_id: userCountryId,
      p_policy_id: policyId
    });

    if (error || !isRpcSuccess(data) || !data.success) {
      const errorMsg = isRpcSuccess(data) && data.error ? data.error : 'Erro ao desativar política.';
      setMessage({ text: errorMsg, type: 'error' });
    } else {
      setMessage({ text: 'Política desativada.', type: 'success' });
      await fetchData(userCountryId);
    }
    setProcessingId(null);
  }

  if (loading) return <div className="flex justify-center items-center h-screen text-white">Carregando projetos...</div>;
  if (!userCountryId) return <div className="flex justify-center items-center h-screen text-white">Você precisa assumir um país para ver os projetos.</div>;

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 p-8">
      <div className="max-w-7xl mx-auto">
        
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-white">Projetos Disponíveis</h1>
            <p className="text-slate-400 mt-1">Adquira políticas para moldar o futuro do seu país.</p>
          </div>
          
          <button 
            onClick={() => router.push('/game/projects/create')} 
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-lg font-semibold transition-colors"
          >
            <Plus size={20} />
            Solicitar Nova Política
          </button>
        </div>

        {message.text && (
          <div className={`p-4 mb-6 rounded-lg ${message.type === 'error' ? 'bg-red-900/50 text-red-200 border border-red-700' : 'bg-emerald-900/50 text-emerald-200 border border-emerald-700'}`}>
            {message.text}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {policies.map((policy) => {
            const isActive = myActivePolicies.includes(policy.id);
            const isPending = policy.status === 'pending';
            const isProcessing = processingId === policy.id;

            return (
              <div key={policy.id} className={`bg-slate-800 rounded-xl overflow-hidden border flex flex-col shadow-lg transition-transform hover:-translate-y-1 ${isPending ? 'border-yellow-500/50' : 'border-slate-700'}`}>
                
                <div className="h-48 w-full bg-slate-700 relative">
                  {policy.image_url ? (
                    <img src={policy.image_url} alt={policy.title || 'Imagem'} className="w-full h-full object-cover" />
                  ) : (
                    <div className="flex items-center justify-center h-full text-slate-500">Sem Imagem</div>
                  )}
                  
                  {isActive && (
                    <div className="absolute top-3 right-3 bg-emerald-500 text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1">
                      <ShieldCheck size={14} /> Ativa
                    </div>
                  )}

                  {isPending && (
                    <div className="absolute top-3 right-3 bg-yellow-500 text-black text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1">
                      <Clock size={14} /> Em Análise
                    </div>
                  )}
                </div>

                <div className="p-5 flex flex-col flex-grow">
                  <h3 className="text-xl font-bold text-white mb-2">{policy.title || 'Sem título'}</h3>
                  <p className="text-slate-400 text-sm flex-grow line-clamp-3">
                    {policy.context || policy.description || 'Sem contexto definido.'}
                  </p>
                  
                  <div className="mt-4 flex items-center justify-between border-t border-slate-700 pt-4">
                    <span className="text-slate-300 text-sm">Custo:</span>
                    <span className="text-yellow-400 font-bold text-lg">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(policy.cost_money || 0)}
                    </span>
                  </div>

                  <div className="mt-4">
                    {isPending ? (
                      <button
                        disabled
                        className="w-full flex items-center justify-center gap-2 bg-yellow-600/20 text-yellow-500 border border-yellow-600/30 py-2.5 rounded-lg font-semibold cursor-not-allowed"
                      >
                        <Clock size={18} />
                        Aguardando Aprovação
                      </button>
                    ) : isActive ? (
                      <button
                        onClick={() => handleDeactivate(policy.id)}
                        disabled={isProcessing}
                        className="w-full flex items-center justify-center gap-2 bg-red-600/20 hover:bg-red-600/40 text-red-400 border border-red-600/50 py-2.5 rounded-lg font-semibold transition-colors disabled:opacity-50"
                      >
                        <ShieldAlert size={18} />
                        {isProcessing ? 'Desativando...' : 'Desativar Política'}
                      </button>
                    ) : (
                      <button
                        onClick={() => handleBuy(policy.id)}
                        disabled={isProcessing}
                        className="w-full bg-blue-600 hover:bg-blue-500 text-white py-2.5 rounded-lg font-semibold transition-colors disabled:opacity-50"
                      >
                        {isProcessing ? 'Processando...' : 'Adotar Política'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {policies.length === 0 && (
          <div className="text-center text-slate-500 mt-20">Nenhuma política disponível no momento.</div>
        )}
      </div>
    </div>
  );
}