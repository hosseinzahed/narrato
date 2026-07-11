import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, ExternalLink, RefreshCw, Wand2 } from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Badge, Button, Card, EmptyState, ErrorNotice, Spinner } from '../components/ui'
import { client } from '../lib/client'
import { errorMessage, relativeTime } from '../lib/format'
import { useStudioStore } from '../store/studio'
import type { Article, ArticleState } from '@shared/domain/article'

const PAGE_SIZE = 10
const DASHBOARD_STATES: ArticleState[] = ['new', 'saved', 'generated']

export function DashboardPage(): JSX.Element {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const setActivePostId = useStudioStore((s) => s.setActivePostId)
  const [page, setPage] = useState(0)

  const articlesQuery = useQuery({
    queryKey: ['dashboard-articles'],
    queryFn: () =>
      client.articles.list({
        states: DASHBOARD_STATES,
        limit: 20,
        offset: 0
      })
  })

  const refreshAll = useMutation({
    mutationFn: client.feeds.refreshAll,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard-articles'] })
      void queryClient.invalidateQueries({ queryKey: ['articles'] })
    }
  })

  const generate = useMutation({
    mutationFn: (articleId: string) => client.generation.generate({ articleId }),
    onSuccess: (post) => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard-articles'] })
      void queryClient.invalidateQueries({ queryKey: ['articles'] })
      void queryClient.invalidateQueries({ queryKey: ['posts'] })
      setActivePostId(post.id)
      navigate('/studio')
    }
  })

  useEffect(() => {
    setPage(0)
  }, [articlesQuery.dataUpdatedAt])

  const articles = useMemo(
    () =>
      [...(articlesQuery.data ?? [])].sort(
        (a, b) =>
          new Date(b.publishedAt ?? b.retrievedAt).getTime() -
          new Date(a.publishedAt ?? a.retrievedAt).getTime()
      ),
    [articlesQuery.data]
  )
  const totalPages = Math.max(1, Math.ceil(articles.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages - 1)
  const currentArticles = articles.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Latest articles from your feeds"
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/feed')}>
              <ExternalLink className="h-4 w-4" aria-hidden />
              Browse full feed
            </Button>
            <Button
              variant="secondary"
              onClick={() => refreshAll.mutate()}
              disabled={refreshAll.isPending}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshAll.isPending ? 'animate-spin' : ''}`}
                aria-hidden
              />
              {refreshAll.isPending ? 'Refreshing…' : 'Refresh feeds'}
            </Button>
          </>
        }
      />

      <div className="space-y-4 p-6">
        {refreshAll.isError && <ErrorNotice message={errorMessage(refreshAll.error)} />}
        {generate.isError && <ErrorNotice message={errorMessage(generate.error)} />}

        {articlesQuery.isLoading ? (
          <Spinner label="Loading latest articles…" />
        ) : articlesQuery.isError ? (
          <ErrorNotice message={errorMessage(articlesQuery.error)} />
        ) : articles.length === 0 ? (
          <EmptyState
            title="No feed articles yet"
            hint="Add feeds in the Feeds tab, then refresh to see the latest articles here."
            action={
              <Button variant="primary" onClick={() => navigate('/feeds')}>
                Add feeds
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {currentArticles.map((article) => (
                <DashboardArticleCard
                  key={article.id}
                  article={article}
                  generating={generate.isPending && generate.variables === article.id}
                  onGenerate={() => generate.mutate(article.id)}
                />
              ))}
            </div>

            <div className="flex items-center justify-center gap-3">
              <Button
                variant="secondary"
                onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                disabled={currentPage === 0}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
                Prev
              </Button>
              <span className="text-sm text-muted">
                Page {currentPage + 1} of {totalPages}
              </span>
              <Button
                variant="secondary"
                onClick={() => setPage((prev) => Math.min(totalPages - 1, prev + 1))}
                disabled={currentPage >= totalPages - 1}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function DashboardArticleCard({
  article,
  generating,
  onGenerate
}: {
  article: Article
  generating: boolean
  onGenerate: () => void
}): JSX.Element {
  return (
    <Card className="flex min-h-48 flex-col justify-between gap-4">
      <div className="min-w-0">
        <div className="mb-2 flex items-center gap-2 text-xs text-muted">
          <Badge tone="neutral">{article.sourceName}</Badge>
          <span>{relativeTime(article.publishedAt ?? article.retrievedAt)}</span>
        </div>
        <h3 className="line-clamp-2 text-base font-semibold">{article.title}</h3>
        {article.excerpt && (
          <p className="mt-2 line-clamp-2 text-sm text-muted">{article.excerpt}</p>
        )}
      </div>
      <div className="flex justify-end">
        <Button variant="primary" onClick={onGenerate} disabled={generating}>
          <Wand2 className="h-4 w-4" aria-hidden />
          {generating ? 'Generating…' : 'Generate post'}
        </Button>
      </div>
    </Card>
  )
}
