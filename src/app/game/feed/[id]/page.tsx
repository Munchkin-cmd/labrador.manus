'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import { useFeed, Comment } from '@/hooks/useFeed'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkBreaks from 'remark-breaks'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import { formatTime } from '@/utils/format'
import type { Database } from '@/lib/database'
import {
  ArrowLeft, Trash2, Image as ImageIcon, X, AlertCircle, CheckCircle,
  ThumbsUp, ThumbsDown, Send, Loader2, Flag
} from 'lucide-react'

import LinkPreview from '@/components/LinkPreview'

import { GiphyFetch } from '@giphy/js-fetch-api'
import { Grid } from '@giphy/react-components'

const gf = new GiphyFetch(process.env.NEXT_PUBLIC_GIPHY_API_KEY || '')

const sanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...(defaultSchema.attributes || {}),
    span: [...(defaultSchema.attributes?.span || []), 'className', 'style'],
    u: [],
    b: [],
    i: [],
    a: [...(defaultSchema.attributes?.a || []), 'target', 'rel', 'href', 'className'],
    img: [...(defaultSchema.attributes?.img || []), 'src', 'alt', 'className', 'width', 'height'],
    video: [...(defaultSchema.attributes?.video || []), 'src', 'controls', 'className', 'width', 'height'],
    audio: [...(defaultSchema.attributes?.audio || []), 'src', 'controls', 'className'],
    source: [...(defaultSchema.attributes?.source || []), 'src', 'type'],
  },
  tagNames: [...(defaultSchema.tagNames || []), 'u', 'span', 'img', 'video', 'audio', 'source', 'b', 'i'],
}

type ArticleRow = Database['public']['Tables']['articles']['Row']

type ArticleCountry = {
  id: number
  name: string
  slug: string | null
  flag_emoji: string | null
  users?: unknown
}

type ArticleDetail = ArticleRow & {
  countries: ArticleCountry | null
  user_vote?: number | null
}

type CountryLike = {
  id?: number | string | null
  name?: string | null
  slug?: string | null
  flag_emoji?: string | null
  users?: unknown
} | null | undefined

type GifResultLike = { images: { original: { url: string } } }
type ClickEventLike = { preventDefault: () => void }

interface CommentWithReplies extends Comment {
  replies: CommentWithReplies[]
}

function isValidEmoji(value?: string | null): boolean {
  if (!value) return false
  return /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(value)
}

function readFlagUrlFromUsers(users: unknown): string | null {
  if (!users) return null
  const target = Array.isArray(users) ? users[0] : users
  if (target && typeof target === 'object' && 'flag_url' in target) {
    const flag = (target as { flag_url?: unknown }).flag_url
    return typeof flag === 'string' ? flag : null
  }
  return null
}

function getFlagUrl(countryData: CountryLike): string | null {
  if (!countryData) return null
  return readFlagUrlFromUsers(countryData.users)
}

function getCountryLink(countryData: CountryLike): string {
  if (!countryData) return '#'
  const target = countryData.slug || countryData.id
  return target ? `/game/pais/${target}` : '#'
}

function parseArticle(raw: unknown): ArticleDetail | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>

  if (typeof r.id !== 'string' || typeof r.title !== 'string' || typeof r.content !== 'string') {
    return null
  }

  const countryId = Number(r.country_id)
  if (!Number.isFinite(countryId)) return null

  let countries: ArticleCountry | null = null
  if (typeof r.countries === 'object' && r.countries !== null) {
    const c = r.countries as Record<string, unknown>
    const cId = Number(c.id)
    if (Number.isFinite(cId) && typeof c.name === 'string') {
      countries = {
        id: cId,
        name: c.name,
        slug: typeof c.slug === 'string' ? c.slug : null,
        flag_emoji: typeof c.flag_emoji === 'string' ? c.flag_emoji : null,
        users: c.users,
      }
    }
  }

  return {
    id: r.id,
    country_id: countryId,
    title: r.title,
    content: r.content,
    category: typeof r.category === 'string' && r.category.trim() ? r.category : 'Geral',
    likes: Number(r.likes ?? 0),
    dislikes: Number(r.dislikes ?? 0),
    created_at: typeof r.created_at === 'string' ? r.created_at : new Date().toISOString(),
    audio_url: typeof r.audio_url === 'string' ? r.audio_url : null,
    file_url: typeof r.file_url === 'string' ? r.file_url : null,
    image_url: typeof r.image_url === 'string' ? r.image_url : null,
    media_type: typeof r.media_type === 'string' ? r.media_type : null,
    video_url: typeof r.video_url === 'string' ? r.video_url : null,
    countries,
    user_vote: typeof r.user_vote === 'number' ? r.user_vote : null,
  }
}

