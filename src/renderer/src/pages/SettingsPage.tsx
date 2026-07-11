import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, FolderOpen, Github, RefreshCw, Save } from 'lucide-react'
import { client } from '../lib/client'
import { PageHeader } from '../components/Layout'
import { Badge, Button, Card, ErrorNotice, Field, Select, Spinner, TextInput } from '../components/ui'
import { formatBytes, errorMessage } from '../lib/format'
import { useTheme } from '../lib/theme'
import type { Settings, ThemeMode, EmojiLevel, TemplateId } from '@shared/domain/settings'

const THEMES: ThemeMode[] = ['system', 'light', 'dark']
const EMOJI: EmojiLevel[] = ['none', 'subtle', 'expressive']
const TEMPLATES: TemplateId[] = ['clean', 'bold', 'editorial']

type EditableSettings = Pick<
  Settings,
  | 'branding'
  | 'styleProfile'
  | 'defaultModel'
  | 'modelSelection'
  | 'defaultTemplate'
  | 'refreshIntervalMinutes'
>

function editableSettings(settings: Settings): EditableSettings {
  return {
    branding: settings.branding,
    styleProfile: settings.styleProfile,
    defaultModel: settings.defaultModel,
    modelSelection: settings.modelSelection,
    defaultTemplate: settings.defaultTemplate,
    refreshIntervalMinutes: settings.refreshIntervalMinutes
  }
}

function sameSettings(a: EditableSettings | null, b: EditableSettings | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function clampNumber(value: string, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number(value) || min))
}

function isHexColor(value: string): boolean {
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value)
}

