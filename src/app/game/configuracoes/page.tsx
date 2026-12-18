'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useConfiguracoes } from '@/hooks/useMenu'
import { useAuthStore } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import {
  Loader2, Upload, X, Plus, AlertTriangle, Palette,
  ChevronLeft, ChevronRight, Music, Shield, User,
  Landmark, Image as ImageIcon, Lock, Mail,
  CheckCircle, AlertCircle, Save
} from 'lucide-react'
import { ColorPickerModal } from '@/components/ColorPickerModal'

interface ExtendedCountryData {
  biography?: string | null
  anthem_name?: string | null
  anthem_audio_url?: string | null
  military_banner_url?: string | null
  color?: string | null
  motto?: string | null
  leader_name?: string | null
  leader_title?: string | null
  religion?: string | null
  language?: string | null
  state_structure?: string | null
}

type FeedbackState = { type: 'success' | 'error'; message: string } | null

export default function ConfiguracoesPage() {
  const router = useRouter()
  const { user, country } = useAuthStore()

  const { data, profile, loading, saving, saveCountry, saveProfile, abandonCountry } = useConfiguracoes()

  // ─── CAMPOS GERAIS ──────────────────────────────────────
  const [motto, setMotto] = useState('')
  const [leaderName, setLeaderName] = useState('')
  const [leaderTitle, setLeaderTitle] = useState('')
  const [religion, setReligion] = useState('')
  const [language, setLanguage] = useState('')
  const [stateStructure, setStructure] = useState('')
  const [feedback, setFeedback] = useState<FeedbackState>(null)

  const [pwNew, setPwNew] = useState('')
  const [pwMsg, setPwMsg] = useState<FeedbackState>(null)

  // ─── NOVOS CAMPOS ───────────────────────────────────────
  const [biography, setBiography] = useState('')

  // Hino
  const [anthemName, setAnthemName] = useState('')
  const [anthemAudio, setAnthemAudio] = useState('')
  const [uploadingAnthem, setUploadingAnthem] = useState(false)

  // Banners e Mídias
  const [flagUrl, setFlagUrl] = useState('')
  const [leaderUrl, setLeaderUrl] = useState('')
  const [militaryBanner, setMilitaryBanner] = useState('')
  const [bannerUrls, setBannerUrls] = useState<string[]>([])

  // Uploads de imagem
  const [uploadingFlag, setUploadingFlag] = useState(false)
  const [uploadingLeader, setUploadingLeader] = useState(false)
  const [uploadingBanner, setUploadingBanner] = useState(false)
  const [uploadingMilBanner, setUploadingMilBanner] = useState(false)

  // Refs
  const flagInputRef = useRef<HTMLInputElement>(null)
  const leaderInputRef = useRef<HTMLInputElement>(null)
  const bannerInputRef = useRef<HTMLInputElement>(null)
  const milBannerInputRef = useRef<HTMLInputElement>(null)
  const anthemInputRef = useRef<HTMLInputElement>(null)

  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [isColorModalOpen, setIsColorModalOpen] = useState(false)

  useEffect(() => {
    if (data) {
      const extData = data as unknown as ExtendedCountryData
      setMotto(extData.motto ?? '')
      setLeaderName(extData.leader_name ?? '')
      setLeaderTitle(extData.leader_title ?? 'Presidente')
      setReligion(extData.religion ?? '')
      setLanguage(extData.language ?? '')
      setStructure(extData.state_structure ?? '')
      setBiography(extData.biography ?? '')
      setAnthemName(extData.anthem_name ?? '')
      setAnthemAudio(extData.anthem_audio_url ?? '')
      setMilitaryBanner(extData.military_banner_url ?? '')
    }
    if (profile) {
      setFlagUrl(profile.flag_url ?? '')
      setLeaderUrl(profile.leader_url ?? '')
      setBannerUrls(profile.banner_urls ?? [])
    }
  }, [data, profile])

  // ─── UPLOAD GENÉRICO ────────────────────────────────────
  async function handleUpload(
    file: File,
    bucket: 'flags' | 'leaders' | 'banners' | 'media',
    onSuccess: (url: string) => void,
    setUploading: (val: boolean) => void,
  ) {
    if (!file || !country?.id) return
    setUploading(true)
    setFeedback(null)

    try {
      const fileExt = file.name.split('.').pop()
      const fileName = `${country.id}_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`

      const { error: uploadError } = await supabase.storage.from(bucket).upload(fileName, file, { upsert: true })
      if (uploadError) throw new Error(uploadError.message)

      const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(fileName)
      if (!urlData?.publicUrl) throw new Error('Erro ao obter URL pública')

      onSuccess(urlData.publicUrl)
      setFeedback({ type: 'success', message: 'Arquivo enviado com sucesso.' })
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: `Erro no upload: ${err instanceof Error ? err.message : 'desconhecido'}`,
      })
    } finally {
      setUploading(false)
    }
  }

  // ─── UPLOAD MÚLTIPLO ────────────────────────────────────
  async function handleMultiBannerUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (!files || files.length === 0 || !country?.id) return

    setUploadingBanner(true)
    const newUrls: string[] = []

    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const fileExt = file.name.split('.').pop()
      const fileName = `${country.id}_banner_${Date.now()}_${i}.${fileExt}`
      const { error } = await supabase.storage.from('banners').upload(fileName, file, { upsert: true })
      if (!error) {
        const { data: urlData } = supabase.storage.from('banners').getPublicUrl(fileName)
        if (urlData?.publicUrl) newUrls.push(urlData.publicUrl)
      }
    }

    setBannerUrls(prev => [...prev, ...newUrls])
    setUploadingBanner(false)
    if (e.target) e.target.value = ''
  }

  // ─── MOVER BANNER ───────────────────────────────────────
  const moveBanner = (index: number, direction: 'left' | 'right') => {
    const newArr = [...bannerUrls]
    if (direction === 'left' && index > 0) {
      [newArr[index - 1], newArr[index]] = [newArr[index], newArr[index - 1]]
    } else if (direction === 'right' && index < newArr.length - 1) {
      [newArr[index + 1], newArr[index]] = [newArr[index], newArr[index + 1]]
    }
    setBannerUrls(newArr)
  }

  // ─── SALVAR ─────────────────────────────────────────────
  async function handleSave() {
    setFeedback(null)
    const [r1, r2] = await Promise.all([
      saveCountry({
        motto,
        leader_name: leaderName,
        leader_title: leaderTitle,
        religion,
        language,
        state_structure: stateStructure,
        biography,
        anthem_name: anthemName,
        anthem_audio_url: anthemAudio,
        military_banner_url: militaryBanner,
      }),
      saveProfile({
        flag_url: flagUrl || null,
        leader_url: leaderUrl || null,
        banner_urls: bannerUrls,
      }),
    ])

    setFeedback({
      type: r1.success && r2.success ? 'success' : 'error',
      message: r1.success && r2.success ? 'Todas as alterações salvas.' : 'Erro ao salvar.',
    })
    router.refresh()
    setTimeout(() => setFeedback(null), 4000)
  }

  async function handleChangePassword() {
    setPwMsg(null)
    if (!pwNew || pwNew.length < 6) {
      setPwMsg({ type: 'error', message: 'Nova senha precisa ter ao menos 6 caracteres.' })
      return
    }
    const { error } = await supabase.auth.updateUser({ password: pwNew })
    setPwMsg(error
      ? { type: 'error', message: error.message }
      : { type: 'success', message: 'Senha alterada com sucesso.' })
    setPwNew('')
    setTimeout(() => setPwMsg(null), 4000)
  }

  async function handleDeleteCountry() {
    setDeleting(true)
    const res = await abandonCountry()
    if (res.success) {
      await supabase.auth.signOut()
      window.location.href = '/auth/login'
    } else {
      setFeedback({ type: 'error', message: res.error || 'Erro ao excluir o país.' })
      setDeleting(false)
    }
  }

  if (loading) return <Loading />

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* HEADER */}
        <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
          <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
          <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1">
            CONFIGURAÇÕES
          </div>
        </div>

        {/* FEEDBACK */}
        {feedback && (
          <div
            className={`flex items-start gap-2 rounded-sm border px-2.5 py-2 text-[11px] ${
              feedback.type === 'success'
                ? 'border-green-500/20 bg-green-500/10 text-green-400'
                : 'border-red-500/20 bg-red-500/10 text-red-400'
            }`}
          >
            {feedback.type === 'success'
              ? <CheckCircle size={14} className="shrink-0 mt-0.5" />
              : <AlertCircle size={14} className="shrink-0 mt-0.5" />}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* LÍDER */}
        <Section title="LÍDER" icon={<User size={13} className="text-primary" />}>
          <Field label="Nome do Líder">
            <input
              value={leaderName}
              onChange={e => setLeaderName(e.target.value)}
              className="input-field text-xs"
              placeholder="Nome do líder"
            />
          </Field>
          <Field label="Título">
            <input
              value={leaderTitle}
              onChange={e => setLeaderTitle(e.target.value)}
              className="input-field text-xs"
              placeholder="Ex: Presidente, Rei, etc."
            />
          </Field>
          <UploadField
            label="Foto do Líder"
            value={leaderUrl}
            onClear={() => setLeaderUrl('')}
            onUpload={() => leaderInputRef.current?.click()}
            uploading={uploadingLeader}
            inputRef={leaderInputRef}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) handleUpload(file, 'leaders', setLeaderUrl, setUploadingLeader)
            }}
          />
        </Section>

        {/* PAÍS */}
        <Section title="PAÍS" icon={<Landmark size={13} className="text-primary" />}>
          <Field label="Lema Nacional">
            <input
              value={motto}
              onChange={e => setMotto(e.target.value)}
              className="input-field text-xs"
              placeholder="Ex: Ordem e Progresso"
              maxLength={100}
            />
          </Field>

          <Field label="Biografia da Nação">
            <textarea
              value={biography}
              onChange={e => setBiography(e.target.value)}
              className="input-field text-xs min-h-[100px] resize-y"
              placeholder="Conte a história do seu país para o mundo..."
            />
          </Field>

          <UploadField
            label="Bandeira"
            value={flagUrl}
            onClear={() => setFlagUrl('')}
            onUpload={() => flagInputRef.current?.click()}
            uploading={uploadingFlag}
            inputRef={flagInputRef}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) handleUpload(file, 'flags', setFlagUrl, setUploadingFlag)
            }}
          />

          <Field label="Cor do Estado no Mapa">
            <div className="flex items-center gap-2">
              <div
                className="w-9 h-9 rounded-sm border border-[#1B2A44] shadow-inner flex-shrink-0"
                style={{ backgroundColor: data?.color || '#38bdf8' }}
              />
              <button
                onClick={() => setIsColorModalOpen(true)}
                className="flex-1 bg-[#101A2E] border border-[#1B2A44] hover:border-primary/50 hover:bg-white/5 rounded-sm py-2 px-3 text-white/80 text-[10px] font-bold font-mono uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5"
              >
                <Palette size={13} className="text-primary" /> Alterar Cor
              </button>
            </div>
          </Field>

          <Field label="Estrutura de Estado">
            <input
              value={stateStructure}
              onChange={e => setStructure(e.target.value)}
              className="input-field text-xs"
              placeholder="Ex: Democracia, Monarquia, etc."
            />
          </Field>
          <Field label="Religião Oficial">
            <input
              value={religion}
              onChange={e => setReligion(e.target.value)}
              className="input-field text-xs"
              placeholder="Ex: Cristianismo, Sem religião, etc."
            />
          </Field>
          <Field label="Idioma">
            <input
              value={language}
              onChange={e => setLanguage(e.target.value)}
              className="input-field text-xs"
              placeholder="Ex: Português, Inglês, etc."
            />
          </Field>
        </Section>

        {/* HINO NACIONAL (Moeda e Animal removidos) */}
        <Section title="HINO NACIONAL" icon={<Music size={13} className="text-primary" />}>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1">
              <Field label="Nome do Hino">
                <input
                  value={anthemName}
                  onChange={e => setAnthemName(e.target.value)}
                  className="input-field text-xs"
                  placeholder="Ex: Hino da Independência"
                />
              </Field>
            </div>
            <div className="sm:w-1/3">
              <UploadField
                label="Áudio do Hino"
                value={anthemAudio}
                onClear={() => setAnthemAudio('')}
                onUpload={() => anthemInputRef.current?.click()}
                uploading={uploadingAnthem}
                inputRef={anthemInputRef}
                icon={<Music size={13} className="text-primary" />}
                accept="audio/*"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleUpload(file, 'media', setAnthemAudio, setUploadingAnthem)
                }}
              />
            </div>
          </div>
        </Section>

        {/* BANNERS DO PAÍS */}
        <Section title="BANNERS DO PAÍS" icon={<ImageIcon size={13} className="text-primary" />}>
          <p className="text-white/50 text-[10px] font-mono uppercase tracking-widest">
            Selecione várias fotos de uma vez. Use as setas para reordenar.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {bannerUrls.map((imgUrl, i) => (
              <div key={i} className="relative aspect-video bg-[#101A2E] border border-[#1B2A44] rounded-sm overflow-hidden group">
                <img src={imgUrl} alt={`Banner ${i + 1}`} className="w-full h-full object-cover" />

                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between px-1.5">
                  <button
                    onClick={() => moveBanner(i, 'left')}
                    disabled={i === 0}
                    className="p-1 bg-white/20 hover:bg-primary rounded-sm text-white disabled:opacity-30 transition-colors"
                    aria-label="Mover para esquerda"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <button
                    onClick={() => setBannerUrls(prev => prev.filter((_, idx) => idx !== i))}
                    className="p-1 bg-red-500/80 hover:bg-red-500 rounded-sm text-white transition-colors"
                    aria-label="Remover"
                  >
                    <X size={13} />
                  </button>
                  <button
                    onClick={() => moveBanner(i, 'right')}
                    disabled={i === bannerUrls.length - 1}
                    className="p-1 bg-white/20 hover:bg-primary rounded-sm text-white disabled:opacity-30 transition-colors"
                    aria-label="Mover para direita"
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>

                <span className="absolute top-1 left-1 bg-black/80 text-[9px] font-bold text-white px-1.5 py-0.5 rounded-sm font-mono">
                  {i + 1}
                </span>
              </div>
            ))}

            <div
              onClick={() => !uploadingBanner && bannerInputRef.current?.click()}
              className="relative aspect-video bg-[#0B1220] border border-[#1B2A44] border-dashed rounded-sm flex flex-col items-center justify-center cursor-pointer hover:border-primary/50 hover:bg-[#101A2E] transition-colors"
            >
              {uploadingBanner ? (
                <Loader2 className="animate-spin text-primary" size={20} />
              ) : (
                <>
                  <Plus className="text-white/40 mb-1" size={20} />
                  <span className="text-[9px] font-bold font-mono tracking-widest text-white/40 uppercase">
                    Adicionar Fotos
                  </span>
                </>
              )}
            </div>
          </div>

          <input
            ref={bannerInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleMultiBannerUpload}
          />
        </Section>

        {/* BANNER MILITAR */}
        <Section title="BANNER MILITAR" icon={<Shield size={13} className="text-primary" />}>
          <p className="text-white/50 text-[10px] font-mono uppercase tracking-widest">
            Imagem que aparecerá no topo da página do Exército.
          </p>
          <UploadField
            label="Banner do Exército"
            value={militaryBanner}
            onClear={() => setMilitaryBanner('')}
            onUpload={() => milBannerInputRef.current?.click()}
            uploading={uploadingMilBanner}
            inputRef={milBannerInputRef}
            icon={<Shield size={13} className="text-primary" />}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) handleUpload(file, 'banners', setMilitaryBanner, setUploadingMilBanner)
            }}
          />
        </Section>

        {/* SALVAR */}
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full bg-primary hover:bg-primary-dark disabled:opacity-50 text-[#05202E] font-black font-mono uppercase tracking-wider py-2.5 rounded-sm transition-colors shadow-[0_0_12px_rgba(56,189,248,0.25)] text-[11px] flex items-center justify-center gap-1.5"
        >
          {saving
            ? <><Loader2 size={14} className="animate-spin" /> Salvando...</>
            : <><Save size={14} /> Salvar Todas as Alterações</>}
        </button>

        {/* SENHA */}
        <Section title="ALTERAR SENHA" icon={<Lock size={13} className="text-primary" />}>
          <Field label="Nova Senha">
            <input
              type="password"
              value={pwNew}
              onChange={e => setPwNew(e.target.value)}
              className="input-field text-xs"
              placeholder="Mínimo 6 caracteres"
            />
          </Field>

          {pwMsg && (
            <div
              className={`flex items-start gap-2 rounded-sm border px-2.5 py-2 text-[11px] ${
                pwMsg.type === 'success'
                  ? 'border-green-500/20 bg-green-500/10 text-green-400'
                  : 'border-red-500/20 bg-red-500/10 text-red-400'
              }`}
            >
              {pwMsg.type === 'success'
                ? <CheckCircle size={14} className="shrink-0 mt-0.5" />
                : <AlertCircle size={14} className="shrink-0 mt-0.5" />}
              <span>{pwMsg.message}</span>
            </div>
          )}

          <button
            onClick={handleChangePassword}
            className="w-full bg-[#101A2E] border border-[#1B2A44] hover:border-primary/50 hover:bg-white/5 text-white font-bold font-mono uppercase tracking-wider py-2 rounded-sm transition-colors text-[10px]"
          >
            Alterar Senha
          </button>
        </Section>

        {/* CONTA */}
        <Section title="CONTA" icon={<Mail size={13} className="text-primary" />}>
          <div className="flex justify-between items-center">
            <span className="text-white/50 text-[10px] font-mono uppercase tracking-widest">Email</span>
            <span className="text-white/80 text-[11px] font-mono">{user?.email}</span>
          </div>
        </Section>

        {/* ZONA DE PERIGO */}
        <Section title="ZONA DE PERIGO" icon={<AlertTriangle size={13} className="text-red-400" />}>
          <p className="text-white/60 text-[10px] font-mono leading-relaxed">
            Ao excluir seu país, todos os seus edifícios, economia, leis e histórico serão apagados permanentemente.
          </p>
          <button
            onClick={() => setShowDeleteModal(true)}
            className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 font-bold font-mono uppercase tracking-wider py-2 rounded-sm transition-colors flex items-center justify-center gap-1.5 text-[10px]"
          >
            <AlertTriangle size={13} /> Excluir País e Sair
          </button>
        </Section>

      </div>

      {/* MODAL DELETE */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-4 max-w-sm w-full text-center shadow-2xl relative">
            <div className="w-10 h-10 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="text-red-400" size={20} />
            </div>
            <h3 className="text-white font-bold text-[11px] mb-1.5 uppercase tracking-wider">
              Tem certeza absoluta?
            </h3>
            <p className="text-white/60 text-[10px] font-mono mb-4 leading-relaxed">
              Essa ação não pode ser desfeita. Você perderá todo o progresso.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setShowDeleteModal(false)}
                disabled={deleting}
                className="flex-1 bg-[#101A2E] border border-[#1B2A44] hover:border-primary/50 hover:bg-white/5 text-white font-bold font-mono uppercase tracking-wider py-2 rounded-sm text-[10px] transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleDeleteCountry}
                disabled={deleting}
                className="flex-1 bg-red-600 hover:bg-red-500 text-white font-bold font-mono uppercase tracking-wider py-2 rounded-sm text-[10px] transition-colors disabled:opacity-50"
              >
                {deleting ? 'Excluindo...' : 'Sim, Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ColorPickerModal
        isOpen={isColorModalOpen}
        onClose={() => {
          setIsColorModalOpen(false)
          router.refresh()
        }}
        currentColor={data?.color || null}
      />
    </div>
  )
}