export default function ArtigoPage() {
  const params = useParams()
  const router = useRouter()
  const { user, country } = useAuthStore()
  const { voteArticle, fetchComments, postComment } = useFeed()
  const id = params.id as string

  const [article, setArticle] = useState<ArticleDetail | null>(null)
  const [comments, setComments] = useState<CommentWithReplies[]>([])
  const [loading, setLoading] = useState(true)

  const [reply, setReply] = useState('')
  const [replyingTo, setReplyingTo] = useState<CommentWithReplies | null>(null)
  const [sending, setSending] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const [selectedMedia, setSelectedMedia] = useState<{ url: string; type: 'gif' | 'sticker' | 'image' } | null>(null)

  const [showGifModal, setShowGifModal] = useState(false)
  const [gifSearch, setGifSearch] = useState('')
  const [gifTab, setGifTab] = useState<'gifs' | 'stickers'>('gifs')

  const isAuthor = article?.country_id === country?.id

  // ─── BUSCAR ARTIGO ──────────────────────────────────────
  useEffect(() => {
    async function loadArticle() {
      if (!id) return
      const { data } = await supabase
        .from('articles')
        .select('*, countries(id, name, slug, flag_emoji, users(flag_url))')
        .eq('id', id)
        .single()
      setArticle(parseArticle(data))
      setLoading(false)
    }
    void loadArticle()
  }, [id])

  // ─── BUSCAR COMENTÁRIOS ─────────────────────────────────
  async function loadComments() {
    const flatComments = await fetchComments(id)

    const map = new Map<string, CommentWithReplies>()
    const roots: CommentWithReplies[] = []

    flatComments.forEach((c) => {
      map.set(String(c.id), { ...c, replies: [] } as CommentWithReplies)
    })

    flatComments.forEach((c) => {
      const node = map.get(String(c.id))!
      if (c.parent_id && map.has(String(c.parent_id))) {
        map.get(String(c.parent_id))!.replies.push(node)
      } else {
        roots.push(node)
      }
    })

    setComments(roots)
  }

  useEffect(() => {
    void loadComments()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // ─── AÇÕES ──────────────────────────────────────────────
  async function handleVote(vote: 1 | -1) {
    if (!article) return
    await voteArticle(article.id, vote)
    const newLikes = article.likes + (vote === 1 ? 1 : -1)
    const newDislikes = article.dislikes + (vote === -1 ? 1 : -1)
    setArticle({ ...article, likes: newLikes, dislikes: newDislikes })
  }

  async function handleDelete() {
    if (!confirm('Tem certeza que deseja excluir este artigo?')) return
    setDeleting(true)

    const { data, error } = await supabase
      .from('articles')
      .delete()
      .eq('id', id)
      .select()

    if (error) {
      setFeedback({ type: 'error', message: `Erro ao excluir o artigo: ${error.message}` })
      setDeleting(false)
      return
    }

    if (!data || data.length === 0) {
      setFeedback({
        type: 'error',
        message: 'Não foi possível excluir. O banco de dados bloqueou a ação (verifique as permissões RLS).',
      })
      setDeleting(false)
      return
    }

    router.push('/game/feed')
    setDeleting(false)
  }

  async function handleComment() {
    if (!reply.trim() && !selectedMedia) {
      setFeedback({ type: 'error', message: 'Escreva algo ou adicione uma mídia' })
      return
    }

    setSending(true)
    setFeedback(null)

    const mediaData = selectedMedia
      ? {
          gif_url: selectedMedia.type === 'gif' ? selectedMedia.url : undefined,
          sticker_url: selectedMedia.type === 'sticker' ? selectedMedia.url : undefined,
          image_url: selectedMedia.type === 'image' ? selectedMedia.url : undefined,
        }
      : undefined

    const parentId = replyingTo ? String(replyingTo.id) : undefined
    const result = await postComment(id, reply.trim(), parentId, mediaData)

    if (result.success) {
      setReply('')
      setSelectedMedia(null)
      setReplyingTo(null)
      await loadComments()
      setFeedback({ type: 'success', message: 'Comentário postado com sucesso.' })
    } else {
      setFeedback({ type: 'error', message: result.error || 'Erro ao postar comentário' })
    }

    setSending(false)
    setTimeout(() => setFeedback(null), 3000)
  }

  const selectGif = (url: string, type: 'gif' | 'sticker') => {
    setSelectedMedia({ url, type })
    setShowGifModal(false)
    setGifSearch('')
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!article) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <p className="text-white/60 text-sm font-mono uppercase tracking-widest">ARTIGO NÃO ENCONTRADO.</p>
        <Link href="/game/feed" className="mt-4 btn-primary text-sm py-2 px-4">Voltar</Link>
      </div>
    )
  }

  const articleCountryLink = getCountryLink(article.countries)
  const articleFlagUrl = getFlagUrl(article.countries)

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* HEADER */}
        <div className="flex items-center justify-between">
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
              <h1 className="text-[11px] font-bold text-white uppercase tracking-widest">Artigo</h1>
            </div>
          </div>
          {isAuthor && (
            <button
              onClick={() => void handleDelete()}
              disabled={deleting}
              className="p-1.5 text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-sm transition-colors disabled:opacity-50"
              title="Excluir Artigo"
              aria-label="Excluir Artigo"
            >
              {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
            </button>
          )}
        </div>

        {feedback && (
          <div className={`flex items-start gap-2 rounded-sm border px-2.5 py-2 text-[11px] ${
            feedback.type === 'success'
              ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
              : 'border-red-500/20 bg-red-500/10 text-red-400'
          }`}>
            {feedback.type === 'success'
              ? <CheckCircle size={14} className="shrink-0 mt-0.5" />
              : <AlertCircle size={14} className="shrink-0 mt-0.5" />}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* ARTIGO */}
        <article className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg">

          {/* AUTOR E DATA */}
          <div className="flex items-center gap-2.5 mb-3">
            <Link
              href={articleCountryLink}
              className="w-8 h-8 rounded-full overflow-hidden border border-[#1B2A44] shrink-0 flex items-center justify-center bg-black/50 hover:border-primary transition-colors"
            >
              {articleFlagUrl ? (
                <img src={articleFlagUrl} alt="Flag" className="w-full h-full object-cover" />
              ) : isValidEmoji(article.countries?.flag_emoji) ? (
                <span className="text-lg leading-none">{article.countries?.flag_emoji}</span>
              ) : (
                <Flag size={14} className="text-white/40" />
              )}
            </Link>

            <div className="flex flex-col min-w-0">
              <Link
                href={articleCountryLink}
                className="text-white font-bold text-xs uppercase tracking-wider hover:text-primary transition-colors truncate"
              >
                {article.countries?.name ?? 'País'}
              </Link>
              <span className="text-white/40 text-[10px] font-mono">{formatTime(article.created_at)}</span>
            </div>

            <span className="ml-auto text-[9px] font-bold uppercase tracking-wider border border-primary/30 bg-primary/10 text-primary rounded-sm px-2 py-0.5 shrink-0">
              {article.category}
            </span>
          </div>

          {/* TÍTULO */}
          <h2 className="text-white font-black text-lg sm:text-xl leading-snug mb-3">{article.title}</h2>

          {/* TEXTO COM MÍDIA EMBUTIDA */}
          <div className="text-white/70 text-[13px] sm:text-sm leading-relaxed whitespace-pre-wrap">
            <ReactMarkdown
              remarkPlugins={[remarkGfm, remarkBreaks]}
              rehypePlugins={[rehypeRaw, [rehypeSanitize, sanitizeSchema]]}
              components={{
                p: ({ node: _node, ...props }) => <p {...props} className="mb-3" />,
                ul: ({ node: _node, ...props }) => <ul {...props} className="list-disc ml-5 my-2" />,
                ol: ({ node: _node, ...props }) => <ol {...props} className="list-decimal ml-5 my-2" />,
                li: ({ node: _node, ...props }) => <li {...props} className="mb-1" />,
                a: ({ node: _node, href, children, ...props }) => {
                  if (!href) return <span {...props}>{children}</span>
                  return <LinkPreview url={href}>{children}</LinkPreview>
                },
              }}
            >
              {article.content}
            </ReactMarkdown>
          </div>

          {/* VOTOS */}
          <div className="flex gap-2 mt-4 pt-3 border-t border-[#1B2A44]">
            <button
              onClick={() => void handleVote(1)}
              className={`flex items-center gap-1.5 text-[11px] font-bold transition-colors rounded-sm border px-2 py-1 ${
                article.user_vote === 1
                  ? 'text-primary border-primary/40 bg-primary/10'
                  : 'text-white/50 border-[#1B2A44] bg-[#101A2E] hover:text-primary hover:border-primary/40'
              }`}
            >
              <ThumbsUp size={12} /> <span className="font-mono">{article.likes}</span>
            </button>
            <button
              onClick={() => void handleVote(-1)}
              className={`flex items-center gap-1.5 text-[11px] font-bold transition-colors rounded-sm border px-2 py-1 ${
                article.user_vote === -1
                  ? 'text-red-400 border-red-500/40 bg-red-500/10'
                  : 'text-white/50 border-[#1B2A44] bg-[#101A2E] hover:text-red-400 hover:border-red-500/40'
              }`}
            >
              <ThumbsDown size={12} /> <span className="font-mono">{article.dislikes}</span>
            </button>
          </div>
        </article>

        {/* COMENTÁRIOS */}
        <section className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg">

          <div className="flex items-center gap-1.5 mb-2">
            <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
            <h3 className="text-[11px] font-bold text-white uppercase tracking-widest flex-1">
              COMENTÁRIOS ({comments.length})
            </h3>
            <button
              onClick={() => setShowGifModal(true)}
              className="text-[10px] font-bold uppercase tracking-wider text-white/60 hover:text-white bg-[#101A2E] border border-[#1B2A44] hover:border-primary/40 rounded-sm px-2 py-1 transition-colors flex items-center gap-1"
            >
              <ImageIcon size={12} /> GIF
            </button>
          </div>

          {comments.length === 0 && (
            <p className="text-[11px] font-mono text-white/40 text-center py-4 bg-black/30 border border-[#1B2A44] rounded-sm">
              Sem comentários ainda. Seja o primeiro.
            </p>
          )}

          <div className="flex flex-col gap-3 mb-4">
            {comments.map((c) => (
              <CommentItem
                key={c.id}
                comment={c}
                onReply={(targetComment) => setReplyingTo(targetComment)}
              />
            ))}
          </div>

          <div className="mt-3 flex flex-col gap-2">
            {replyingTo && (
              <div className="flex items-center justify-between rounded-sm border border-primary/20 bg-primary/10 px-2.5 py-1.5 text-[10px] text-primary">
                <span>
                  Respondendo a{' '}
                  <strong className="text-white">{replyingTo.countries?.name ?? 'País'}</strong>
                </span>
                <button
                  onClick={() => setReplyingTo(null)}
                  className="text-primary hover:text-white font-bold flex items-center gap-1 transition-colors"
                >
                  <X size={11} /> Cancelar
                </button>
              </div>
            )}

            {selectedMedia && (
              <div className="relative bg-black/40 rounded-sm overflow-hidden max-h-32 max-w-full border border-[#1B2A44]">
                <img src={selectedMedia.url} alt="Mídia" className="w-full h-full object-contain max-h-32" />
                <button
                  onClick={() => setSelectedMedia(null)}
                  className="absolute top-1.5 right-1.5 bg-black/70 hover:bg-red-500 text-white rounded-sm p-1 transition-colors"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            <div className="flex gap-2">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !sending && void handleComment()}
                placeholder={replyingTo ? 'Escreva sua resposta...' : 'Adicione um comentário...'}
                disabled={sending}
                className="flex-1 bg-[#101A2E] border border-[#1B2A44] rounded-sm px-3 py-2 text-[11px] text-white placeholder:text-white/30 focus:outline-none focus:border-primary transition-colors disabled:opacity-50"
              />
              <button
                onClick={() => void handleComment()}
                disabled={sending || (!reply.trim() && !selectedMedia)}
                className="bg-primary hover:bg-primary-dark text-[#05202E] rounded-sm w-9 h-9 flex items-center justify-center shadow disabled:opacity-30 transition-colors"
                aria-label="Enviar comentário"
              >
                {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              </button>
            </div>
          </div>
        </section>

      </div>

      {/* MODAL DE GIF */}
      {showGifModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-sm border border-[#1B2A44] bg-[#0B1220] p-4 shadow-2xl">

            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-white">GIFs & Stickers</h3>
              </div>
              <button
                onClick={() => setShowGifModal(false)}
                className="rounded-sm bg-[#101A2E] border border-[#1B2A44] p-1.5 text-white/60 hover:text-white transition-colors"
                aria-label="Fechar"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mb-3 flex gap-1 rounded-sm bg-black/30 p-1">
              <button
                onClick={() => setGifTab('gifs')}
                className={`flex-1 rounded-sm py-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  gifTab === 'gifs' ? 'bg-primary text-[#05202E]' : 'text-white/50 hover:text-white'
                }`}
              >
                GIFs
              </button>
              <button
                onClick={() => setGifTab('stickers')}
                className={`flex-1 rounded-sm py-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  gifTab === 'stickers' ? 'bg-primary text-[#05202E]' : 'text-white/50 hover:text-white'
                }`}
              >
                Stickers
              </button>
            </div>

            <div className="h-80 overflow-y-auto -mx-1 px-1">
              <div className="flex justify-center">
                <Grid
                  key={gifTab + gifSearch}
                  fetchGifs={(offset) => {
                    const searchTerm = gifSearch || 'funny'
                    if (gifTab === 'stickers') {
                      return gf.search(searchTerm, { offset, limit: 20, type: 'stickers' })
                    }
                    return gf.search(searchTerm, { offset, limit: 20 })
                  }}
                  columns={3}
                  gutter={6}
                  width={340}
                  onGifClick={(gif: GifResultLike, e: ClickEventLike) => {
                    e.preventDefault()
                    selectGif(gif.images.original.url, gifTab === 'stickers' ? 'sticker' : 'gif')
                  }}
                />
              </div>
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={gifSearch}
                onChange={(e) => setGifSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && setGifTab(gifTab)}
                placeholder="Pesquisar..."
                className="flex-1 bg-[#101A2E] border border-[#1B2A44] rounded-sm px-3 py-2 text-[11px] text-white placeholder:text-white/30 focus:outline-none focus:border-primary transition-colors"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── COMPONENTE DE COMENTÁRIO ───
function CommentItem({
  comment,
  onReply,
  isReply = false,
}: {
  comment: CommentWithReplies
  onReply: (c: CommentWithReplies) => void
  isReply?: boolean
}) {
  const commentCountryLink = getCountryLink(comment.countries)
  const commentFlagUrl = getFlagUrl(comment.countries)

  return (
    <div className={`flex flex-col gap-2 ${isReply ? 'ml-3 sm:ml-5 border-l border-primary/20 pl-2.5 sm:pl-3' : ''}`}>
      <div className="flex gap-2.5">

        <Link
          href={commentCountryLink}
          className="w-7 h-7 rounded-full overflow-hidden border border-[#1B2A44] shrink-0 flex items-center justify-center bg-black/50 mt-0.5 hover:border-primary transition-colors"
        >
          {commentFlagUrl ? (
            <img src={commentFlagUrl} alt="Flag" className="w-full h-full object-cover" />
          ) : isValidEmoji(comment.countries?.flag_emoji) ? (
            <span className="text-base leading-none">{comment.countries?.flag_emoji}</span>
          ) : (
            <Flag size={12} className="text-white/40" />
          )}
        </Link>

        <div className="flex-1 min-w-0">
          <div className="bg-[#101A2E] border border-[#1B2A44] rounded-sm px-2.5 py-2 shadow-sm">
            <div className="flex items-center gap-2 mb-1">
              <Link
                href={commentCountryLink}
                className="text-white/80 text-[10px] font-bold uppercase tracking-wider hover:text-primary transition-colors truncate"
              >
                {comment.countries?.name ?? 'País'}
              </Link>
              <span className="text-white/30 text-[9px] font-mono">{formatTime(comment.created_at)}</span>
            </div>

            {comment.gif_url && (
              <img src={comment.gif_url} alt="GIF" className="max-w-[200px] rounded-sm mt-1.5 border border-[#1B2A44]" />
            )}
            {comment.sticker_url && (
              <img src={comment.sticker_url} alt="Sticker" className="max-w-[100px] rounded-sm mt-1.5" />
            )}
            {comment.image_url && (
              <img src={comment.image_url} alt="Imagem" className="max-w-[200px] rounded-sm mt-1.5 border border-[#1B2A44]" />
            )}

            <p className="text-white/80 text-[11px] leading-snug mt-1 whitespace-pre-wrap">{comment.content}</p>
          </div>

          <div className="flex items-center gap-3 mt-1 ml-0.5">
            <button
              onClick={() => onReply(comment)}
              className="text-[10px] font-bold uppercase tracking-wider text-white/40 hover:text-primary transition-colors"
            >
              Responder
            </button>
          </div>
        </div>
      </div>

      {comment.replies && comment.replies.length > 0 && (
        <div className="flex flex-col gap-2 mt-1">
          {comment.replies.map((reply) => (
            <CommentItem key={reply.id} comment={reply} onReply={onReply} isReply />
          ))}
        </div>
      )}
    </div>
  )
}