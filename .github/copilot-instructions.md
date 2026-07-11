# Copilot instructions for Narrato

## Project status

Narrato is **pre-implementation**. The repository currently contains only `README.md` and `.gitignore` — there is no source code, `package.json`, or build tooling yet. The product is defined by an approved design plan (`plan.md`, maintained in the working session). Treat the decisions below as **binding**: they were reached deliberately and should not be re-litigated or silently changed. If a task appears to require reversing one, surface it explicitly first.

Because scaffolding does not exist yet, **do not invent build/test/lint commands or npm scripts**. Add them to this file as they are actually created.

## What Narrato is

A cross-platform (Windows, macOS, Linux) **single-user Electron desktop app** that turns trusted blog content into reviewable, professional LinkedIn document posts. Flow: ingest RSS/Atom feeds and manual article URLs → extract readable article text → generate a grounded, editable draft (caption + 5–9 slide carousel) via the GitHub Copilot SDK → export a 4:5 portrait PDF carousel plus 1080×1350 PNG previews → hand off to LinkedIn manually (copy caption, reveal PDF, open composer).

It is **not** a web scraper, a general-purpose slide designer, or an automated social publisher.

## Intended stack (wire up at scaffold time)

- **Electron** + **electron-vite** (unified main/preload/renderer), **electron-builder** for NSIS/DMG/AppImage.
- **React** + **TypeScript (strict)** renderer; **Tailwind CSS** with system/light/dark app themes.
- **Zod** for shared runtime schemas; **TanStack Query** for IPC-backed data; **Zustand** only for transient Post Studio (editor) state.
- **SQLite** (native driver) as the index; **Vitest** + **ESLint/Prettier** for quality.

When you add these, document the real commands here — including how to run a **single test**, not just the full suite.

## Architecture (the big picture)

Three trust zones, strictly separated:

1. **Main process (Node)** owns all privileged work: SQLite + migrations, feed/article HTTP + extraction, the filesystem artifact service, Copilot SDK lifecycle, auth/model diagnostics, and a hidden export window for PNG/PDF rendering. Organize as services (e.g. Feed, Content, Auth, Generation, Slide/Export, Store).
2. **Preload bridge** exposes a **narrow, typed, Zod-validated API** grouped by domain (feeds, articles, drafts, generation, export, settings, auth). Never expose raw `ipcRenderer`, filesystem paths, DB handles, or shell strings. Validate on both sides and authorize by sender frame.
3. **Renderer (React)** has tabs: **Feed, Post Studio, Posts, Feeds, Settings**. It holds only UI state; all durable changes go through typed IPC commands. The renderer never sees SQL.

**Storage split:** SQLite is the searchable *index*; the filesystem is the durable *artifact store*. One folder per post under Electron `app.getPath('userData')` (this already yields the correct `%APPDATA%`/`~/Library`/`~/.config` location — do not hand-roll home-directory paths). Writes are atomic (temp file → rename → DB transaction) and startup reconciles the index against post folders.

**Shared slide components:** the same React slide components render both the live editor preview and the hidden export window, so "what you edit is what exports."

## Non-obvious conventions and hard rules

These are easy to get wrong and are explicitly decided:

- **LLM = GitHub Copilot SDK only.** Do **not** introduce GitHub Models inference, BYOK, Ollama, or other providers in the MVP. Keep SDK usage behind a narrow `GenerationGateway` interface so it stays testable.
- **Never handle GitHub tokens.** Do not call `gh auth token`, copy a token into app state, implement GitHub's device-code exchange yourself, or encrypt a duplicated token with `safeStorage`. The Copilot SDK / Copilot CLI / GitHub CLI own credentials in the OS keychain. Narrato only *observes* auth status and *invokes* the supported Copilot login (OAuth device flow). Auth priority: check `gh auth status` first → SDK logged-in-user → offer Copilot device-flow sign-in.
- **Model selection comes from the subscription.** Populate model pickers from the SDK's `listModels()` — never hard-code a model list. Support a default plus optional per-task overrides; record the model used on each generation; fall back to the SDK default (with a non-blocking notice) if a chosen model disappears.
- **Model selection is text-only.** Slide PNGs and the PDF carousel are **deterministic Chromium renders** of slide HTML — no model is involved. Do not add a model picker to image/PDF export or imply one governs them. AI-generated imagery is out of scope.
- **Article text is untrusted data, not instructions.** Sanitize extracted HTML, render previews as inert content, and keep prompts free of executable tools.
- **Generation output is schema-validated.** Every draft/caption/slide response is validated with Zod; on failure do one constrained repair attempt, else surface a typed error and preserve the source. Drafts are always editable with section-level regeneration and bounded revision history — regeneration must never destroy the latest accepted structured draft.
- **Narrative structure is flexible.** "Problem → Why → Solution → How" is one archetype among several (explainer, checklist, trend→action); do not hard-code it as the only shape.
- **Network fetches are guarded.** `http(s)` only, with timeouts, redirect and body-size limits, content-type checks, cancellation, and blocking of loopback/link-local/private targets (SSRF). Feed auto-discovery inspects `<link rel="alternate">` only — no arbitrary site crawling.
- **Electron security baseline is mandatory:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, strict CSP, no navigation to remote content, deny unexpected popups/permissions/downloads, and open only approved `https:` LinkedIn URLs via `shell.openExternal`.
- **Don't store binaries or blobs in SQLite.** Index paths/metadata; PNGs, PDF, normalized source Markdown, and revision JSON live as files. Do not cache raw remote HTML in post folders by default — normalized Markdown is the grounding input.

## Post folder contract

Per post under `<userData>/posts/<post-id>-<slug>/`: `manifest.json` (schema version, checksums, model/template, revision/export pointers), `source.json` + `source.md`, `draft.json`, `caption.txt` (exact paste-ready caption, no Markdown), `transcript.md`, `carousel.pdf`, `slides/NN-*.png`, `assets/`, `revisions/NNNN.json`. This contract is versioned — keep it in sync with the code and migrations.

## MCP servers

Project-scoped servers are configured in `.vscode/mcp.json`:

- **context7** — query up-to-date GitHub Copilot SDK (and other library) docs during implementation. Prefer it over guessing SDK APIs; public search results for the SDK/endpoints have been unreliable.
- **playwright** — browser automation for end-to-end testing of the Electron renderer once UI exists.

## README

Product tagline: "Narrato — Narrate the web, own your feed." The README is currently a stub; keep it aligned with the plan as features land.
