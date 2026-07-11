import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, ChevronRight, ExternalLink, FileDown, Save, Sparkles, X } from 'lucide-react'
import { client } from '../lib/client'
import { PageHeader } from '../components/Layout'
import { SlidePreview } from '../components/SlidePreview'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorNotice,
  Field,
  Spinner,
  TextArea,
  TextInput,
  cx
} from '../components/ui'
import { errorMessage } from '../lib/format'
import { useStudioStore } from '../store/studio'
import type { Post, Slide } from '@shared/domain/draft'
import type { TemplateId } from '@shared/domain/settings'

const FOLD_CHARS = 140
const CAPTION_LIMIT = 3000
const TEMPLATES: TemplateId[] = ['clean', 'bold', 'editorial']

export function StudioPage(): JSX.Element {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const activePostId = useStudioStore((s) => s.activePostId)
  const setActivePostId = useStudioStore((s) => s.setActivePostId)

  const postsQuery = useQuery({ queryKey: ['posts'], queryFn: client.posts.list })
  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: client.settings.get })

  const postQuery = useQuery({
    queryKey: ['post', activePostId],
    queryFn: () => client.posts.get(activePostId as string),
    enabled: !!activePostId
  })

  // Local editable copy of the post, seeded whenever the loaded post changes.
  const [post, setPost] = useState<Post | null>(null)
  const [selectedSlide, setSelectedSlide] = useState(0)
  useEffect(() => {
    if (postQuery.data) {
      setPost(postQuery.data)
      setSelectedSlide(0)
    }
  }, [postQuery.data])

  const save = useMutation({
    mutationFn: (p: Post) => client.posts.save(p),
    onSuccess: (saved) => {
      setPost(saved)
      void queryClient.invalidateQueries({ queryKey: ['posts'] })
    }
  })

  const regenerate = useMutation({
    mutationFn: (section: 'all' | 'hooks' | 'caption' | 'outline' | 'slide') =>
      client.generation.regenerate({
        postId: post!.id,
        section,
        ...(section === 'slide' && post ? { slideId: post.draft.slides[selectedSlide]?.id } : {})
      }),
    onSuccess: (updated) => {
      setPost(updated)
      void queryClient.invalidateQueries({ queryKey: ['post', updated.id] })
    }
  })

  const doExport = useMutation({
    mutationFn: () => client.generation.export(post!.id),
    onSuccess: (updated) => {
      setPost(updated)
      void queryClient.invalidateQueries({ queryKey: ['posts'] })
    }
  })

  const handoff = useMutation({ mutationFn: () => client.posts.prepareHandoff(post!.id) })

  if (!activePostId) {
    const drafts = postsQuery.data ?? []
    return (
      <div>
        <PageHeader title="Post Studio" subtitle="Edit and export a generated carousel" />
        <div className="p-6">
          {drafts.length === 0 ? (
            <EmptyState
              title="No post open"
              hint="Generate a post from the Feed tab, then it opens here for editing."
              action={
                <Button variant="primary" onClick={() => navigate('/')}>
                  <ArrowRight className="h-4 w-4" aria-hidden />
                  Go to Feed
                </Button>
              }
            />
          ) : (
            <Card className="space-y-2">
              <p className="text-sm text-muted">Open a recent post:</p>
              {drafts.slice(0, 10).map((p) => (
                <button
                  key={p.id}
                  onClick={() => setActivePostId(p.id)}
                  className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2 text-left text-sm hover:bg-surface-2"
                >
                  <span className="truncate">{p.draft.slides[0]?.title ?? p.draft.summary}</span>
                  <span className="flex items-center gap-2">
                    <Badge tone="neutral">{p.status}</Badge>
                    <ChevronRight className="h-4 w-4 text-muted" aria-hidden />
                  </span>
                </button>
              ))}
            </Card>
          )}
        </div>
      </div>
    )
  }

  if (postQuery.isLoading || !post) {
    return (
      <div>
        <PageHeader title="Post Studio" />
        <div className="p-6">
          {postQuery.isError ? (
            <ErrorNotice message={errorMessage(postQuery.error)} />
          ) : (
            <Spinner label="Loading post…" />
          )}
        </div>
      </div>
    )
  }

  const accent = settingsQuery.data?.branding.accentColor ?? '#2563eb'
  const authorName = settingsQuery.data?.branding.authorName ?? ''
  const draft = post.draft
  const currentSlide = draft.slides[selectedSlide]

  const updateDraft = (mut: (p: Post) => Post): void => setPost((prev) => (prev ? mut(prev) : prev))

  const setSlideField = (field: keyof Slide, value: string): void =>
    updateDraft((p) => ({
      ...p,
      draft: {
        ...p.draft,
        slides: p.draft.slides.map((s, i) => (i === selectedSlide ? { ...s, [field]: value } : s))
      }
    }))

  const busy = regenerate.isPending || save.isPending || doExport.isPending

  return (
    <div>
      <PageHeader
        title="Post Studio"
        subtitle={post.status === 'ready' ? 'Ready to publish' : 'Draft'}
        actions={
          <>
            <Button variant="ghost" onClick={() => setActivePostId(null)}>
              <X className="h-4 w-4" aria-hidden />
              Close
            </Button>
            <Button variant="secondary" onClick={() => save.mutate(post)} disabled={busy}>
              <Save className="h-4 w-4" aria-hidden />
              {save.isPending ? 'Saving…' : 'Save'}
            </Button>
            <Button variant="primary" onClick={() => doExport.mutate()} disabled={busy}>
              <FileDown className="h-4 w-4" aria-hidden />
              {doExport.isPending ? 'Exporting…' : 'Export PDF'}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 p-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          {(regenerate.isError || save.isError || doExport.isError) && (
            <ErrorNotice message={errorMessage(regenerate.error || save.error || doExport.error)} />
          )}

          {/* Regenerate toolbar */}
          <Card className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">Regenerate:</span>
            {(['all', 'hooks', 'caption', 'outline', 'slide'] as const).map((section) => (
              <Button
                key={section}
                variant="secondary"
                onClick={() => regenerate.mutate(section)}
                disabled={busy}
              >
                <Sparkles className="h-4 w-4" aria-hidden />
                {regenerate.isPending && regenerate.variables === section ? '…' : section}
              </Button>
            ))}
            <span className="ml-auto text-xs text-muted">
              {draft.archetype} · model {post.model ?? 'default'}
            </span>
          </Card>

          {/* Hooks */}
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">Hook (first line)</h3>
            <div className="space-y-2">
              {draft.hookVariants.map((hook, i) => (
                <button
                  key={i}
                  onClick={() =>
                    updateDraft((p) => ({ ...p, draft: { ...p.draft, selectedHookIndex: i } }))
                  }
                  className={cx(
                    'block w-full rounded-lg border px-3 py-2 text-left text-sm transition',
                    draft.selectedHookIndex === i
                      ? 'border-accent bg-accent/10'
                      : 'border-border hover:bg-surface-2'
                  )}
                >
                  {hook}
                </button>
              ))}
            </div>
          </Card>

          {/* Caption */}
          <CaptionEditor
            caption={draft.caption}
            onChange={(caption) => updateDraft((p) => ({ ...p, draft: { ...p.draft, caption } }))}
            hashtags={draft.hashtags}
          />

          {/* Slide strip */}
          <Card className="space-y-3">
            <h3 className="text-sm font-semibold">Slides ({draft.slides.length})</h3>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {draft.slides.map((s, i) => (
                <button
                  key={s.id}
                  onClick={() => setSelectedSlide(i)}
                  className={cx(
                    'flex h-16 w-14 flex-shrink-0 flex-col items-center justify-center rounded-lg border text-xs transition',
                    i === selectedSlide
                      ? 'border-accent bg-accent/10'
                      : 'border-border hover:bg-surface-2'
                  )}
                >
                  <span className="font-bold">{i + 1}</span>
                  <span className="text-[10px] text-muted">{s.type}</span>
                </button>
              ))}
            </div>

            {currentSlide && (
              <div className="space-y-3">
                <Field label="Title">
                  <TextInput
                    value={currentSlide.title}
                    maxLength={90}
                    onChange={(e) => setSlideField('title', e.target.value)}
                  />
                </Field>
                <Field label="Body" hint={`${currentSlide.body.length}/320`}>
                  <TextArea
                    rows={4}
                    value={currentSlide.body}
                    maxLength={320}
                    onChange={(e) => setSlideField('body', e.target.value)}
                  />
                </Field>
                <Field label="Accent label">
                  <TextInput
                    value={currentSlide.accent ?? ''}
                    maxLength={40}
                    onChange={(e) => setSlideField('accent', e.target.value)}
                  />
                </Field>
              </div>
            )}
          </Card>

          {/* Handoff */}
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">Publish to LinkedIn</h3>
            <p className="text-sm text-muted">
              Copies the caption, reveals the exported PDF, and opens LinkedIn so you can upload the
              document manually.
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                onClick={() => handoff.mutate()}
                disabled={handoff.isPending || post.status !== 'ready'}
              >
                <ExternalLink className="h-4 w-4" aria-hidden />
                {handoff.isPending ? 'Preparing…' : 'Copy caption & open LinkedIn'}
              </Button>
              {post.status !== 'ready' && (
                <span className="text-xs text-muted">Export a PDF first.</span>
              )}
            </div>
            {handoff.isError && <ErrorNotice message={errorMessage(handoff.error)} />}
            {handoff.data && (
              <p className="text-xs text-success">Caption copied. PDF: {handoff.data.pdfPath}</p>
            )}
          </Card>
        </div>

        {/* Live preview */}
        <div className="space-y-3">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Preview</h3>
              <select
                value={post.template}
                onChange={(e) =>
                  updateDraft((p) => ({ ...p, template: e.target.value as TemplateId }))
                }
                className="rounded-lg border border-border bg-surface px-2 py-1 text-xs"
              >
                {TEMPLATES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            {currentSlide && (
              <SlidePreview
                slide={currentSlide}
                index={selectedSlide}
                total={draft.slides.length}
                accent={accent}
                template={post.template}
                authorName={authorName}
              />
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function CaptionEditor({
  caption,
  hashtags,
  onChange
}: {
  caption: string
  hashtags: string[]
  onChange: (value: string) => void
}): JSX.Element {
  const firstLine = useMemo(() => caption.split('\n')[0] ?? '', [caption])
  const overLimit = caption.length > CAPTION_LIMIT
  return (
    <Card className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Caption</h3>
        <span className={cx('text-xs', overLimit ? 'text-danger' : 'text-muted')}>
          {caption.length}/{CAPTION_LIMIT}
        </span>
      </div>
      <div className="rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">
        Fold preview (~{FOLD_CHARS} chars):{' '}
        <span className="text-fg">{firstLine.slice(0, FOLD_CHARS)}</span>
        {firstLine.length > FOLD_CHARS && <span className="text-accent"> …see more</span>}
      </div>
      <TextArea rows={8} value={caption} onChange={(e) => onChange(e.target.value)} />
      {hashtags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {hashtags.map((h) => (
            <Badge key={h} tone="accent">
              {h.startsWith('#') ? h : `#${h}`}
            </Badge>
          ))}
        </div>
      )}
    </Card>
  )
}
