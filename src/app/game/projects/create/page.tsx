'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client'; 
import { Image as ImageIcon, ArrowLeft, Save, Scale } from 'lucide-react';
import { useRouter } from 'next/navigation'; 

// Os 10 recursos reais do seu jogo
const RECURSOS = ['money', 'food', 'gold', 'iron', 'oil', 'wood', 'uranium', 'coal', 'steel', 'energy'];

// Os Eixos Ideológicos
const IDEOLOGY_AXES = [
  { key: 'structure', label: 'Estrutura', left: 'Unitário', right: 'Federal' },
  { key: 'representation', label: 'Representação', left: 'Autoritarismo', right: 'Democracia' },
  { key: 'power', label: 'Poder', left: 'Liberdade', right: 'Segurança' },
  { key: 'immigration', label: 'Imigração', left: 'Assimilação', right: 'Multicultural' },
  { key: 'diplomacy', label: 'Diplomacia', left: 'Pacifista', right: 'Militarista' },
  { key: 'intervention', label: 'Intervenção', left: 'Nacionalista', right: 'Imperialista' },
  { key: 'economy', label: 'Economia', left: 'Público', right: 'Privado' },
  { key: 'control', label: 'Controle', left: 'Planejamento', right: 'Livre Mercado' },
  { key: 'religion', label: 'Religião', left: 'Secular', right: 'Religioso' },
  { key: 'moral', label: 'Moral', left: 'Progressista', right: 'Conservador' },
  { key: 'technology', label: 'Tecnologia', left: 'Biologia', right: 'Tecnologia' },
];

