'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client'; 
import { Image as ImageIcon, ArrowLeft, Save } from 'lucide-react';
import { useRouter } from 'next/navigation'; 

const RECURSOS = ['money', 'food', 'gold', 'iron', 'oil', 'wood', 'uranium', 'coal', 'steel', 'energy'];

export default function CreatePolicyPage() {
  const router = useRouter();
  
  const [userCountryId, setUserCountryId] = useState<number | null>(null);
  const [edificios, setEdificios] = useState<{ type: string, name: string }[]>([]);

  const [activeTab, setActiveTab] = useState<'costs' | 'results'>('costs');
  const [loading, setLoading] = useState(false);
  
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [context, setContext] = useState('');

  const [hasResourceCost, setHasResourceCost] = useState(false);
  const [resourceCosts, setResourceCosts] = useState<Record<string, number>>({});
  const [hasBuildingCost, setHasBuildingCost] = useState(false);
  const [buildingCost, setBuildingCost] = useState<string>('');

  const [hasResourceResult, setHasResourceResult] = useState(false);
  const [resourceResults, setResourceResults] = useState<Record<string, number>>({});
  const [hasBuildingResult, setHasBuildingResult] = useState(false);
  const [buildingResultType, setBuildingResultType] = useState<'unique' | 'per_turn'>('unique');
  const [buildingResult, setBuildingResult] = useState<string>('');
  const [hasFactoryModifier, setHasFactoryModifier] = useState(false);
  const [factoryModifiers, setFactoryModifiers] = useState<Record<string, number>>({});

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: userData } = await supabase
          .from('users')
          .select('country_id')
          .eq('user_id', user.id)
          .single();
        if (userData?.country_id) setUserCountryId(userData.country_id);
      }

      const { data: buildingsData } = await supabase
        .from('building_catalog')
        .select('type, name');
      
      if (buildingsData) setEdificios(buildingsData);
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
    if (!userCountryId) {
      alert('Você precisa assumir um país antes de enviar uma política.');
      return;
    }

    if (!title || !description || !context) {
      alert('Por favor, preencha título, descrição e contexto.');
      return;
    }

    setLoading(true);

    try {
      let finalImageUrl = '';

      if (imageFile) {
        const fileExt = imageFile.name.split('.').pop();
        const fileName = `${userCountryId}-${Date.now()}.${fileExt}`;
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('newspapers') 
          .upload(fileName, imageFile);

        if (uploadError) throw new Error('Erro ao fazer upload da imagem.');
        if (!uploadData) throw new Error('Falha ao obter dados do upload.');

        const { data: urlData } = supabase.storage.from('newspapers').getPublicUrl(uploadData.path);
        finalImageUrl = urlData.publicUrl;
      }

      const effectsJson = {
        context: context,
        costs: {
          resources: hasResourceCost ? resourceCosts : {},
          building: hasBuildingCost && buildingCost ? buildingCost : null,
        },
        results: {
          resources: hasResourceResult ? resourceResults : {},
          building: hasBuildingResult && buildingResult ? { type: buildingResultType, name: buildingResult } : null,
          factory_bonuses: hasFactoryModifier ? factoryModifiers : {},
        }
      };

      const { data, error } = await supabase.rpc('request_new_policy', {
        p_author_country_id: userCountryId,
        p_title: title,
        p_description: description, 
        p_image_url: finalImageUrl,
        p_cost_money: resourceCosts['money'] || 0,
        p_effects: effectsJson
      });

      if (error) throw new Error(error.message);

      // --- TYPE GUARD CORRETO (SEM USAR any ou as) ---
      // O Supabase tipa o retorno da RPC como Json (que pode ser string, number, etc).
      // Aqui validamos em tempo de execução se o dado é o objeto que esperamos.
      let isSuccess = false;
      let errorMessage = 'Erro desconhecido ao processar a solicitação.';

      if (data && typeof data === 'object' && !Array.isArray(data)) {
        if (data.success === true) {
          isSuccess = true;
        } else if (typeof data.error === 'string') {
          errorMessage = data.error;
        }
      }

      if (!isSuccess) {
        throw new Error(errorMessage);
      }
      // ------------------------------------------------

      alert('Política enviada para aprovação com sucesso!');
      router.push('/game/projects'); 

    } catch (err: unknown) {
      // Tratamento de erro seguro sem usar any
      if (err instanceof Error) {
        alert(err.message);
      } else {
        alert('Ocorreu um erro inesperado.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 pb-12">
      <div className="relative w-full h-64 bg-slate-800 border-b border-slate-700 group">
        {imagePreview ? (
          <img src={imagePreview} alt="Banner" className="w-full h-full object-cover opacity-80" />
        ) : (
          <div className="flex items-center justify-center h-full text-slate-600">
            <ImageIcon size={48} />
          </div>
        )}
        
        <div className="absolute top-4 right-4">
          <label className="cursor-pointer bg-slate-900/80 hover:bg-slate-900 text-white px-4 py-2 rounded-lg font-medium flex items-center gap-2 border border-slate-600 backdrop-blur-sm transition">
            Alterar Foto
            <input type="file" accept="image/*" className="hidden" onChange={handleImageChange} />
          </label>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 -mt-16 relative z-10">
        <div className="bg-slate-800 rounded-xl p-8 shadow-2xl border border-slate-700">
          
          <button onClick={() => router.back()} className="flex items-center text-slate-400 hover:text-white mb-6 transition">
            <ArrowLeft size={18} className="mr-2" /> Voltar
          </button>

          <h1 className="text-2xl font-bold mb-6 text-white">Solicitar Nova Política</h1>

          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">Título da Política</label>
              <input type="text" value={title} onChange={e => setTitle(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Ex: Programa de Incentivo à Indústria" />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">Descrição Longa (O que é a política?)</label>
              <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Explique detalhadamente os objetivos desta política..." />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">Contexto (Texto que aparece no Card)</label>
              <input type="text" value={context} onChange={e => setContext(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Um resumo curto e direto do efeito." maxLength={150} />
            </div>
          </div>

          <div className="mt-8">
            <div className="flex border-b border-slate-700">
              <button onClick={() => setActiveTab('costs')} className={`px-6 py-3 font-semibold transition-colors ${activeTab === 'costs' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-slate-400 hover:text-slate-200'}`}>
                Custos
              </button>
              <button onClick={() => setActiveTab('results')} className={`px-6 py-3 font-semibold transition-colors ${activeTab === 'results' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-slate-400 hover:text-slate-200'}`}>
                Resultados
              </button>
            </div>

            <div className="py-6">
              {activeTab === 'costs' && (
                <div className="space-y-6">
                  <div className="bg-slate-900/50 p-4 rounded-lg border border-slate-700">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input type="checkbox" checked={hasResourceCost} onChange={e => setHasResourceCost(e.target.checked)} className="w-5 h-5 accent-blue-500" />
                      <span className="font-medium text-white">Custo em Recursos</span>
                    </label>
                    {hasResourceCost && (
                      <div className="mt-4 grid grid-cols-2 gap-4">
                        {RECURSOS.map(res => (
                          <div key={res} className="flex flex-col">
                            <label className="text-xs text-slate-400 uppercase mb-1">{res}</label>
                            <input type="number" min="0" placeholder="Qtd" onChange={e => setResourceCosts({...resourceCosts, [res]: Number(e.target.value)})} className="bg-slate-800 border border-slate-600 rounded p-2 text-white" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-900/50 p-4 rounded-lg border border-slate-700">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input type="checkbox" checked={hasBuildingCost} onChange={e => setHasBuildingCost(e.target.checked)} className="w-5 h-5 accent-blue-500" />
                      <span className="font-medium text-white">Requer Edifício Específico</span>
                    </label>
                    {hasBuildingCost && (
                      <div className="mt-4">
                        <select value={buildingCost} onChange={e => setBuildingCost(e.target.value)} className="w-full bg-slate-800 border border-slate-600 rounded p-2 text-white">
                          <option value="">Selecione o edifício necessário...</option>
                          {edificios.map(ed => <option key={ed.type} value={ed.type}>{ed.name}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'results' && (
                <div className="space-y-6">
                  <div className="bg-slate-900/50 p-4 rounded-lg border border-slate-700">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input type="checkbox" checked={hasResourceResult} onChange={e => setHasResourceResult(e.target.checked)} className="w-5 h-5 accent-emerald-500" />
                      <span className="font-medium text-white">Ganho de Recursos</span>
                    </label>
                    {hasResourceResult && (
                      <div className="mt-4 grid grid-cols-2 gap-4">
                        {RECURSOS.map(res => (
                          <div key={res} className="flex flex-col">
                            <label className="text-xs text-slate-400 uppercase mb-1">{res}</label>
                            <input type="number" placeholder="Qtd (+ ou -)" onChange={e => setResourceResults({...resourceResults, [res]: Number(e.target.value)})} className="bg-slate-800 border border-slate-600 rounded p-2 text-white" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-900/50 p-4 rounded-lg border border-slate-700">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input type="checkbox" checked={hasBuildingResult} onChange={e => setHasBuildingResult(e.target.checked)} className="w-5 h-5 accent-emerald-500" />
                      <span className="font-medium text-white">Ganho de Edifício</span>
                    </label>
                    {hasBuildingResult && (
                      <div className="mt-4 flex gap-4">
                        <select value={buildingResult} onChange={e => setBuildingResult(e.target.value)} className="flex-1 bg-slate-800 border border-slate-600 rounded p-2 text-white">
                          <option value="">Selecione o edifício...</option>
                          {edificios.map(ed => <option key={ed.type} value={ed.type}>{ed.name}</option>)}
                        </select>
                        <select value={buildingResultType} onChange={e => setBuildingResultType(e.target.value as 'unique'|'per_turn')} className="w-48 bg-slate-800 border border-slate-600 rounded p-2 text-white">
                          <option value="unique">Única vez</option>
                          <option value="per_turn">Por Turno</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-900/50 p-4 rounded-lg border border-slate-700">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input type="checkbox" checked={hasFactoryModifier} onChange={e => setHasFactoryModifier(e.target.checked)} className="w-5 h-5 accent-emerald-500" />
                      <span className="font-medium text-white">Vantagens/Desvantagens em Fábricas/Edifícios</span>
                    </label>
                    {hasFactoryModifier && (
                      <div className="mt-4 space-y-3">
                        {edificios.map(ed => (
                          <div key={ed.type} className="flex items-center gap-4">
                            <span className="w-32 text-sm text-slate-300">{ed.name}</span>
                            <input type="number" placeholder="Ex: 10 (para +10%) ou -5 (para -5%)" onChange={e => setFactoryModifiers({...factoryModifiers, [ed.type]: Number(e.target.value)})} className="flex-1 bg-slate-800 border border-slate-600 rounded p-2 text-white" />
                            <span className="text-slate-500 text-sm">%</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-700 flex justify-end">
            <button onClick={handleSubmit} disabled={loading} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-8 py-3 rounded-lg font-bold transition disabled:opacity-50 shadow-lg shadow-blue-900/50">
              {loading ? 'Enviando...' : <><Save size={20} /> Enviar para Aprovação</>}
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}