import { z } from 'zod'

/** ISO-8601 timestamp string. */
export const isoTimestamp = z.string().datetime({ offset: true })

/** Non-empty trimmed string helper. */
export const nonEmpty = z.string().trim().min(1)

/** Absolute http(s) URL. Rejects other schemes at the schema level. */
export const httpUrl = z
  .string()
  .trim()
  .url()
  .refine((u) => /^https?:\/\//i.test(u), { message: 'Must be an http(s) URL' })

export const schemaVersion = z.number().int().nonnegative()

export type IsoTimestamp = z.infer<typeof isoTimestamp>
