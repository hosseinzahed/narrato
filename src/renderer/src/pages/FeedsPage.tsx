import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Eye,
  FileDown,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  Trash2,
  Upload
} from 'lucide-react'
import { client } from '../lib/client'
import { PageHeader } from '../components/Layout'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorNotice,
  Spinner,
  TextArea,
  TextInput
} from '../components/ui'
import { relativeTime, errorMessage } from '../lib/format'
import type { Feed, FeedHealth } from '@shared/domain/feed'

const HEALTH_TONE: Record<FeedHealth, 'neutral' | 'success' | 'warning' | 'danger'> = {
  unknown: 'neutral',
  ok: 'success',
  degraded: 'warning',
  error: 'danger'
}

export function FeedsPage(): JSX.Element {
  const queryClient = useQueryClient()
  const feedsQuery = useQuery({ queryKey: ['feeds'], queryFn: client.feeds.list })

  const [feedUrl, setFeedUrl] = useState('')
  const [discoverUrl, setDiscoverUrl] = useState('')
  const [opml, setOpml] = useState('')

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['feeds'] })
    void queryClient.invalidateQueries({ queryKey: ['articles'] })
    void queryClient.invalidateQueries({ queryKey: ['sources'] })
  }

  const add = useMutation({
    mutationFn: (url: string) => client.feeds.add({ feedUrl: url }),
    onSuccess: () => {
      setFeedUrl('')
      invalidate()
    }
  })
  const remove = useMutation({
    mutationFn: (id: string) => client.feeds.remove(id),
    onSuccess: invalidate
  })
  const refresh = useMutation({
    mutationFn: (id: string) => client.feeds.refresh(id),
    onSuccess: invalidate
  })
  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      client.feeds.update({ id, enabled }),
    onSuccess: invalidate
  })

  const discover = useMutation({ mutationFn: (url: string) => client.feeds.discover(url) })
  const opmlPreview = useMutation({
    mutationFn: (xml: string) => client.feeds.importOpmlPreview(xml)
  })
  const opmlApply = useMutation({
    mutationFn: (urls: string[]) => client.feeds.importOpmlApply(urls),
    onSuccess: () => {
      setOpml('')
      opmlPreview.reset()
      invalidate()
    }
  })
  const exportOpml = useMutation({
    mutationFn: () => client.feeds.exportOpml(),
    onSuccess: (xml) => client.system.copyText(xml)
  })

  const feeds = feedsQuery.data ?? []

  return (
    <div>
      <PageHeader
        title="Feeds"
        subtitle="Manage the blogs Narrato pulls articles from"
        actions={
          <Button
            variant="secondary"
            onClick={() => exportOpml.mutate()}
            disabled={feeds.length === 0}
          >
            <FileDown className="h-4 w-4" aria-hidden />
            {exportOpml.isSuccess ? 'OPML copied ✓' : 'Export OPML'}
          </Button>
        }
      />

      <div className="space-y-4 p-6">
        {/* Add / discover */}
        <Card className="space-y-4">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (feedUrl.trim()) add.mutate(feedUrl.trim())
            }}
          >
            <TextInput
              placeholder="https://blog.example.com/feed.xml"
              value={feedUrl}
              onChange={(e) => setFeedUrl(e.target.value)}
            />
            <Button type="submit" variant="primary" disabled={add.isPending || !feedUrl.trim()}>
              <Plus className="h-4 w-4" aria-hidden />
              {add.isPending ? 'Adding…' : 'Add feed'}
            </Button>
          </form>
          {add.isError && <ErrorNotice message={errorMessage(add.error)} />}

          <div className="space-y-2 border-t border-border pt-3">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (discoverUrl.trim()) discover.mutate(discoverUrl.trim())
              }}
            >
              <TextInput
                placeholder="Discover feeds from a website URL…"
                value={discoverUrl}
                onChange={(e) => setDiscoverUrl(e.target.value)}
              />
              <Button
                type="submit"
                variant="secondary"
                disabled={discover.isPending || !discoverUrl.trim()}
              >
                <Search className="h-4 w-4" aria-hidden />
                {discover.isPending ? 'Searching…' : 'Discover'}
              </Button>
            </form>
            {discover.isError && <ErrorNotice message={errorMessage(discover.error)} />}
            {discover.data && discover.data.length === 0 && (
              <p className="text-sm text-muted">No feeds found on that page.</p>
            )}
            {discover.data && discover.data.length > 0 && (
              <div className="space-y-1">
                {discover.data.map((d) => (
                  <div
                    key={d.feedUrl}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm"
                  >
                    <span className="truncate">{d.title ?? d.feedUrl}</span>
                    <Button variant="ghost" onClick={() => add.mutate(d.feedUrl)}>
                      <Plus className="h-4 w-4" aria-hidden />
                      Add
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* OPML import */}
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold">Import OPML</h3>
          <TextArea
            rows={3}
            placeholder="Paste OPML XML here…"
            value={opml}
            onChange={(e) => setOpml(e.target.value)}
          />
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => opmlPreview.mutate(opml)}
              disabled={opmlPreview.isPending || !opml.trim()}
            >
              <Eye className="h-4 w-4" aria-hidden />
              Preview
            </Button>
            {opmlPreview.data && opmlPreview.data.length > 0 && (
              <Button
                variant="primary"
                onClick={() =>
                  opmlApply.mutate(
                    opmlPreview.data.filter((e) => !e.alreadyExists).map((e) => e.feedUrl)
                  )
                }
                disabled={opmlApply.isPending}
              >
                <Upload className="h-4 w-4" aria-hidden />
                Import {opmlPreview.data.filter((e) => !e.alreadyExists).length} new
              </Button>
            )}
          </div>
          {opmlPreview.isError && <ErrorNotice message={errorMessage(opmlPreview.error)} />}
          {opmlPreview.data && (
            <p className="text-xs text-muted">
              {opmlPreview.data.length} feeds found ·{' '}
              {opmlPreview.data.filter((e) => e.alreadyExists).length} already added
            </p>
          )}
        </Card>

        {/* Feed list */}
        {feedsQuery.isLoading ? (
          <Spinner label="Loading feeds…" />
        ) : feeds.length === 0 ? (
          <EmptyState
            title="No feeds yet"
            hint="Add a feed URL above or discover feeds from a website."
          />
        ) : (
          <div className="grid gap-3">
            {feeds.map((feed) => (
              <FeedRow
                key={feed.id}
                feed={feed}
                refreshing={refresh.isPending && refresh.variables === feed.id}
                onRefresh={() => refresh.mutate(feed.id)}
                onToggle={() => toggle.mutate({ id: feed.id, enabled: !feed.enabled })}
                onRemove={() => {
                  if (confirm(`Remove ${feed.sourceName}?`)) remove.mutate(feed.id)
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function FeedRow({
  feed,
  refreshing,
  onRefresh,
  onToggle,
  onRemove
}: {
  feed: Feed
  refreshing: boolean
  onRefresh: () => void
  onToggle: () => void
  onRemove: () => void
}): JSX.Element {
  return (
    <Card className="flex items-start justify-between gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h4 className="truncate font-semibold">{feed.title}</h4>
          <Badge tone={HEALTH_TONE[feed.health]}>{feed.health}</Badge>
          {!feed.enabled && <Badge tone="neutral">disabled</Badge>}
        </div>
        <p className="truncate text-xs text-muted">{feed.feedUrl}</p>
        <p className="mt-1 text-xs text-muted">
          Last fetched {relativeTime(feed.lastFetchedAt)}
          {feed.lastError && <span className="text-danger"> · {feed.lastError}</span>}
        </p>
      </div>
      <div className="flex flex-shrink-0 items-center gap-2">
        <Button variant="secondary" onClick={onRefresh} disabled={refreshing}>
          <RefreshCw className="h-4 w-4" aria-hidden />
          {refreshing ? '…' : 'Refresh'}
        </Button>
        <Button variant="ghost" onClick={onToggle}>
          {feed.enabled ? (
            <PowerOff className="h-4 w-4" aria-hidden />
          ) : (
            <Power className="h-4 w-4" aria-hidden />
          )}
          {feed.enabled ? 'Disable' : 'Enable'}
        </Button>
        <Button variant="danger" onClick={onRemove}>
          <Trash2 className="h-4 w-4" aria-hidden />
          Remove
        </Button>
      </div>
    </Card>
  )
}
