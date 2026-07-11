import { z } from 'zod'
import { isoTimestamp, nonEmpty, schemaVersion } from './common'
import { templateId } from './settings'

export const DRAFT_SCHEMA_VERSION = 1

/** Narrative shape chosen for an article; not a single fixed formula. */
export const narrativeArchetype = z.enum([
  'problem_solution', // Problem -> Why -> Solution -> How
  'explainer', // Key insights / concept explainer
  'checklist', // Step-by-step / checklist
  'trend_action' // Trend -> implications -> recommended action
])
export type NarrativeArchetype = z.infer<typeof narrativeArchetype>

/** A single evidence anchor extracted from the source article. */
export const evidence = z.object({
  id: z.string().min(1),
  /** Short supporting quote or fact from the article. */
  quote: nonEmpty.max(600)
})
export type Evidence = z.infer<typeof evidence>

export const slideType = z.enum([
  'cover',
  'context',
  'why',
  'insight',
  'solution',
  'how',
  'example',
  'takeaway'
])
export type SlideType = z.infer<typeof slideType>

export const slide = z.object({
  id: z.string().min(1),
  type: slideType,
  title: nonEmpty.max(90),
  body: z.string().trim().max(320),
  /** Optional short accent/eyebrow label. */
  accent: z.string().trim().max(40).nullable().default(null),
  /** Evidence ids grounding this slide's claims. */
  evidenceRefs: z.array(z.string()).default([])
})
export type Slide = z.infer<typeof slide>

/** The editable, schema-versioned representation of a generated post. */
export const draft = z.object({
  schemaVersion: schemaVersion,
  summary: nonEmpty.max(280),
  archetype: narrativeArchetype,
  /** Three first-line hook candidates; user selects one. */
  hookVariants: z.array(nonEmpty.max(220)).min(1).max(3),
  selectedHookIndex: z.number().int().min(0),
  /** Full caption body (excludes the hook's leading line duplication). */
  caption: nonEmpty.max(3000),
  hashtags: z.array(z.string().regex(/^#?[\p{L}0-9_]+$/u)).max(10),
  cta: z.string().trim().max(280),
  emoji: z.string().max(8).default(''),
  slides: z.array(slide).min(3).max(9),
  evidence: z.array(evidence).default([])
})
export type Draft = z.infer<typeof draft>

/**
 * The strict shape we ask the model to return. Kept separate from {@link draft}
 * so we can validate raw model output before assigning ids/defaults.
 */
export const generatedDraft = draft
  .omit({ schemaVersion: true, selectedHookIndex: true })
  .extend({
    hookVariants: z.array(nonEmpty.max(220)).min(1).max(3)
  })
export type GeneratedDraft = z.infer<typeof generatedDraft>

export const postStatus = z.enum(['draft', 'ready', 'published', 'archived'])
export type PostStatus = z.infer<typeof postStatus>

export const post = z.object({
  id: z.string().uuid(),
  articleId: z.string().uuid(),
  /** Folder name (relative to <userData>/posts). */
  folder: nonEmpty,
  template: templateId,
  status: postStatus,
  /** Model id used for the most recent full generation. */
  model: z.string().nullable(),
  draft: draft,
  createdAt: isoTimestamp,
  updatedAt: isoTimestamp,
  publishedUrl: z.string().url().nullable()
})
export type Post = z.infer<typeof post>

/** Which part of a draft to regenerate without disturbing the rest. */
export const regenerateSection = z.enum(['all', 'hooks', 'caption', 'outline', 'slide'])
export type RegenerateSection = z.infer<typeof regenerateSection>
