import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, RefreshCw, Save, Wand2, X } from 'lucide-react'
import { client } from '../lib/client'
import { PageHeader } from '../components/Layout'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorNotice,
  Spinner,
  TextInput,
  cx
} from '../components/ui'
import { relativeTime, errorMessage } from '../lib/format'
import { useStudioStore } from '../store/studio'
import type { Article, ArticleState } from '@shared/domain/article'

const STATE_FILTERS: Array<{ value: ArticleState | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'saved', label: 'Saved' },
  { value: 'generated', label: 'Generated' }
]

const STATE_TONE: Record<ArticleState, 'neutral' | 'accent' | 'success'> = {
  new: 'accent',
  saved: 'neutral',
  generated: 'success',
  dismissed: 'neutral'
}

export function FeedPage(): JSX.Element {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const setActivePostId = useStudioStore((s) => s.setActivePostId)

  const [selectedSources, setSelectedSources] = useState<string[]>([])
  const [stateFilter, setStateFilter] = useState<ArticleState | 'all'>('all')
  const [search, setSearch] = useState('')
  const [importUrl, setImportUrl] = useState('')

  const sourcesQuery = useQuery({ queryKey: ['sources'], queryFn: client.articles.sources })

  const filter = useMemo(
    () => ({
      ...(selectedSources.length ? { sources: selectedSources } : {}),
      ...(stateFilter !== 'all'
        ? { states: [stateFilter] }
        : { states: ['new', 'saved', 'generated'] as ArticleState[] }),
      ...(search.trim() ? { search: search.trim() } : {}),
      limit: 100,
      offset: 0
    }),
    [selectedSources, stateFilter, search]
  )

  const articlesQuery = useQuery({
    queryKey: ['articles', filter],
    queryFn: () => client.articles.list(filter)
  })

  const refreshAll = useMutation({
    mutationFn: client.feeds.refreshAll,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['articles'] })
      void queryClient.invalidateQueries({ queryKey: ['sources'] })
    }
  })

  const doImport = useMutation({
    mutationFn: (url: string) => client.articles.importUrl({ url }),
    onSuccess: () => {
      setImportUrl('')
      void queryClient.invalidateQueries({ queryKey: ['articles'] })
      void queryClient.invalidateQueries({ queryKey: ['sources'] })
    }
  })

  const generate = useMutation({
    mutationFn: (articleId: string) => client.generation.generate({ articleId }),
    onSuccess: (post) => {
      void queryClient.invalidateQueries({ queryKey: ['articles'] })
      void queryClient.invalidateQueries({ queryKey: ['posts'] })
      setActivePostId(post.id)
      navigate('/studio')
    }
  })

  const setState = useMutation({
    mutationFn: ({ id, state }: { id: string; state: ArticleState }) =>
      client.articles.setState(id, state),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['articles'] })
  })

  const toggleSource = (source: string): void => {
    setSelectedSources((prev) =>
      prev.includes(source) ? prev.filter((s) => s !== source) : [...prev, source]
    )
  }

  const sources = sourcesQuery.data ?? []
  const articles = articlesQuery.data ?? []

  return (
    <div>
      <PageHeader
        title="Feed"
        subtitle="Pick an article to turn into a LinkedIn carousel"
        actions={
          <Button
            variant="secondary"
            onClick={() => refreshAll.mutate()}
            disabled={refreshAll.isPending}
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            {refreshAll.isPending ? 'Refreshing…' : 'Refresh feeds'}
          </Button>
        }
      />

      <div className="space-y-4 p-6">
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <form
              className="flex flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (importUrl.trim()) doImport.mutate(importUrl.trim())
              }}
            >
              <TextInput
                placeholder="Paste an article URL to import…"
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
              />
              <Button
                type="submit"
                variant="primary"
                disabled={doImport.isPending || !importUrl.trim()}
              >
                <Download className="h-4 w-4" aria-hidden />
                {doImport.isPending ? 'Importing…' : 'Import'}
              </Button>
            </form>
            <TextInput
              className="max-w-xs"
              placeholder="Search title or excerpt…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {doImport.isError && <ErrorNotice message={errorMessage(doImport.error)} />}

          <div className="flex flex-wrap items-center gap-2">
            {STATE_FILTERS.map((f) => (
              <button
                key={f.value}
                onClick={() => setStateFilter(f.value)}
                className={cx(
                  'rounded-full px-3 py-1 text-xs font-medium transition',
                  stateFilter === f.value
                    ? 'bg-accent text-accent-fg'
                    : 'bg-surface-2 text-muted hover:text-fg'
                )}
              >
                {f.label}
              </button>
            ))}
            {sources.length > 0 && <span className="mx-1 h-4 w-px bg-border" />}
            {sources.map((source) => (
              <button
                key={source}
                onClick={() => toggleSource(source)}
                className={cx(
                  'rounded-full px-3 py-1 text-xs font-medium transition',
                  selectedSources.includes(source)
                    ? 'bg-accent text-accent-fg'
                    : 'bg-surface-2 text-muted hover:text-fg'
                )}
              >
                {source}
              </button>
            ))}
          </div>
        </Card>

        {generate.isError && <ErrorNotice message={errorMessage(generate.error)} />}

        {articlesQuery.isLoading ? (
          <Spinner label="Loading articles…" />
        ) : articlesQuery.isError ? (
          <ErrorNotice message={errorMessage(articlesQuery.error)} />
        ) : articles.length === 0 ? (
          <EmptyState
            title="No articles yet"
            hint="Add a feed in the Feeds tab or import an article URL above to get started."
          />
        ) : (
          <div className="grid gap-3">
            {articles.map((article) => (
              <ArticleCard
                key={article.id}
                article={article}
                generating={generate.isPending && generate.variables === article.id}
                onGenerate={() => generate.mutate(article.id)}
                onDismiss={() => setState.mutate({ id: article.id, state: 'dismissed' })}
                onSave={() => setState.mutate({ id: article.id, state: 'saved' })}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function ArticleCard({
  article,
  generating,
  onGenerate,
  onDismiss,
  onSave
}: {
  article: Article
  generating: boolean
  onGenerate: () => void
  onDismiss: () => void
  onSave: () => void
}): JSX.Element {
  return (
    <Card className="flex items-start justify-between gap-4">
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2 text-xs text-muted">
          <Badge tone="neutral">{article.sourceName}</Badge>
          <span>{relativeTime(article.publishedAt ?? article.retrievedAt)}</span>
          <Badge tone={STATE_TONE[article.state]}>{article.state}</Badge>
          {article.extraction === 'failed' && <Badge tone="warning">extraction failed</Badge>}
        </div>
        <h3 className="truncate text-base font-semibold">{article.title}</h3>
        {article.excerpt && (
          <p className="mt-1 line-clamp-2 text-sm text-muted">{article.excerpt}</p>
        )}
      </div>
      <div className="flex flex-shrink-0 flex-col items-stretch gap-2">
        <Button variant="primary" onClick={onGenerate} disabled={generating}>
          <Wand2 className="h-4 w-4" aria-hidden />
          {generating ? 'Generating…' : 'Generate post'}
        </Button>
        <div className="flex gap-2">
          <Button variant="ghost" className="flex-1" onClick={onSave}>
            <Save className="h-4 w-4" aria-hidden />
            Save
          </Button>
          <Button variant="ghost" className="flex-1" onClick={onDismiss}>
            <X className="h-4 w-4" aria-hidden />
            Dismiss
          </Button>
        </div>
      </div>
    </Card>
  )
}