export default function CreatePolicyPage() {
  const router = useRouter();
  
  const [userCountryId, setUserCountryId] = useState<number | null>(null);
  const [existingPolicies, setExistingPolicies] = useState<{ id: string, title: string }[]>([]);
  
  const [activeTab, setActiveTab] = useState<'costs' | 'results' | 'ideology'>('costs');
  const [loading, setLoading] = useState(false);
  
  // Info Básica
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState(''); // Banner
  const [context, setContext] = useState(''); // Card
  const [policyType, setPolicyType] = useState('governo');

  // Custos
  const [hasResourceCost, setHasResourceCost] = useState(false);
  const [resourceCosts, setResourceCosts] = useState<Record<string, number>>({});

  // Resultados (Vantagens)
  const [hasOneTimeResources, setHasOneTimeResources] = useState(false);
  const [oneTimeResources, setOneTimeResources] = useState<Record<string, number>>({});
  
  const [hasPerTurnResources, setHasPerTurnResources] = useState(false);
  const [perTurnResources, setPerTurnResources] = useState<Record<string, number>>({});
  
  const [hasIndicators, setHasIndicators] = useState(false);
  const [indicators, setIndicators] = useState({ 
    inflation: 0, idh: 0, pollution: 0, pop_growth: 0, diseases: 0 
  });
  
  const [cancelsPolicyId, setCancelsPolicyId] = useState('');

  // Perfil Ideológico (Inicializa todos em 0)
  const [ideologyShift, setIdeologyShift] = useState<Record<string, number>>(
    IDEOLOGY_AXES.reduce((acc, axis) => ({ ...acc, [axis.key]: 0 }), {})
  );

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: userData } = await supabase.from('users').select('country_id').eq('user_id', user.id).single();
        if (userData?.country_id) setUserCountryId(userData.country_id);
      }
      const { data: policiesData } = await supabase.from('policies').select('id, title').eq('status', 'active');
      if (policiesData) setExistingPolicies(policiesData);
    }
    init();
  }, []);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  async function handleSubmit() {
    if (!userCountryId) return alert('Você precisa assumir um país.');
    if (!title || !description || !context) return alert('Preencha título, descrição e contexto.');

    setLoading(true);

    try {
      let finalImageUrl = '';
      if (imageFile) {
        const fileExt = imageFile.name.split('.').pop();
        const fileName = `${userCountryId}-${Date.now()}.${fileExt}`;
        const { data: uploadData, error: uploadError } = await supabase.storage.from('newspapers').upload(fileName, imageFile);
        if (uploadError) throw new Error('Erro no upload da imagem.');
        const { data: urlData } = supabase.storage.from('newspapers').getPublicUrl(uploadData.path);
        finalImageUrl = urlData.publicUrl;
      }

      const effectsJson = {
        costs: { resources: hasResourceCost ? resourceCosts : {} },
        results: {
          one_time_resources: hasOneTimeResources ? oneTimeResources : {},
          per_turn_resources: hasPerTurnResources ? perTurnResources : {},
          indicators: hasIndicators ? indicators : null,
          cancels_policy_id: cancelsPolicyId || null,
        }
      };

      const { data, error } = await supabase.rpc('request_new_policy', {
        p_author_country_id: userCountryId,
        p_title: title,
        p_description: description, 
        p_context: context,
        p_image_url: finalImageUrl,
        p_cost_money: resourceCosts['money'] || 0,
        p_effects: effectsJson,
        p_type: policyType,
        p_ideology: ideologyShift // ✅ Enviando os eixos ideológicos
      });

      if (error) throw new Error(error.message);

      let isSuccess = false;
      let errorMessage = 'Erro desconhecido.';
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        if (data.success === true) isSuccess = true;
        else if (typeof data.error === 'string') errorMessage = data.error;
      }
      if (!isSuccess) throw new Error(errorMessage);

      alert('Política enviada para aprovação!');
      router.push('/game/projects'); 

    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0f18] text-slate-100 pb-12">
      
      {/* BANNER */}
      <div className="relative w-full h-72 bg-slate-800 border-b border-slate-700 group">
        {imagePreview ? (
          <img src={imagePreview} alt="Banner" className="w-full h-full object-cover opacity-60" />
        ) : (
          <div className="flex items-center justify-center h-full text-slate-600">
            <ImageIcon size={64} className="opacity-20" />
          </div>
        )}
        
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f18] to-transparent" />

        <div className="absolute top-4 right-4 z-20">
          <label className="cursor-pointer bg-slate-900/80 hover:bg-slate-900 text-white px-4 py-2 rounded-lg font-medium flex items-center gap-2 border border-slate-600 backdrop-blur-sm transition">
            Alterar Imagem <input type="file" accept="image/*" className="hidden" onChange={handleImageChange} />
          </label>
        </div>
      </div>

      {/* CONTAINER DO FORMULÁRIO */}
      <div className="max-w-4xl mx-auto px-4 -mt-24 relative z-10">
        <div className="bg-[#151526] rounded-2xl p-6 sm:p-8 shadow-2xl border border-slate-700">
          
          <button onClick={() => router.back()} className="flex items-center text-slate-400 hover:text-white mb-6 transition text-sm font-bold uppercase tracking-widest">
            <ArrowLeft size={16} className="mr-2" /> Voltar
          </button>

          <h1 className="text-2xl font-black mb-6 text-white uppercase tracking-wider">Solicitar Nova Política</h1>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Título da Política</label>
              <input type="text" value={title} onChange={e => setTitle(e.target.value)} className="w-full bg-[#0a0f18] border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-primary outline-none" placeholder="Ex: Eleições Livres" />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Descrição do Banner (Longa)</label>
              <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} className="w-full bg-[#0a0f18] border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-primary outline-none" placeholder="O país realiza eleições livres e democráticas..." />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Contexto do Card (Curto)</label>
              <input type="text" value={context} onChange={e => setContext(e.target.value)} className="w-full bg-[#0a0f18] border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-primary outline-none" placeholder="Democracia e liberdades civis." maxLength={100} />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Categoria</label>
              <select value={policyType} onChange={e => setPolicyType(e.target.value)} className="w-full bg-[#0a0f18] border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-primary outline-none">
                <option value="governo">Governo</option>
                <option value="sociedade">Sociedade</option>
                <option value="economia">Economia</option>
                <option value="lei_ordem">Lei e Ordem</option>
                <option value="internacional">Internacional</option>
              </select>
            </div>
          </div>

          {/* ABAS */}
          <div className="mt-8">
            <div className="flex border-b border-slate-700 overflow-x-auto custom-scrollbar">
              <button onClick={() => setActiveTab('costs')} className={`px-6 py-3 font-bold uppercase tracking-wider text-xs whitespace-nowrap transition-colors ${activeTab === 'costs' ? 'text-primary border-b-2 border-primary' : 'text-slate-400 hover:text-slate-200'}`}>Custos</button>
              <button onClick={() => setActiveTab('results')} className={`px-6 py-3 font-bold uppercase tracking-wider text-xs whitespace-nowrap transition-colors ${activeTab === 'results' ? 'text-primary border-b-2 border-primary' : 'text-slate-400 hover:text-slate-200'}`}>Resultados</button>
              <button onClick={() => setActiveTab('ideology')} className={`px-6 py-3 font-bold uppercase tracking-wider text-xs whitespace-nowrap transition-colors ${activeTab === 'ideology' ? 'text-primary border-b-2 border-primary' : 'text-slate-400 hover:text-slate-200'}`}>Perfil Ideológico</button>
            </div>

            <div className="py-6">
              
              {/* ABA CUSTOS */}
              {activeTab === 'costs' && (
                <div className="space-y-6">
                  <div className="bg-[#0a0f18] p-5 rounded-xl border border-slate-700">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input type="checkbox" checked={hasResourceCost} onChange={e => setHasResourceCost(e.target.checked)} className="w-5 h-5 accent-primary" />
                      <span className="font-bold text-sm text-white">Custo para Adquirir (Único)</span>
                    </label>
                    {hasResourceCost && (
                      <div className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-4">
                        {RECURSOS.map(res => (
                          <div key={res} className="flex flex-col">
                            <label className="text-[10px] text-slate-400 uppercase font-bold mb-1">{res}</label>
                            <input type="number" min="0" placeholder="0" onChange={e => setResourceCosts({...resourceCosts, [res]: Number(e.target.value)})} className="bg-[#151526] border border-slate-600 rounded p-2 text-white" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ABA RESULTADOS */}
              {activeTab === 'results' && (
                <div className="space-y-6">
                  <div className="bg-[#0a0f18] p-5 rounded-xl border border-slate-700">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input type="checkbox" checked={hasOneTimeResources} onChange={e => setHasOneTimeResources(e.target.checked)} className="w-5 h-5 accent-emerald-500" />
                      <span className="font-bold text-sm text-white">Ganho Único (Cai na conta na hora)</span>
                    </label>
                    {hasOneTimeResources && (
                      <div className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-4">
                        {RECURSOS.map(res => (
                          <div key={res} className="flex flex-col">
                            <label className="text-[10px] text-slate-400 uppercase font-bold mb-1">{res}</label>
                            <input type="number" placeholder="0" onChange={e => setOneTimeResources({...oneTimeResources, [res]: Number(e.target.value)})} className="bg-[#151526] border border-slate-600 rounded p-2 text-white" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-[#0a0f18] p-5 rounded-xl border border-slate-700">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input type="checkbox" checked={hasPerTurnResources} onChange={e => setHasPerTurnResources(e.target.checked)} className="w-5 h-5 accent-emerald-500" />
                      <span className="font-bold text-sm text-white">Ganho Por Turno (Quantidade Fixa)</span>
                    </label>
                    {hasPerTurnResources && (
                      <div className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-4">
                        {RECURSOS.map(res => (
                          <div key={res} className="flex flex-col">
                            <label className="text-[10px] text-slate-400 uppercase font-bold mb-1">{res}</label>
                            <input type="number" placeholder="0" onChange={e => setPerTurnResources({...perTurnResources, [res]: Number(e.target.value)})} className="bg-[#151526] border border-slate-600 rounded p-2 text-white" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-[#0a0f18] p-5 rounded-xl border border-slate-700">
                    <label className="flex items-center gap-3 cursor-pointer mb-4">
                      <input type="checkbox" checked={hasIndicators} onChange={e => setHasIndicators(e.target.checked)} className="w-5 h-5 accent-emerald-500" />
                      <span className="font-bold text-sm text-white">Altera Indicadores do País</span>
                    </label>
                    {hasIndicators && (
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                        <div>
                          <label className="text-[10px] text-slate-400 uppercase font-bold mb-1 block">Inflação</label>
                          <input type="number" step="0.1" onChange={e => setIndicators({...indicators, inflation: Number(e.target.value)})} className="w-full bg-[#151526] border border-slate-600 rounded p-2 text-white" />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 uppercase font-bold mb-1 block">IDH</label>
                          <input type="number" step="0.01" onChange={e => setIndicators({...indicators, idh: Number(e.target.value)})} className="w-full bg-[#151526] border border-slate-600 rounded p-2 text-white" />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 uppercase font-bold mb-1 block">Poluição</label>
                          <input type="number" onChange={e => setIndicators({...indicators, pollution: Number(e.target.value)})} className="w-full bg-[#151526] border border-slate-600 rounded p-2 text-white" />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 uppercase font-bold mb-1 block">Cresc. Pop.</label>
                          <input type="number" step="0.1" onChange={e => setIndicators({...indicators, pop_growth: Number(e.target.value)})} className="w-full bg-[#151526] border border-slate-600 rounded p-2 text-white" />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 uppercase font-bold mb-1 block">Doenças</label>
                          <input type="number" onChange={e => setIndicators({...indicators, diseases: Number(e.target.value)})} className="w-full bg-[#151526] border border-slate-600 rounded p-2 text-white" />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="bg-[#0a0f18] p-5 rounded-xl border border-slate-700">
                    <label className="block text-xs font-bold text-white mb-2 uppercase tracking-wider">Cancela outra Política (Opcional)</label>
                    <select value={cancelsPolicyId} onChange={e => setCancelsPolicyId(e.target.value)} className="w-full bg-[#151526] border border-slate-600 rounded p-2 text-white">
                      <option value="">Não cancelar nenhuma</option>
                      {existingPolicies.map(p => (
                        <option key={p.id} value={p.id}>{p.title}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* ABA IDEOLOGIA */}
              {activeTab === 'ideology' && (
                <div className="bg-[#0a0f18] p-5 rounded-xl border border-slate-700 space-y-6">
                  <div className="flex items-center gap-2 mb-2">
                    <Scale className="text-primary" size={20} />
                    {/* ✅ CORREÇÃO DO ERRO DE SINTAXE AQUI (Era </p>, agora é </h3>) */}
                    <h3 className="text-white font-bold text-sm">Influência Ideológica</h3>
                    <p className="text-slate-400 text-xs ml-2">(Valores de -100 a +100)</p>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {IDEOLOGY_AXES.map(axis => (
                      <div key={axis.key} className="bg-[#151526] p-4 rounded-lg border border-slate-700">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-[10px] font-bold text-blue-400 uppercase">{axis.left}</span>
                          <span className="text-xs font-bold text-white uppercase">{axis.label}</span>
                          <span className="text-[10px] font-bold text-red-400 uppercase">{axis.right}</span>
                        </div>
                        
                        <div className="flex items-center gap-4">
                          <input 
                            type="range" 
                            min="-100" 
                            max="100" 
                            value={ideologyShift[axis.key]} 
                            onChange={e => setIdeologyShift({ ...ideologyShift, [axis.key]: Number(e.target.value) })}
                            className="w-full accent-primary"
                          />
                          <input 
                            type="number" 
                            min="-100" 
                            max="100" 
                            value={ideologyShift[axis.key]} 
                            onChange={e => setIdeologyShift({ ...ideologyShift, [axis.key]: Number(e.target.value) })}
                            className="w-16 bg-[#0a0f18] border border-slate-600 rounded p-1 text-center text-white text-xs font-mono"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-700 flex justify-end">
            <button onClick={handleSubmit} disabled={loading} className="flex items-center gap-2 bg-primary hover:bg-primary-light text-white px-8 py-3 rounded-lg font-bold transition disabled:opacity-50 shadow-lg shadow-primary/20">
              {loading ? 'Enviando...' : <><Save size={20} /> Enviar para Aprovação</>}
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}