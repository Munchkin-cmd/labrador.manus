'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import { CATEGORIES } from '@/hooks/useFeed'
import type { Database } from '@/lib/database'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkBreaks from 'remark-breaks'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import LinkPreview from '@/components/LinkPreview'
import {
  ArrowLeft, Eye, Send, Bold, Italic, Underline,
  List, ListOrdered, Link as LinkIcon,
  X, Loader2, Palette, Paperclip, Image as ImageIcon,
  Video, Music, FileText, CheckCircle, AlertCircle
} from 'lucide-react'

const sanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...(defaultSchema?.attributes || {}),
    span: [...(defaultSchema?.attributes?.span || []), 'className', 'style'],
    u: [],
    b: [],
    i: [],
    a: [...(defaultSchema?.attributes?.a || []), 'target', 'rel', 'href', 'className'],
    img: [...(defaultSchema?.attributes?.img || []), 'src', 'alt', 'className', 'width', 'height'],
    video: [...(defaultSchema?.attributes?.video || []), 'src', 'controls', 'className', 'width', 'height'],
    audio: [...(defaultSchema?.attributes?.audio || []), 'src', 'controls', 'className'],
    source: [...(defaultSchema?.attributes?.source || []), 'src', 'type'],
  },
  tagNames: [...(defaultSchema?.tagNames || []), 'u', 'span', 'img', 'video', 'audio', 'source', 'b', 'i'],
}

type ArticleInsert = Database['public']['Tables']['articles']['Insert']