// ─── AUXILIARES ──────────────────────────────────────────
function Section({
  title, icon, children,
}: {
  title: string
  icon?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
        <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
        <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1 flex items-center gap-1.5">
          {icon}
          {title}
        </div>
      </div>
      <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg flex flex-col gap-2">
        {children}
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 w-full">
      <label className="text-white/50 text-[10px] font-bold font-mono uppercase tracking-widest">
        {label}
      </label>
      {children}
    </div>
  )
}

function UploadField({
  label, value, onClear, onUpload, uploading, inputRef, onChange, icon, accept = 'image/*',
}: {
  label: string
  value: string
  onClear: () => void
  onUpload: () => void
  uploading: boolean
  inputRef: React.RefObject<HTMLInputElement>
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  icon?: React.ReactNode
  accept?: string
}) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <button
          onClick={onUpload}
          disabled={uploading}
          className="flex-1 bg-[#101A2E] border border-[#1B2A44] hover:border-primary/50 hover:bg-white/5 rounded-sm py-2 px-3 text-white/80 text-[10px] font-bold font-mono uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          {uploading
            ? <Loader2 className="animate-spin" size={13} />
            : (icon || <Upload size={13} className="text-primary" />)}
          {uploading ? 'Enviando...' : 'Fazer Upload'}
        </button>

        <input ref={inputRef} type="file" accept={accept} className="hidden" onChange={onChange} />

        {value && (
          <div className="relative w-10 h-10 rounded-sm overflow-hidden border border-[#1B2A44] flex-shrink-0 bg-[#101A2E] flex items-center justify-center">
            {accept.includes('image') ? (
              <img src={value} alt={label} className="w-full h-full object-cover" />
            ) : (
              <Music size={16} className="text-primary" />
            )}
            <button
              onClick={onClear}
              className="absolute top-0 right-0 bg-black/60 hover:bg-red-600 text-white rounded-sm p-0.5 transition-colors"
              aria-label="Remover"
            >
              <X size={10} />
            </button>
          </div>
        )}
      </div>
    </Field>
  )
}

function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  )
}