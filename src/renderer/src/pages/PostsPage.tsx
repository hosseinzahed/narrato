import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  Pencil,
  Trash2
} from 'lucide-react'
import { client } from '../lib/client'
import { PageHeader } from '../components/Layout'
import { Badge, Button, Card, EmptyState, ErrorNotice, Spinner } from '../components/ui'
import { relativeTime, errorMessage } from '../lib/format'
import { useStudioStore } from '../store/studio'
import type { Post, PostStatus } from '@shared/domain/draft'

const STATUS_ORDER: PostStatus[] = ['draft', 'ready', 'published', 'archived']
const STATUS_TONE: Record<PostStatus, 'accent' | 'success' | 'neutral' | 'warning'> = {
  draft: 'accent',
  ready: 'success',
  published: 'neutral',
  archived: 'warning'
}

export function PostsPage(): JSX.Element {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const setActivePostId = useStudioStore((s) => s.setActivePostId)
  const postsQuery = useQuery({ queryKey: ['posts'], queryFn: client.posts.list })

  const invalidate = (): void => void queryClient.invalidateQueries({ queryKey: ['posts'] })

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: PostStatus }) =>
      client.posts.setStatus(id, status),
    onSuccess: invalidate
  })
  const remove = useMutation({
    mutationFn: (id: string) => client.posts.remove(id),
    onSuccess: invalidate
  })
  const reveal = useMutation({
    mutationFn: (id: string) =>
      client.posts.prepareHandoff(id).then((h) => client.system.openPath(h.postFolder))
  })

  const open = (id: string): void => {
    setActivePostId(id)
    navigate('/studio')
  }

  const posts = postsQuery.data ?? []
  const grouped = STATUS_ORDER.map((status) => ({
    status,
    items: posts.filter((p) => p.status === status)
  }))

  return (
    <div>
      <PageHeader title="Posts" subtitle="Everything you've generated, by lifecycle stage" />
      <div className="space-y-6 p-6">
        {postsQuery.isLoading ? (
          <Spinner label="Loading posts…" />
        ) : postsQuery.isError ? (
          <ErrorNotice message={errorMessage(postsQuery.error)} />
        ) : posts.length === 0 ? (
          <EmptyState
            title="No posts yet"
            hint="Generate a post from the Feed tab to see it here."
            action={
              <Button variant="primary" onClick={() => navigate('/')}>
                <ArrowRight className="h-4 w-4" aria-hidden />
                Go to Feed
              </Button>
            }
          />
        ) : (
          grouped.map(
            (group) =>
              group.items.length > 0 && (
                <section key={group.status} className="space-y-3">
                  <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted">
                    {group.status}
                    <Badge tone={STATUS_TONE[group.status]}>{group.items.length}</Badge>
                  </h3>
                  <div className="grid gap-3">
                    {group.items.map((post) => (
                      <PostRow
                        key={post.id}
                        post={post}
                        onOpen={() => open(post.id)}
                        onReveal={() => reveal.mutate(post.id)}
                        onMarkPublished={() =>
                          setStatus.mutate({ id: post.id, status: 'published' })
                        }
                        onArchive={() => setStatus.mutate({ id: post.id, status: 'archived' })}
                        onDelete={() => {
                          if (confirm('Delete this post and its folder?')) remove.mutate(post.id)
                        }}
                      />
                    ))}
                  </div>
                </section>
              )
          )
        )}
        {reveal.isError && <ErrorNotice message={errorMessage(reveal.error)} />}
      </div>
    </div>
  )
}

function PostRow({
  post,
  onOpen,
  onReveal,
  onMarkPublished,
  onArchive,
  onDelete
}: {
  post: Post
  onOpen: () => void
  onReveal: () => void
  onMarkPublished: () => void
  onArchive: () => void
  onDelete: () => void
}): JSX.Element {
  return (
    <Card className="flex items-start justify-between gap-4">
      <div className="min-w-0 flex-1">
        <h4 className="truncate text-base font-semibold">
          {post.draft.slides[0]?.title ?? post.draft.summary}
        </h4>
        <p className="mt-1 line-clamp-1 text-sm text-muted">{post.draft.summary}</p>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted">
          <Badge tone="neutral">{post.template}</Badge>
          <span>updated {relativeTime(post.updatedAt)}</span>
          {post.publishedUrl && (
            <a href={post.publishedUrl} className="text-accent underline">
              <ExternalLink className="mr-1 inline h-3 w-3" aria-hidden />
              view on LinkedIn
            </a>
          )}
        </div>
      </div>
      <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={onOpen}>
          <Pencil className="h-4 w-4" aria-hidden />
          Open
        </Button>
        <Button variant="ghost" onClick={onReveal}>
          <FolderOpen className="h-4 w-4" aria-hidden />
          Reveal folder
        </Button>
        {post.status !== 'published' && (
          <Button variant="ghost" onClick={onMarkPublished}>
            <CheckCircle2 className="h-4 w-4" aria-hidden />
            Mark published
          </Button>
        )}
        {post.status !== 'archived' && (
          <Button variant="ghost" onClick={onArchive}>
            <Archive className="h-4 w-4" aria-hidden />
            Archive
          </Button>
        )}
        <Button variant="danger" onClick={onDelete}>
          <Trash2 className="h-4 w-4" aria-hidden />
          Delete
        </Button>
      </div>
    </Card>
  )
}
