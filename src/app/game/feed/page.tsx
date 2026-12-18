'use client'

import Link from 'next/link'
import { useFeed, CATEGORIES, Article } from '@/hooks/useFeed'
import { formatTime } from '@/utils/format'
import {
  Plus, ThumbsUp, ThumbsDown, ArrowRight, Newspaper,
  Flag, Loader2
} from 'lucide-react'

// Limpa HTML e símbolos do Markdown para a prévia
function createCleanPreview(content: string) {
  if (!content) return ''
  return content
    .replace(/<[^>]*>?/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '')
    .replace(/[*_~#`>]/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function isValidEmoji(value?: string | null): boolean {
  if (!value) return false
  return /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(value)
}

function extractFlagUrl(users: unknown): string | null {
  if (!users) return null
  const target = Array.isArray(users) ? users[0] : users
  if (target && typeof target === 'object' && 'flag_url' in target) {
    const flag = (target as { flag_url?: unknown }).flag_url
    return typeof flag === 'string' ? flag : null
  }
  return null
}

export default function FeedPage() {
  const { articles, loading, hasMore, loadMore, voteArticle } = useFeed()

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* HEADER PADRONIZADO */}
        <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
          <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
          <div className="text-[11px] font-bold text-white uppercase tracking-widest flex-1">
            FEED GLOBAL
          </div>
        </div>

        {/* BOTÃO NOVO ARTIGO */}
        <Link
          href="/game/feed/novo-artigo"
          className="flex items-center justify-center gap-2 w-full py-2.5 bg-primary hover:bg-primary-dark text-[#05202E] font-black uppercase tracking-widest text-[11px] rounded-sm shadow-[0_0_12px_rgba(56,189,248,0.25)] transition-all active:scale-[0.99] border border-primary/50"
        >
          <Plus size={15} />
          Novo Artigo
        </Link>

        {/* LISTA DE ARTIGOS */}
        <div className="flex flex-col gap-2">
          {loading && articles.length === 0 && (
            <div className="flex flex-col gap-2">
              {[1, 2, 3].map((i) => <ArticleSkeleton key={i} />)}
            </div>
          )}

          {articles.map((article) => (
            <ArticleCard key={article.id} article={article} onVote={voteArticle} />
          ))}

          {hasMore && (
            <button
              onClick={loadMore}
              disabled={loading}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-sm border border-[#1B2A44] bg-[#0B1220] py-2.5 text-[11px] font-bold uppercase tracking-widest text-white/70 transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50 shadow-lg"
            >
              {loading ? (
                <><Loader2 size={13} className="animate-spin" /> Carregando...</>
              ) : (
                'Carregar mais...'
              )}
            </button>
          )}

          {!loading && articles.length === 0 && (
            <div className="rounded-sm border border-[#1B2A44] bg-[#0B1220] p-6 text-center shadow-lg">
              <Newspaper size={40} className="mx-auto mb-2 text-white/20" />
              <p className="text-[11px] font-mono uppercase tracking-widest text-white/40">
                Nenhum artigo publicado ainda.
              </p>
              <p className="text-[10px] mt-1 font-mono text-white/25">
                Seja o primeiro a publicar.
              </p>
            </div>
          )}
        </div>

      </div>
    </div>
  )
}

function ArticleCard({
  article,
  onVote,
}: {
  article: Article
  onVote: (id: string, v: 1 | -1) => void
}) {
  const cleanPreview = createCleanPreview(article.content || '')
  const flagUrl = extractFlagUrl(article.countries?.users)

  const countryData = article.countries as unknown as
    | { id?: number; slug?: string | null }
    | null
    | undefined
  const countryLink = countryData
    ? `/game/pais/${countryData.slug || countryData.id}`
    : '#'

  return (
    <article className="group bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 flex flex-col gap-2 hover:border-primary/50 transition-colors shadow-lg">

      {/* CABEÇALHO DO CARD */}
      <div className="flex items-center gap-2.5">

        <Link
          href={countryLink}
          className="w-8 h-8 rounded-full overflow-hidden border border-[#1B2A44] shrink-0 flex items-center justify-center bg-black/50 hover:border-primary transition-colors"
        >
          {flagUrl ? (
            <img
              src={flagUrl}
              alt={article.countries?.name || 'Bandeira'}
              className="w-full h-full object-cover"
            />
          ) : isValidEmoji(article.countries?.flag_emoji) ? (
            <span className="text-base leading-none">{article.countries?.flag_emoji}</span>
          ) : (
            <Flag size={13} className="text-white/40" />
          )}
        </Link>

        <div className="flex-1 min-w-0">
          <Link
            href={countryLink}
            className="text-white text-[11px] font-bold uppercase tracking-wider truncate hover:text-primary transition-colors block"
          >
            {article.countries?.name ?? 'País'}
          </Link>
          <p className="text-white/40 text-[10px] font-mono mt-0.5">
            {formatTime(article.created_at)}
          </p>
        </div>

        <span className="text-[9px] font-bold font-mono tracking-widest uppercase bg-primary/10 border border-primary/30 text-primary rounded-sm px-2 py-0.5 shrink-0">
          {article.category}
        </span>
      </div>

      {/* CONTEÚDO */}
      <Link href={`/game/feed/${article.id}`} className="block text-left">
        <h3 className="text-white font-bold text-sm leading-snug line-clamp-2 group-hover:text-primary transition-colors">
          {article.title}
        </h3>
        <p className="text-white/60 text-[11px] leading-snug mt-1 line-clamp-2">
          {cleanPreview}
        </p>
      </Link>

      {/* RODAPÉ */}
      <div className="flex items-center gap-2 pt-2 border-t border-[#1B2A44] mt-1">
        <button
          onClick={() => onVote(article.id, 1)}
          className={`flex items-center gap-1.5 text-[11px] font-bold font-mono transition-colors rounded-sm border px-1.5 py-1 ${
            article.user_vote === 1
              ? 'text-primary border-primary/40 bg-primary/10'
              : 'text-white/50 border-[#1B2A44] bg-[#101A2E] hover:text-primary hover:border-primary/40'
          }`}
        >
          <ThumbsUp size={12} />
          <span>{article.likes}</span>
        </button>

        <button
          onClick={() => onVote(article.id, -1)}
          className={`flex items-center gap-1.5 text-[11px] font-bold font-mono transition-colors rounded-sm border px-1.5 py-1 ${
            article.user_vote === -1
              ? 'text-red-400 border-red-500/40 bg-red-500/10'
              : 'text-white/50 border-[#1B2A44] bg-[#101A2E] hover:text-red-400 hover:border-red-500/40'
          }`}
        >
          <ThumbsDown size={12} />
          <span>{article.dislikes}</span>
        </button>

        <Link
          href={`/game/feed/${article.id}`}
          className="text-primary text-[10px] font-bold font-mono uppercase tracking-widest ml-auto hover:text-primary-light transition-colors flex items-center gap-1"
        >
          Ver Artigo <ArrowRight size={11} />
        </Link>
      </div>
    </article>
  )
}

function ArticleSkeleton() {
  return (
    <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 animate-pulse flex flex-col gap-2">
      <div className="flex gap-2.5 items-center">
        <div className="w-8 h-8 rounded-full bg-[#101A2E]" />
        <div className="flex-1 space-y-1.5">
          <div className="h-2.5 w-24 bg-[#101A2E] rounded-sm" />
          <div className="h-2 w-16 bg-[#101A2E] rounded-sm" />
        </div>
      </div>
      <div className="h-4 w-3/4 bg-[#101A2E] rounded-sm mt-1" />
      <div className="h-2.5 w-full bg-[#101A2E] rounded-sm" />
      <div className="h-2.5 w-2/3 bg-[#101A2E] rounded-sm" />
      <div className="h-px bg-[#1B2A44] mt-1" />
    </div>
  )
}