export default function NovoArtigoPage() {
  const router = useRouter()
  const { country } = useAuthStore()
  const [loading, setLoading] = useState(false)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [form, setForm] = useState({
    category: CATEGORIES[0] || 'Geral',
    title: '',
    content: '',
  })

  const [showClipsMenu, setShowClipsMenu] = useState(false)
  const [uploadingMedia, setUploadingMedia] = useState(false)
  const [uploadingType, setUploadingType] = useState<'image' | 'video' | 'audio' | 'file' | null>(null)

  const textColorOptions = [
    { name: 'Branco', class: 'text-white' },
    { name: 'Cinza', class: 'text-gray-300' },
    { name: 'Vermelho', class: 'text-red-400' },
    { name: 'Verde', class: 'text-emerald-400' },
    { name: 'Azul', class: 'text-primary' },
    { name: 'Amarelo', class: 'text-yellow-400' },
    { name: 'Roxo', class: 'text-purple-400' },
    { name: 'Rosa', class: 'text-pink-400' },
  ]

  // ─── FUNÇÕES DO EDITOR ──────────────────────────────────
  function insertText(prefix = '', suffix = '') {
    const textarea = textareaRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const text = textarea.value
    const selected = text.substring(start, end)
    let newText = ''
    let cursorPos = 0

    if (selected) {
      newText = text.substring(0, start) + prefix + selected + suffix + text.substring(end)
      cursorPos = start + prefix.length + selected.length + suffix.length
    } else {
      newText = text.substring(0, start) + prefix + suffix + text.substring(end)
      cursorPos = start + prefix.length
    }
    setForm(prev => ({ ...prev, content: newText }))
    setTimeout(() => {
      textarea.focus()
      textarea.selectionStart = cursorPos
      textarea.selectionEnd = cursorPos
    }, 10)
  }

  const insertBold = () => insertText('<b>', '</b>')
  const insertItalic = () => insertText('<i>', '</i>')
  const insertUnderline = () => insertText('<u>', '</u>')
  const insertQuote = () => insertText('> ', '')
  const insertLink = () => insertText('[Texto do link](', ')')
  const applyColor = (colorClass: string) => insertText(`<span class="${colorClass}">`, '</span>')

  function insertHeading() {
    const textarea = textareaRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const text = textarea.value
    const lineStart = text.lastIndexOf('\n', start - 1) + 1
    const lineEnd = text.indexOf('\n', start) === -1 ? text.length : text.indexOf('\n', start)
    const currentLine = text.substring(lineStart, lineEnd)
    const newLine = currentLine.startsWith('## ') ? currentLine.substring(3) : '## ' + currentLine
    const newText = text.substring(0, lineStart) + newLine + text.substring(lineEnd)
    setForm(prev => ({ ...prev, content: newText }))
    setTimeout(() => {
      textarea.focus()
      textarea.selectionStart = textarea.selectionEnd = lineStart + newLine.length
    }, 10)
  }

  function insertList() {
    const textarea = textareaRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const text = textarea.value
    const lineStart = text.lastIndexOf('\n', start - 1) + 1
    const currentLine = text.substring(lineStart, start)
    const newLine = currentLine.trim().startsWith('- ') ? currentLine : `- ${currentLine}`
    const newText = text.substring(0, lineStart) + '\n' + newLine + text.substring(start)
    setForm(prev => ({ ...prev, content: newText }))
    setTimeout(() => { textarea.focus() }, 10)
  }

  function insertNumberedList() {
    const textarea = textareaRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const text = textarea.value
    const lineStart = text.lastIndexOf('\n', start - 1) + 1
    const currentLine = text.substring(lineStart, start)
    const newLine = currentLine.trim().match(/^\d+\. /) ? currentLine : `1. ${currentLine}`
    const newText = text.substring(0, lineStart) + '\n' + newLine + text.substring(start)
    setForm(prev => ({ ...prev, content: newText }))
    setTimeout(() => { textarea.focus() }, 10)
  }

  // ─── UPLOAD E INSERÇÃO NO CURSOR ──────────────────────────────
  function openFileSelector(accept: string, type: 'image' | 'video' | 'audio' | 'file') {
    if (fileInputRef.current) {
      fileInputRef.current.accept = accept
      fileInputRef.current.click()
    }
    setUploadingType(type)
    setShowClipsMenu(false)
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !uploadingType) return

    setUploadingMedia(true)
    setError('')

    try {
      const fileExt = file.name.split('.').pop()
      const fileName = `article_${Date.now()}_${Math.random().toString(36).substring(2)}.${fileExt}`
      const filePath = `articles/${fileName}`

      const { error: uploadError } = await supabase.storage
        .from('media')
        .upload(filePath, file, { cacheControl: '3600', upsert: false })

      if (uploadError) throw uploadError

      const { data: urlData } = supabase.storage.from('media').getPublicUrl(filePath)
      const publicUrl = urlData.publicUrl

      let htmlTag = ''
      if (uploadingType === 'image') {
        htmlTag = `\n<img src="${publicUrl}" alt="Imagem" class="rounded-sm max-w-full my-4 border border-[#1B2A44]" />\n`
      } else if (uploadingType === 'video') {
        htmlTag = `\n<video src="${publicUrl}" controls class="rounded-sm max-w-full my-4 border border-[#1B2A44]"></video>\n`
      } else if (uploadingType === 'audio') {
        htmlTag = `\n<audio src="${publicUrl}" controls class="w-full my-4"></audio>\n`
      } else {
        htmlTag = `\n<a href="${publicUrl}" target="_blank" class="text-primary underline my-4 inline-block font-bold">Baixar Arquivo Anexado</a>\n`
      }

      insertText(htmlTag, '')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao fazer upload da mídia.')
    } finally {
      setUploadingMedia(false)
      setUploadingType(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // ─── PUBLICAÇÃO ──────────────────────────────────
  async function handlePublish() {
    if (!country?.id) return setError('Você precisa estar logado.')
    if (!form.title.trim()) return setError('Digite o título.')
    if (!form.content.trim()) return setError('Digite o conteúdo.')

    setLoading(true)
    setError('')
    setSuccess('')

    try {
      const payload: ArticleInsert = {
        country_id: country.id,
        title: form.title,
        content: form.content,
        category: form.category,
        image_url: null,
        video_url: null,
        audio_url: null,
        file_url: null,
        media_type: null,
        likes: 0,
        dislikes: 0,
      }

      const { error: dbError } = await supabase.from('articles').insert(payload)
      if (dbError) throw dbError

      setSuccess('Artigo publicado com sucesso.')
      setTimeout(() => router.push('/game/feed'), 2000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* HEADER PADRONIZADO */}
        <div className="flex items-center gap-2">
          <Link
            href="/game/feed"
            className="text-white/50 hover:text-white bg-[#101A2E] hover:bg-white/10 border border-[#1B2A44] p-1.5 rounded-sm transition-colors"
            aria-label="Voltar"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="flex items-center gap-1.5">
            <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
            <h1 className="text-[11px] font-bold text-white uppercase tracking-widest">Novo Artigo</h1>
          </div>
        </div>

        {/* FORM CARD */}
        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg flex flex-col gap-3">

          {/* CATEGORIA */}
          <div>
            <label className="text-[10px] font-mono uppercase tracking-widest text-white/50 block mb-1">
              Categoria
            </label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full bg-[#101A2E] border border-[#1B2A44] text-white text-xs px-2.5 py-2 rounded-sm focus:outline-none focus:border-primary transition-colors"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* TÍTULO */}
          <div>
            <label className="text-[10px] font-mono uppercase tracking-widest text-white/50 block mb-1">
              Título
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Título"
              className="w-full bg-[#101A2E] border border-[#1B2A44] text-white text-xs px-2.5 py-2 rounded-sm focus:outline-none focus:border-primary transition-colors placeholder:text-white/30"
            />
          </div>

          {/* COR DO TEXTO */}
          <div>
            <label className="text-[10px] font-mono uppercase tracking-widest text-white/50 mb-1 flex items-center gap-1.5">
              <Palette size={12} className="text-primary" /> Cor do Texto
            </label>
            <div className="flex flex-wrap gap-1.5">
              {textColorOptions.map((opt) => (
                <button
                  key={opt.class}
                  type="button"
                  onClick={() => applyColor(opt.class)}
                  className="px-2 py-1 rounded-sm bg-[#101A2E] border border-[#1B2A44] hover:border-primary/40 hover:bg-white/5 text-[10px] font-bold uppercase tracking-wider transition-colors"
                >
                  <span className={opt.class}>{opt.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* CONTEÚDO */}
          <div>
            <label className="text-[10px] font-mono uppercase tracking-widest text-white/50 block mb-1">
              Conteúdo (insira mídias onde quiser)
            </label>

            {/* TOOLBAR */}
            <div className="flex flex-wrap items-center gap-1 mb-1.5 bg-[#101A2E] border border-[#1B2A44] rounded-sm p-1.5 relative">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={insertBold}
                className="p-1.5 rounded-sm hover:bg-white/10 text-white/60 hover:text-primary transition-colors"
                title="Negrito"
              >
                <Bold size={15} />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={insertItalic}
                className="p-1.5 rounded-sm hover:bg-white/10 text-white/60 hover:text-primary transition-colors"
                title="Itálico"
              >
                <Italic size={15} />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={insertUnderline}
                className="p-1.5 rounded-sm hover:bg-white/10 text-white/60 hover:text-primary transition-colors"
                title="Sublinhado"
              >
                <Underline size={15} />
              </button>

              <div className="w-px h-4 bg-[#1B2A44] mx-1" />

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={insertHeading}
                className="p-1.5 rounded-sm hover:bg-white/10 text-white/60 hover:text-primary transition-colors text-[11px] font-black"
                title="Título"
              >
                H
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={insertQuote}
                className="p-1.5 rounded-sm hover:bg-white/10 text-white/60 hover:text-primary transition-colors"
                title="Citação"
              >
                <FileText size={15} />
              </button>

              <div className="w-px h-4 bg-[#1B2A44] mx-1" />

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={insertList}
                className="p-1.5 rounded-sm hover:bg-white/10 text-white/60 hover:text-primary transition-colors"
                title="Lista"
              >
                <List size={15} />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={insertNumberedList}
                className="p-1.5 rounded-sm hover:bg-white/10 text-white/60 hover:text-primary transition-colors"
                title="Lista Numerada"
              >
                <ListOrdered size={15} />
              </button>

              <div className="w-px h-4 bg-[#1B2A44] mx-1" />

              <div className="relative">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowClipsMenu(!showClipsMenu)}
                  className="p-1.5 rounded-sm hover:bg-white/10 text-white/60 hover:text-primary transition-colors"
                  title="Inserir Mídia no Texto"
                >
                  <Paperclip size={15} />
                </button>

                {showClipsMenu && (
                  <div className="absolute top-full left-0 mt-1.5 bg-[#0B1220] border border-[#1B2A44] rounded-sm p-1 shadow-2xl z-50 w-44">
                    <button
                      type="button"
                      onClick={() => openFileSelector('image/*', 'image')}
                      className="flex items-center gap-2 w-full px-2 py-1.5 text-[10px] font-mono text-white/70 hover:text-primary hover:bg-white/5 rounded-sm transition-colors uppercase tracking-wider"
                    >
                      <ImageIcon size={13} /> Imagem
                    </button>
                    <button
                      type="button"
                      onClick={() => openFileSelector('video/*', 'video')}
                      className="flex items-center gap-2 w-full px-2 py-1.5 text-[10px] font-mono text-white/70 hover:text-primary hover:bg-white/5 rounded-sm transition-colors uppercase tracking-wider"
                    >
                      <Video size={13} /> Vídeo
                    </button>
                    <button
                      type="button"
                      onClick={() => openFileSelector('audio/*', 'audio')}
                      className="flex items-center gap-2 w-full px-2 py-1.5 text-[10px] font-mono text-white/70 hover:text-primary hover:bg-white/5 rounded-sm transition-colors uppercase tracking-wider"
                    >
                      <Music size={13} /> Áudio
                    </button>
                    <button
                      type="button"
                      onClick={() => openFileSelector('*/*', 'file')}
                      className="flex items-center gap-2 w-full px-2 py-1.5 text-[10px] font-mono text-white/70 hover:text-primary hover:bg-white/5 rounded-sm transition-colors uppercase tracking-wider"
                    >
                      <FileText size={13} /> Arquivo
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={insertLink}
                className="p-1.5 rounded-sm hover:bg-white/10 text-white/60 hover:text-primary transition-colors"
                title="Inserir link"
              >
                <LinkIcon size={15} />
              </button>
            </div>

            <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileSelect} />

            {uploadingMedia && (
              <div className="mb-1.5 flex items-center gap-1.5 text-primary text-[10px] font-mono uppercase tracking-wider">
                <Loader2 className="animate-spin" size={12} /> Fazendo upload da mídia...
              </div>
            )}

            <textarea
              ref={textareaRef}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              placeholder="Escreva aqui... Use o clipe para inserir mídia no cursor."
              className="w-full bg-[#101A2E] border border-[#1B2A44] text-white px-2.5 py-2 rounded-sm focus:outline-none focus:border-primary transition-colors resize-y min-h-[260px] font-mono text-xs leading-relaxed whitespace-pre-wrap placeholder:text-white/30"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-sm border border-red-500/20 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-400">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2 rounded-sm border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-2 text-[11px] text-emerald-400">
              <CheckCircle size={14} className="shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPreview(!preview)}
              className="flex-1 min-w-[120px] bg-[#101A2E] border border-[#1B2A44] hover:border-primary/40 hover:bg-white/5 text-white text-[11px] font-bold uppercase tracking-wider py-2.5 rounded-sm transition-colors flex items-center justify-center gap-1.5"
            >
              <Eye size={14} className="text-primary" />
              {preview ? 'Ocultar Prévia' : 'Prévia'}
            </button>

            <button
              type="button"
              onClick={() => void handlePublish()}
              disabled={loading || uploadingMedia}
              className="flex-1 min-w-[120px] bg-primary hover:bg-primary-dark text-[#05202E] text-[11px] font-black uppercase tracking-wider py-2.5 rounded-sm transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_12px_rgba(56,189,248,0.25)]"
            >
              {loading ? (
                <><Loader2 size={14} className="animate-spin" /> Publicando...</>
              ) : (
                <><Send size={14} /> Publicar</>
              )}
            </button>
          </div>
        </div>

        {/* PRÉVIA */}
        {preview && (
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
              <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
              <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1 flex items-center gap-1.5">
                <Eye size={13} className="text-primary" /> PRÉ-VISUALIZAÇÃO
              </div>
            </div>

            <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg">
              <h2 className="text-white font-black text-lg sm:text-xl leading-snug mb-2">
                {form.title || 'Título'}
              </h2>

              <div className="text-white/70 text-[13px] sm:text-sm leading-relaxed max-w-none whitespace-pre-wrap">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm, remarkBreaks]}
                  rehypePlugins={[rehypeRaw, [rehypeSanitize, sanitizeSchema]]}
                  components={{
                    a: ({ node: _node, href, children, ...props }) => {
                      if (!href) return <span {...props}>{children}</span>
                      return <LinkPreview url={href}>{children}</LinkPreview>
                    },
                  }}
                >
                  {form.content || 'O conteúdo do artigo aparecerá aqui...'}
                </ReactMarkdown>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}