export function SettingsPage(): JSX.Element {
  const queryClient = useQueryClient()
  const { theme, setTheme } = useTheme()
  const [draft, setDraft] = useState<EditableSettings | null>(null)

  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: client.settings.get })
  const storageQuery = useQuery({ queryKey: ['storage'], queryFn: client.system.getStorageInfo })
  const authQuery = useQuery({ queryKey: ['auth'], queryFn: client.auth.status })
  const modelsQuery = useQuery({ queryKey: ['models'], queryFn: () => client.auth.listModels() })

  const update = useMutation({
    mutationFn: (patch: Parameters<typeof client.settings.update>[0]) =>
      client.settings.update(patch),
    onSuccess: (saved) => {
      queryClient.setQueryData(['settings'], saved)
      setDraft(editableSettings(saved))
    }
  })

  const signIn = useMutation({
    mutationFn: () => client.auth.signIn(),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['auth'] })
  })

  const settings = settingsQuery.data
  const baseline = settings ? editableSettings(settings) : null
  const isDirty = !sameSettings(draft, baseline)
  const models = modelsQuery.data?.models ?? []

  useEffect(() => {
    if (settingsQuery.data) setDraft(editableSettings(settingsQuery.data))
  }, [settingsQuery.data])

  const updateDraft = (patch: Partial<EditableSettings>): void => {
    setDraft((current) => (current ? { ...current, ...patch } : current))
  }

  const updateBranding = (patch: Partial<Settings['branding']>): void => {
    setDraft((current) =>
      current ? { ...current, branding: { ...current.branding, ...patch } } : current
    )
  }

  const updateStyleProfile = (patch: Partial<Settings['styleProfile']>): void => {
    setDraft((current) =>
      current ? { ...current, styleProfile: { ...current.styleProfile, ...patch } } : current
    )
  }

  const updateModelSelection = (patch: Partial<Settings['modelSelection']>): void => {
    setDraft((current) =>
      current
        ? { ...current, modelSelection: { ...current.modelSelection, ...patch } }
        : current
    )
  }

  const saveDraft = (): void => {
    if (!draft || !isDirty) return
    update.mutate(draft)
  }

  if (!settings || !draft) {
    return (
      <div>
        <PageHeader title="Settings" />
        <div className="p-6">
          {settingsQuery.isError ? (
            <ErrorNotice message={errorMessage(settingsQuery.error)} />
          ) : (
            <Spinner label="Loading settings…" />
          )}
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Theme, style, models, and storage"
        actions={
          <>
            {update.isError && (
              <span className="text-xs text-danger">{errorMessage(update.error)}</span>
            )}
            {update.isSuccess && !isDirty && (
              <span className="inline-flex items-center gap-1 text-xs text-success">
                <CheckCircle2 className="h-4 w-4" />
                Saved
              </span>
            )}
            {isDirty && <span className="text-xs text-muted">Unsaved changes</span>}
            <Button
              variant="primary"
              onClick={saveDraft}
              disabled={!isDirty || update.isPending}
            >
              <Save className="h-4 w-4" />
              {update.isPending ? 'Saving…' : 'Save'}
            </Button>
          </>
        }
      />
      <div className="mx-auto max-w-3xl space-y-4 p-6">
        {/* Appearance */}
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold">Appearance</h3>
          <Field label="App theme">
            <Select
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemeMode)}
              className="max-w-[10rem]"
            >
              {THEMES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
        </Card>

        {/* Copilot & models */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Copilot & model</h3>
            <div className="flex items-center gap-2">
              {authQuery.data && (
                <Badge tone={authQuery.data.state === 'ready' ? 'success' : 'warning'}>
                  {authQuery.data.state}
                </Badge>
              )}
              <Button
                variant="ghost"
                onClick={() => {
                  void queryClient.invalidateQueries({ queryKey: ['auth'] })
                  void queryClient.invalidateQueries({ queryKey: ['models'] })
                }}
              >
                <RefreshCw className="h-4 w-4" />
                Refresh
              </Button>
            </div>
          </div>
          {authQuery.data?.message && <p className="text-sm text-muted">{authQuery.data.message}</p>}
          {authQuery.data && authQuery.data.state !== 'ready' && (
            <Button variant="primary" onClick={() => signIn.mutate()} disabled={signIn.isPending}>
              <Github className="h-4 w-4" />
              {signIn.isPending ? 'Checking…' : 'Sign in with GitHub'}
            </Button>
          )}
          {signIn.isError && <ErrorNotice message={errorMessage(signIn.error)} />}

          <Field label="Default generation model" hint="Sourced from your GitHub Copilot subscription.">
            <Select
              value={draft.defaultModel ?? ''}
              onChange={(e) => updateDraft({ defaultModel: e.target.value || null })}
              disabled={modelsQuery.isLoading || models.length === 0}
              className="max-w-md"
            >
              <option value="">Recommended default</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>

          <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-medium">Per-task model overrides</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {(['outline', 'caption', 'slides'] as const).map((task) => (
                <Field key={task} label={task}>
                  <Select
                    value={draft.modelSelection[task] ?? ''}
                    onChange={(e) => updateModelSelection({ [task]: e.target.value || null })}
                    disabled={models.length === 0}
                  >
                    <option value="">Use default</option>
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">
              Model selection applies only to text generation. PDF and PNG exports are deterministic
              renders and use no model.
            </p>
          </details>
        </Card>

        {/* Branding */}
        <BrandingSection branding={draft.branding} onChange={updateBranding} />

        {/* Style profile */}
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold">Style profile</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Audience">
              <TextInput
                value={draft.styleProfile.audience}
                onChange={(e) => updateStyleProfile({ audience: e.target.value })}
                className="max-w-sm"
              />
            </Field>
            <Field label="Voice">
              <TextInput
                value={draft.styleProfile.voice}
                onChange={(e) => updateStyleProfile({ voice: e.target.value })}
                className="max-w-sm"
              />
            </Field>
            <Field label="Emoji level">
              <Select
                value={draft.styleProfile.emojiLevel}
                onChange={(e) => updateStyleProfile({ emojiLevel: e.target.value as EmojiLevel })}
                className="max-w-[10rem]"
              >
                {EMOJI.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Hashtag count">
              <TextInput
                type="number"
                min={0}
                max={10}
                value={draft.styleProfile.hashtagCount}
                onChange={(e) =>
                  updateStyleProfile({ hashtagCount: clampNumber(e.target.value, 0, 10) })
                }
                className="max-w-[7rem]"
              />
            </Field>
            <Field label="Link placement">
              <Select
                value={draft.styleProfile.linkPlacement}
                onChange={(e) =>
                  updateStyleProfile({
                    linkPlacement: e.target.value as Settings['styleProfile']['linkPlacement']
                  })
                }
                className="max-w-xs"
              >
                <option value="first_comment">Link in first comment</option>
                <option value="in_post">Link in post</option>
              </Select>
            </Field>
            <Field label="Default template">
              <Select
                value={draft.defaultTemplate}
                onChange={(e) => updateDraft({ defaultTemplate: e.target.value as TemplateId })}
                className="max-w-[10rem]"
              >
                {TEMPLATES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </Card>

        {/* Feeds */}
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold">Feeds</h3>
          <Field label="Refresh interval (minutes, 0 = manual)">
            <TextInput
              type="number"
              min={0}
              max={1440}
              value={draft.refreshIntervalMinutes}
              onChange={(e) =>
                updateDraft({ refreshIntervalMinutes: clampNumber(e.target.value, 0, 1440) })
              }
              className="max-w-[7rem]"
            />
          </Field>
        </Card>

        {/* Storage */}
        <Card className="space-y-2">
          <h3 className="text-sm font-semibold">Storage</h3>
          {storageQuery.data ? (
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Location</span>
                <span className="truncate pl-4">{storageQuery.data.userDataPath}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Posts</span>
                <span>{storageQuery.data.postCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Used</span>
                <span>{formatBytes(storageQuery.data.bytesUsed)}</span>
              </div>
              <Button
                variant="secondary"
                className="mt-2"
                onClick={() => void client.system.openPath(storageQuery.data!.userDataPath)}
              >
                <FolderOpen className="h-4 w-4" />
                Open data folder
              </Button>
            </div>
          ) : (
            <Spinner />
          )}
        </Card>
      </div>
    </div>
  )
}

function BrandingSection({
  branding,
  onChange
}: {
  branding: Settings['branding']
  onChange: (patch: Partial<Settings['branding']>) => void
}): JSX.Element {
  return (
    <Card className="space-y-3">
      <h3 className="text-sm font-semibold">Branding</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Author name">
          <TextInput
            value={branding.authorName}
            onChange={(e) => onChange({ authorName: e.target.value })}
            className="max-w-sm"
          />
        </Field>
        <Field label="Author handle">
          <TextInput
            value={branding.authorHandle}
            onChange={(e) => onChange({ authorHandle: e.target.value })}
            className="max-w-sm"
          />
        </Field>
        <Field label="Accent colour" hint="Used on exported slide templates.">
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={isHexColor(branding.accentColor) ? branding.accentColor : '#2563eb'}
              onChange={(e) => onChange({ accentColor: e.target.value })}
              className="h-9 w-12 rounded border border-border"
            />
            <TextInput
              value={branding.accentColor}
              onChange={(e) => onChange({ accentColor: e.target.value })}
              className="max-w-[8rem]"
            />
          </div>
        </Field>
      </div>
    </Card>
  )
}
