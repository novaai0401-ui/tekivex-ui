# Changelog

All notable changes to TekiVex UI will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [5.3.2] — 2026-12-25

No code changes. This release updates the page npm shows.

### Fixed
- **README:** the data grid example works. The old one passed `rows` instead of `data` and had no `rowKey`.
- **README:** removed a table that wrongly said MUI X and AG Grid charge for CSV export.

### Changed
- **README** now leads with the data grid. The rest of the library reference moved to `docs/library.md`.
- **npm description and keywords** name the data grid.

## [5.3.1] — 2026-12-24

Fixes for `TkxDataGrid`. If you use the built-in `avg`, `min` or `max` on data with blank cells, the numbers will change: they were wrong before.

### Fixed
- **`TkxDataGrid` averages and minimums ignore blank cells.** `null` and empty strings counted as 0 in the built-in `avg`, `min` and `max`, so one blank cell pulled an average down.
- **`TkxDataGrid` accessibility:**
  - A grouped grid now has the role `treegrid` (was `grid`), because its rows carry `aria-level`. Tests that find a grouped grid with `getByRole('grid')` need `treegrid`.
  - The filter row has a plain cell, not an empty header, above columns that have no filter.
  - The export button's name starts with its visible text: "Export CSV: …" (was "Export … as CSV").
- **`TkxDataGrid`** column headers follow the column's `align`. They were always left-aligned.

## [5.3.0] — 2026-12-24

Faster grouped and tree data in `TkxDataGrid`, a new audio player and media recorder, and a rebuilt video player.

**Before you upgrade.** No props or exports were removed, but two fixes change behaviour. They ship in a minor release as accessibility and security fixes, an exception to VERSIONING.md's rule that behaviour changes wait for a major:
- Six components have new accessible names, so tests or automation that find their controls by name may need updating. See "Label in Name" under Fixed.
- `TkxVideoPlayer` drops a `data:image/svg+xml` poster. See its entry under Fixed.

### Changed
- **MCP component catalog** (`tekivex-ui/mcp`) regenerated: it now describes `TkxAudioPlayer`, `TkxMediaRecorder` and the new `TkxVideoPlayer` props. The `mcp` entry budget goes from 63.8 KB to 67.0 KB.

### Added
- **`TkxMediaRecorder`** (new; Sprint 4 of `docs/media-plan.md`): records the microphone, the camera or the screen.
  - **Before recording:** a source switcher, microphone and camera pickers, a live level meter, a live preview, and permission and error states (permission denied, no device, device in use, insecure page, not supported).
  - **While recording:** a countdown, pause and resume, and a time limit that is announced.
  - **Screen:** system or tab sound and the microphone are mixed into one track. Stopping the share from the browser's bar keeps the recording.
  - **Output:** playback of the result, a download link with a cleaned file name, and `onComplete` with the `Blob`. With `timeslice`, `onDataAvailable` gets pieces while recording.
  - **Control and labels:** an imperative `ref` (`TkxMediaRecorderHandle`), a controls slot, and translatable `labels` (`DEFAULT_RECORDER_LABELS`).
  - It is 11.7 KB gzip on its own. The `index` entry budget goes from 263.0 KB to 271.0 KB (cjs) and from 256.5 KB to 264.0 KB (esm).
- **`useMediaRecorder`** (`tekivex-ui/headless`): the hook behind the recorder, with `pickRecorderMimeType`, `recordingExtension` and `isRecorderSupported`. It adds 4.4 KB gzip when imported alone; the `headless` entry budget goes from 42.0 KB to 45.0 KB.

- **`TkxAudioPlayer`** (new; Sprint 3 of `docs/media-plan.md`): an audio player for music, podcasts and voice notes, built on `useMediaPlayer`.
  - **Layouts:** `full` and `compact`.
  - **Playlists:** previous, next, repeat (off, all, one), shuffle and a track list.
  - **Seeking:** a waveform seek bar, from precomputed `peaks` or decoded from the file, plus chapters with a seeking list.
  - **Playback:** speed up to 3×, 15 s and 30 s skips, A-B repeat and a sleep timer (minutes, or the end of the track).
  - **Web Audio (only when asked for):** an equalizer (5 bands and presets by default, or your own bands) and a live visualizer.
  - **Lock screen:** Media Session controls, including next and previous track.
  - **Control and labels:** an imperative `ref` (`TkxAudioPlayerHandle`), slots and translatable `labels` (`DEFAULT_AUDIO_LABELS`).
  - **Helpers:** `computePeaks`, `resamplePeaks` and `decodeAudioPeaks` are exported for waveforms.
  - Docs: `docs/MEDIA.md`, and a demo page whose samples are generated in the browser.
  - It is 18.4 KB gzip on its own. The `index` entry budget goes from 252.8 KB to 263.0 KB (cjs) and from 246.3 KB to 256.5 KB (esm).
- **Shared media controls:** `src/components/media/controls.tsx` holds the icons, buttons and keyboard menu used by both players. They are no longer inside `TkxVideoPlayer`.

- **`TkxVideoPlayer` rebuilt on `useMediaPlayer`** (Sprint 2 of `docs/media-plan.md`). Earlier props keep working. New:
  - **Sources and playlists:** a quality menu for labelled sources, HLS and other streams through `engines`, and playlists (`playlist`, controlled `playlistIndex`, `autoAdvance`, `showPlaylist`).
  - **Playback:** scrub-bar previews (`thumbnails`: a sprite sheet or a function), A-B repeat (`allowLoopRange`) and frame stepping.
  - **Layout:** theater mode (`allowTheater`, controlled `theater`), a mini player (`miniPlayer`) and caption styling (`captionStyle`).
  - **Control:** controlled `volume` and `playbackRate`, an imperative `ref` (`TkxVideoPlayerHandle`), and slots (`controlsStart`, `controlsEnd`, `overlay`).
  - **Labels and events:** translatable `labels` (`DEFAULT_VIDEO_LABELS`), and `onSeeked`, `onLoadedMetadata`, `onError`, `onSourceChange` and `onMutedChange`.
  - Speed, quality and subtitles are now keyboard-operable menu buttons. The seek and volume sliders speak their values, and the player is a named region.
  - Docs: `docs/MEDIA.md`. TkxVideoPlayer is now 16.5 KB gzip on its own (was 7.3 KB), and the `useMediaPlayer` engine accounts for about 6 KB of that.

- **`useMediaPlayer`** (`tekivex-ui/headless`): a headless engine for any `<audio>` or `<video>` element, and the base for the media components planned in `docs/media-plan.md`. It handles playback, seeking, volume, rate, looping and A-B repeat, frame stepping, quality or fallback sources (switching keeps the time and play state), picture-in-picture, fullscreen and the OS media controls (Media Session). It reports autoplay blocks and media errors as codes. Volume, mute, rate and loop can be controlled or uncontrolled. Keyboard shortcuts can be remapped or turned off, and every spoken label can be translated. `getSeekSliderProps` and `getVolumeSliderProps` return complete ARIA sliders whose `aria-valuetext` reads, for example, "1 minute 23 seconds of 4 minutes 56 seconds". Media URLs are limited to http, https, blob and relative (`sanitizeMediaUrl`). Streaming engines plug in, so there is still no runtime dependency: `createHlsEngine(Hls)` wraps hls.js and steps aside where HLS plays natively. Docs: `docs/MEDIA.md`. The hook alone is 6.2 KB gzip; the `headless` entry budget goes from 36.8 KB to 42 KB, and a `headless-media` scenario budget is added.

### Fixed
- **`create-tekivex-app` 0.1.3** (published separately): both starter templates build again. They asked for tekivex-ui 2.x and 3.x, and neither passed its own `npm run build`. They now use 5.x.
  - `basic`: the first screen no longer shows a literal `\u2014`.
  - `secure`: fixed the type errors, and removed meta-tag headers that browsers ignore (`frame-ancestors`, `X-Content-Type-Options`). The README now says to set those as HTTP headers.
  - Removed the `lint` script, which had no ESLint to run, and a claim of WCAG AAA.
  - CI now scaffolds each template, builds it and opens it in a browser (`npm run test:starter`).
- **`TkxDataGrid` grouped rows now use virtual scrolling.** Before, `groupBy` drew every row: 10,000 rows took 1.4 to 2.1 s to appear in Chromium, and now take about 0.12 s. Like flat rows, this is automatic from 50 rows when `maxHeight` is set. Pass `virtualScroll={false}` to draw every row.
- **`TkxDataGrid` tree rows can be scrolled to the end with `virtualScroll`.** Only the first window of rows was reachable. Large trees with `maxHeight` now use virtual scrolling automatically.
- **`TkxDataGrid`:** `min` and `max` aggregates no longer overflow the call stack on very large groups, aggregates are no longer recomputed on every scroll, the toolbar counts data rows rather than group headers, and group headers and tree rows have an `aria-rowindex`.
- **`TkxVideoPlayer` fixes from the rebuild:**
  - The poster and subtitle track URLs were not sanitized; only the download link was. All media URLs now pass an allow-list. **Behaviour change:** a `data:image/svg+xml` poster is now dropped, like any SVG data URL in the library; raster `data:` posters still work.
  - The M key used a stale mute value, so it could mute but not unmute.
  - `onPause` fired on mount.
  - The picture-in-picture button was decided during render, which could cause a hydration mismatch.
  - The seek slider had no `aria-valuetext`.
  - Pressing Space on a control also toggled playback.

- **`TkxFileUpload`** left each file's upload-progress timer running after the component unmounted, so it kept setting state for up to a second. The timers are now stopped on unmount. In tests, a timer that fired after the test environment was torn down failed the run with `window is not defined`.
- **Label in Name (WCAG 2.5.3) on six components.** A control's accessible name now contains the text it shows. axe-core 4.14 checks this (`label-content-name-mismatch`) and flagged each of these, because their `aria-label` named only part of what was on screen. **Changed accessible names:** tests or automation that find these controls by name need updating.
  - `TkxFileUpload`: the dropzone has no `aria-label`. Its visible label and hint name it (it was the label alone, with the hint as a description).
  - `TkxStepper`: a clickable step has no `aria-label`. What it shows names it (step number, title, description).
  - `TkxOrgChart`: a node (`treeitem`) has no `aria-label`. Its card's text names it (label, sub-label, badge; the initials avatar is `aria-hidden`). A custom `renderNode` is now named by what it renders, so include the node's label in it.
  - `TkxMessageThread`: a reaction chip is "🎉 2, react with 🎉" (was "React 🎉 (2)").
  - `TkxColorPicker`: the trigger's name has the colour as the trigger shows it, in the chosen `format` (it always used hex).
  - `TkxCarousel`: the auto-play toggle is "Pause slide show" / "Play slide show" (was "Stop/Start automatic slide show"; it shows "Pause" / "Play").
  - axe-core goes to 4.14.1 and `dependabot.yml` no longer skips it. `tests/label-in-name.test.tsx` covers each fix.

### CI
- **Release tags point at the release commit.** `publish.yml` tagged whichever commit its run started from, so `v5.1.0` and `v5.2.0` landed on later merges (aee7ae9 and ad40ffa) after their first runs failed. `scripts/release-check.mjs` now finds the commit that set the version (walking master's first parents; the workflow checks out the full history) and the tag and GitHub release target it. A run started from a later commit publishes only when that commit changes nothing that can reach the package, because npm's provenance names the commit the run started from; otherwise it stops and lists the changed files. The release notes then say which commit was built.
- **`.github/dependabot.yml`** added. Weekly grouped update PRs for the library's dev tooling, the docs and landing sites, the `packages/` companions and GitHub Actions; monthly for the bundler-test apps. Each new release waits 3 days before Dependabot proposes it.
- **Bundler test apps updated** so CI's fresh installs stop pulling in vulnerable versions: esbuild 0.24 → 0.28, webpack-dev-server 5 → 6 (with webpack-cli 7), PostCSS overridden to 8.5 under Next.js 15, and `css-what` overridden to 8.1 under `html-webpack-plugin`. The bundler workflow runs on Node 22 (Node 20 reached end of life in April 2026, and webpack-dev-server 6 needs Node 22.15 or later).
- **Dependency batch.** Takes in the first round of Dependabot PRs in one change, each area built and tested:
  - Library dev tooling: ESLint 9 → 10 (`@eslint/js` and `globals` are now direct dev dependencies, and the two rules ESLint 10 added to `recommended`, `no-useless-assignment` and `preserve-caught-error`, stay off for now), Vitest 4 → 5 with `@vitest/coverage-v8` 5, `@testing-library/jest-dom` 6 → 8, `typescript-eslint` 8.76, Playwright 1.66 and other minor and patch updates. jsdom stays on 29: jsdom 30 and later need Node 22.22, while CI runs the tests on Node 20, and jsdom 31 also breaks Vitest's Blob reads and a fake-timer test. Playwright 1.66 installs Chromium 160, which has `document.modelContext` and an agent-side API, so the native WebMCP tests now run in CI instead of skipping. The compatibility table in `docs/WEBMCP.md` is regenerated from that run.
  - GitHub Actions: `checkout`, `setup-node` and `upload-artifact` → v7, `download-artifact` → v8, `configure-pages` → v6, `upload-pages-artifact` and `deploy-pages` → v5, `wrangler-action` → v4.
  - `packages/`: TypeScript 5.9 → 7 (each `tsconfig.json` now sets `rootDir`, and `tekivex-pdf` lists `types: ["node"]`, since TypeScript 7 no longer infers either), React 19.3, three.js 0.187, Vitest 5 in `security-core`.
  - `landing`: recharts 2 → 3 and TypeScript 7 (`baseUrl` removed from `tsconfig.json`).
  - Bundler-test apps: TypeScript 7, Next.js 16, `@rollup/plugin-commonjs` 29, `rollup-plugin-import-css` 4. The rollup and webpack apps stay on TypeScript 5.9, because their TypeScript plugins use the compiler's JS API, which TypeScript 7 does not have.
  - `dependabot.yml` now groups major updates per area, and ignores jsdom 30 and 31, the `tekivex-ui` dev copy in `packages/`, and TypeScript majors for the rollup and webpack apps.
- **Lockfile fixes:** `semver` in the root lockfile and `fflate` in `packages/tekivex-3d`, `tekivex-pdf` and `tekivex-templates`, all patch releases. `npm audit` is now clean in every committed lockfile.

### Security
- **Docs and landing site dependencies updated** to clear the open Dependabot alerts. None of these packages ship in the `tekivex-ui` npm package, which has no runtime dependencies.
  - `docs-site`: Astro 5 → 7.5 (fixes the critical remote code execution through AVIF image optimization, plus reflected XSS and SSRF), Starlight 0.36 → 0.43, Sharp 0.34 → 0.35.6, and the rest of the Astro integrations. `css-what` is overridden to 8.1.0, because the latest `svgo` still pulls in a vulnerable version. Starlight 0.39 removed labelled `autogenerate` sidebar groups, so the Components and Templates groups now nest their `autogenerate` in `items`.
  - `landing`: Vite 8.0 → 8.4 and React Router 7.14 → 7.18, plus transitive fixes (nanoid, postcss, source-map-js, fflate).
  - `npm audit` now reports 0 vulnerabilities in both sites (was 27 and 7).
  - Astro 7 needs Node.js 22.23.4 or later, so the site deploy workflows (GitHub Pages, Cloudflare Pages, the `build` branch) and Netlify now use Node 22.

## [5.2.0] — 2026-12-16

### Added
- **WebMCP governance and developer tools** (`tekivex-ui/webmcp`). Sprint 4 of [docs/webmcp-hardening-plan.md](docs/webmcp-hardening-plan.md).
  - Audit export: `addAgentAuditSink()` sends every registry event, with a sequence number and its hashes in the audit chain, and never with input values. `createAgentAuditBatcher()` ships them in batches, retries, bounds its buffer and flushes when the page is hidden.
  - Central policy: `setAgentPolicy()` and `validateAgentPolicy()` apply one JSON policy to every tool. It can add scopes, raise effects, force confirmation, lower limits, and disable tools, and it can never loosen a tool.
  - Tracing: `onAgentToolTrace()` reports each step of each call. The trace id is the call's idempotency key. `callAgentTool` accepts a W3C `traceparent`, which handlers get as `ctx.traceparent`.
  - `TkxAgentToolInspector`: lists the tools, calls one with sample input through every gate, and shows each step of every call.
  - `agentToolsToMarkdown()` writes a tool reference from the manifest; `sampleAgentInput()` builds a valid starting input.
  - [docs/webmcp-pentest-scope.md](docs/webmcp-pentest-scope.md) scopes the external penetration test. The test itself has not been done.
  - Audit records from `callAgentTool` now all carry the call's `idempotencyKey`; rate-limited and invalid-input records lacked it.

### Security
WebMCP (`tekivex-ui/webmcp`) hardening from a source audit of 5.1.0. Some of these fixes change behaviour, listed under each entry. They ship in a minor release as security fixes, an exception to VERSIONING.md's rule that behaviour changes wait for a major, because the old behaviour exposed undeclared form data and accepted unvalidated input. Each change has an opt-out where one is safe.

- **WebMCP hardening, part 3: browser interoperability** (`tekivex-ui/webmcp`). Sprint 3 of [docs/webmcp-hardening-plan.md](docs/webmcp-hardening-plan.md).
  - The bridge now reaches real browsers. The WebMCP draft moved tool registration from `navigator.modelContext` to `document.modelContext` (what Chromium 158 ships behind `--enable-features=WebMCP`) and then to `window.toolManager`; the bridge supports all three, publishes to one, and unregisters with an `AbortSignal`.
  - Tools are published with `annotations` (`readOnlyHint`, `consequentialHint`, `untrustedContentHint`), an optional `title`, and an `outputSchema`. New definition fields: `title`, `untrustedOutput`.
  - For the draft APIs, `execute` resolves with `{ ok, summary, data }` or `{ ok: false, error, message }` instead of rejecting, because the browser hides a rejection's reason from the agent.
  - Cancellation: the browser's signal, or `callAgentTool(name, input, via, { signal })`, withdraws an open confirmation and returns the new `cancelled` code; handlers get `ctx.signal`.
  - Lifecycle: `refreshAgentHost()` and a `load` check publish tools when the API appears late; tools are withdrawn on `pagehide` and restored on `pageshow`. `getAgentHostKind()` reports the API in use.
  - Tests: every API shape, Strict Mode, transitions, Suspense, hydration and plain-Node SSR; `TkxAgentConfirm` in Chromium, Firefox and WebKit; the bridge against Chromium's own WebMCP; a tool in the Next.js and Vite consumer smoke apps. The compatibility table in `docs/WEBMCP.md` is generated from these results and checked in CI.
  - *Behaviour changes:* through `document.modelContext` / `window.toolManager`, refusals arrive as `{ ok: false, … }` values; exhaustive switches over `AgentToolErrorCode` need `cancelled`; manifest entries gain `untrustedOutput` (and `title` when set). The early-preview `navigator.modelContext` path is unchanged.
- **WebMCP hardening, part 2: authorisation** (`tekivex-ui/webmcp`). Sprint 2 of [docs/webmcp-hardening-plan.md](docs/webmcp-hardening-plan.md). Threat model T19.
  - `setAgentAuthorizer()` and a per-tool `authorize` decide whether the app allows a call, after validation and before confirmation. Only `true` or `{ allowed: true }` allows; throwing, rejecting or not answering in 30 s refuses. New error code `forbidden`.
  - Effect classes: `effect: 'read' | 'write' | 'destructive'` (default `write`), in the manifest and `ctx.effect`. Destructive tools always need confirmation. Form tools are classed (`describe` read, `fill` write, `submit` per the new `submitEffect`).
  - Permission scopes: `scopes` on a tool, granted with `setAgentGrantedScopes()`. Nothing is granted by default.
  - `describeCall(input)` gives the confirmation a plain-language sentence. `TkxAgentConfirm` shows it first, warns that destructive actions cannot be undone, and moves raw JSON under "Technical details". `useFormAgentTool` gains `describeSubmit` and `scopes`.
  - Every call has a random `ctx.idempotencyKey`, shared by the authoriser, confirm hook, approval issuer, handler and audit trail.
  - `setAgentApprovalIssuer()` turns a confirmed call into a token signed on your server with `createApprovalSigner`; the handler gets it as `ctx.approvalToken` and the server checks it with `createApprovalVerifier`. New error code `approval_failed`.
  - *Behaviour changes:* tools with `scopes` are refused until the scopes are granted; `effect: 'destructive'` with `requiresConfirmation: false` throws at registration; exhaustive switches over `AgentToolErrorCode` need `forbidden` and `approval_failed`; manifest entries gain `effect` and `scopes`.
- **WebMCP hardening, part 1** (`tekivex-ui/webmcp`), from a source audit of v5.1.0. The plan for the rest is in [docs/webmcp-hardening-plan.md](docs/webmcp-hardening-plan.md). Threat model T19.
  - **Form data exposure.** `useFormAgentTool`'s `<ns>.describe` returned every value in the form, including fields that were never declared to the agent (passwords, internal IDs). It now returns only declared fields. New field options: `readable: false` (reported as `filled` or `empty`, never by value) and `writable: false` (not settable by `<ns>.fill`).
  - **Nested unknown keys.** Objects nested inside the input accepted any key, so `payment.adminOverride` passed a schema that only declared `payment.amount`. Unknown keys are now rejected at every level unless that object sets `additionalProperties: true`.
  - **Size limits.** Input is measured before it is sanitised or validated: bytes (64 KiB), nesting depth (8), array items (1 000), object properties (200) and string length (16 384). Override per tool with `limits`; defaults are exported as `DEFAULT_AGENT_TOOL_LIMITS`. Cycles and non-JSON values are refused. Input nested too deeply used to be dropped silently; it is now rejected. New schema keywords `minItems` and `maxItems`.
  - **Schemas are checked, cloned and frozen at registration.** Mutating a schema object after registering it used to change validation. A malformed schema (a `pattern` that does not compile, an unknown `type`, a `required` name that is not declared, `minimum` above `maximum`) now throws at registration instead of failing while an agent calls the tool.
  - **Confirmation.** The confirm hook gets a deep-frozen copy of the input, so it cannot change what runs after approval, and only a literal `true` approves. Unanswered confirmations expire after 2 minutes (`setAgentConfirmTimeout`) with the new error code `confirmation_expired`; the hook gets an `AbortSignal`, and `TkxAgentConfirm` withdraws the expired request.
  - **Several confirmation UIs.** Unmounting one `TkxAgentConfirm` removed the hook for all of them, so confirmation-gated tools were refused while another dialog was still mounted. `setAgentConfirmHook` now returns a disposer that removes only its own hook.
  - `docs/WEBMCP.md` explains that confirmation is the user's consent, not authorisation, with a server-side example.
  - *Behaviour changes:*
    - nested objects that relied on accepting unknown keys need `additionalProperties: true`;
    - `<ns>.describe` no longer returns undeclared fields, and its summary now counts only declared fields;
    - a confirm hook returning a truthy value other than `true` no longer approves;
    - exhaustive `switch` statements over `AgentToolErrorCode` need a `confirmation_expired` case.

### Fixed
- **`TkxSelect`** cleared its typeahead reset timer only on the next keypress, so a select unmounted within 800 ms of typing set state after unmounting. The timer is now cleared on unmount.

### CI
- Workflow artifacts expire sooner, so CI stays under the repository's artifact storage quota; running out made every upload step fail. Coverage, browser reports and the WebMCP report are kept 7 days (`coverage-html` was 30), the CycloneDX SBOM 14 days, and `dist` 1 day, because only the SBOM job of the same run downloads it. A failed upload of a report-only artifact no longer fails its job; the `dist` upload still does.

### Documentation
- **README (the npm package page) brought up to date.**
  - Fixed five example imports that did not exist: `useBreakpoint` from `tekivex-ui/headless`, and the locale tables (`zhCN`, `arSA`, `jaJP`, `ptBR`) from the root entry. The locale tables are in `tekivex-ui/i18n`.
  - Removed claims left from 3.x: "pre-1.0", "pin 3.18.0 until v4.0", "local releases have no provenance", the v3.6–v3.15 table and a roadmap of past dates. Added a 5.x summary and the 6.0 plan.
  - Corrected the numbers: 180 components (was 116 or 115 in different places), test count and coverage, entry sizes, all 44 locales in the table (it listed 28), and the TypeScript version.
  - Replaced "≥ 7:1 contrast for all text" with what is tested: 4.5:1 for the built-in themes and 7:1 for the high-contrast themes.
  - Pointed the issue, star and clone links at `github.com/novaai0401-ui/tekivex-ui`. The test-count badge is now the CI status badge.
- **New CI check:** `npm run check:readme` (`scripts/check-readme-imports.mjs`) fails when a name that the README examples import from `tekivex-ui` is not exported by that entry's built type declarations.

## [5.1.0] — 2026-12-15

### Announcement: 6.0 will require React 19
tekivex-ui 6.0, planned for March 2027, will require React 19 and drop React 18. 5.x keeps supporting React 18 and 19, and gets security fixes for 6 months after 6.0 ships. What changes and how to prepare: [docs/migrations/v5-to-v6.md](docs/migrations/v5-to-v6.md).

### Security

- **The SBOM now describes the package, and is checked against it.** The hosted `security/sbom.json` listed 348 components: this repository's dev tooling (vitest, eslint, jsdom, an old `react@16.3.2` pulled in by tooling…), because it was generated from the dev install. That contradicted the "zero runtime dependencies" claim it was linked to as proof, and its purl pointed at the old repository.
  - `scripts/generate-sbom.mjs` (no new dependencies) now writes a CycloneDX 1.5 SBOM from the package itself: name, version, licence, runtime dependencies resolved from the lockfile (none today) and the four peer dependencies with their ranges and optional flags.
  - With `--pack`, `--tarball <tgz>` or `--registry <spec>` it describes a real tarball: SHA-512, SHA-256, npm integrity, and every packed file with its SHA-256.
  - New `scripts/verify-sbom.mjs` checks an SBOM against a package. It fails on another name, version or licence, a dependency the package does not install (any devDependency), a missing one, a peer that differs from `package.json`, or any tarball hash, file or file count that differs; with `--registry` it also checks the integrity npm reports.
  - CI packs the built package, generates its SBOM and verifies it. It also verifies the hosted summary, as does `verify:security-artifacts`; `tests/sbom.test.ts` keeps it identical to what `npm run sbom:generate` writes.
  - The publish workflow now builds the release SBOM from the tarball npm serves for the new version and verifies it against that tarball before attaching it to the GitHub release.
  - Verified locally against the published `tekivex-ui@4.7.1` (293 files; the tarball hash matches npm's integrity), and all outputs validate against the official CycloneDX 1.5 JSON schema.

### Added

- `useFormFields` in `tekivex-ui/headless`: the headless form hook under its new name, with the same options and return value. Its option and return types are exported as `UseFormFieldsOptions` and `UseFormFieldsReturn`, along with `FormFieldValue`.
- **Per-component bundle sizes, measured and enforced.** `npm run size:components` bundles every `Tkx*` export of every entry point, one at a time, from `dist/`. It uses the same Vite setup as the bundle budgets (minified, tree-shaken, production, peers external), records two gzip numbers per component and checks them in CI:
  - **alone**: the cost of an app that uses only that component;
  - **added**: what it adds to an app that already uses `TkxButton`.
  - Results: `metrics/component-sizes.json` and the generated table in `docs/component-sizes.md` (184 components; median added cost 1.5 KB).
  - CI fails when a component is new, removed, or its alone size grows by more than 5% and 512 B, until `npm run size:components:update` is run and the diff committed.
  - The table puts a number on the known cost of mixing entry points: each entry carries its own copy of the shared engine (about 9 KB gzip), because entries are built without shared chunks for webpack compatibility.
- **`tekivex-ui/agent/runtime`**: the agent runtime without React. It is `tekivex-ui/agent` minus the React components and hooks, with the same objects.
  - Importing the Vue, Svelte or Solid bindings from `tekivex-ui/agent` bundled React, which the components need and which can't be tree-shaken away. From `agent/runtime`, those bindings come to about 3.4 kB gzip instead of about 13.6 kB.
  - `tests/agent/runtime-entry.test.ts` fails if any module the entry reaches imports React.

### Deprecated
- **React 18.** Support ends in 6.0. On React 18, `ThemeProvider` and `useTheme` (used by nearly every component) now log a one-time `console.warn` in development builds, pointing to the migration guide. Production builds don't warn, and React 19 apps see nothing.
- `useFormState` (`tekivex-ui/headless`): renamed `useFormFields`, because the old name clashed with the react-dom hook React 19 replaced with `useActionState`. It still works, and logs a one-time `console.warn` in development builds. It will be removed in 6.0.

### Accessibility

- **Per-component accessibility report** ([`docs/component-a11y.md`](docs/component-a11y.md), generated, with data in `metrics/component-a11y.json`). For each of the 184 exported components it shows:
  - the unit test files that render it, all of which pass the WAI-ARIA validator;
  - axe results on its demo page in light and dark;
  - real-browser keyboard tests, forced-colours and AAA contrast checks;
  - the manual screen-reader results and the APG audit findings.
- **New axe sweep of every demo page** (`tests/browser/a11y-sweep.spec.ts`): 77 pages × light and dark in Chromium, against WCAG 2.1 A + AA.
  - It found serious or critical violations on 25 demo pages (49 findings, untriaged): contrast, `aria-prohibited-attr` (Badge, Avatar, Chat), broken list or tree structure (OrgChart, TransferList, Chat), unlabelled inputs in the Tabs demo, and unfocusable scroll regions (Stepper, Table).
  - The results are committed in `metrics/a11y-sweep.json`, and a run fails when they change either way. `npm run a11y:sweep` re-measures and regenerates the report.
- The report also flags records that disagree:
  - 11 components the screen-reader matrix marks as passing everywhere have open axe findings;
  - two matrix rows name components that are not exported (`TkxDataGridInfinite`, `TkxToast`).
- 9 components are rendered by no unit test: `TkxChatBubble`, `TkxCountdown`, `TkxSecurityDashboard`, `TkxThinkingIndicator`, `TkxPlayground`, `TkxThemeBuilder`, `TkxReasoningTrace`, `TkxToolCallCard` and `TkxQuantumForm`.
- CI regenerates the report after the build and fails if the committed copy is stale (`npm run a11y:report:check`).

### Fixed

- **All 49 serious and critical axe findings from the demo-page sweep.** The sweep now records none on any of the 77 pages, light or dark, so its committed baseline is empty and any new one fails.
  - **Theme colours.** Components write text in every colour token (outlined buttons and badges, tags, code tokens, logos), and three built-in tokens were below 4.5:1. They are adjusted, and a unit test now requires every text token of both built-in themes to reach 4.5:1 on every surface:
    - `quantumDark.secondary` `#7b2ff7` → `#a06bff` (was 3.18:1 on surface);
    - `auroraLight.warning` `#d4a017` → `#8a6400` (was 2.37:1 on white);
    - `auroraLight.primary` and `success` `#0d7c5f` → `#0c7358` (was 4.41:1 on surfaceAlt).
  - **`TkxAvatar`** status dot and **`TkxBadge`** labelled dot: `role="img"`, since a bare `<span>` may not carry `aria-label`.
  - **`TkxBadge`** outlined `default` writes its text in the `text` token, not the `border` token (1.42:1).
  - **`TkxChat`**:
    - the thinking indicator is a named `role="status"`;
    - a `TkxChatBubble` is a list item only inside `TkxChat`'s list, and standalone bubbles drop the role;
    - the error mark is a named image.
  - **`TkxOrgChart`**: the zoom buttons were owned by the `role="tree"`, which may own only tree items. The tree is now a layer inside the chart, beside the zoom controls.
  - **`TkxTransferList`**: an empty panel was a listbox with a non-option child. It is now a plain list whose one item reads "No items".
  - **`TkxMessageThread`**:
    - the per-message actions no longer fade the muted colour with opacity (3.87:1 light, 4.44:1 dark);
    - the delivery icons ("Sent", "Read" and so on) were `aria-hidden` while carrying a label, so they were never announced; they are now named images.
  - **`TkxStepper`** (horizontal): the last step had a zero flex basis, so its label spilled past the end of the stepper and made its container scroll.
  - **Demo pages**: labelled the Tabs settings inputs, made the Table sticky-header scroll box focusable, and replaced inline colours that failed contrast (Button, Badge, Layout, Masonry, Tooltip, Tour, Command, Stepper, Timeline, Color Picker).
- With new regression tests, `TkxChatBubble` and `TkxThinkingIndicator` are now rendered by unit tests (7 components left unrendered, was 9). The 11 components whose screen-reader matrix row disagreed with axe no longer disagree.

### Documentation

- README now says plainly that the components are React only. Its new *Framework support* section lists what works in Vue, Svelte, Solid and vanilla JS (the agent runtime, through its bindings) and where to import it from.

## [5.0.0] — 2026-12-15

### BREAKING
Four agent-runtime defaults changed, and `sanitizeHref` became an allow-list. Each closes a security gap and has an opt-out. Nothing was removed or renamed. Apps that use neither `tekivex-ui/agent` nor links with uncommon URL schemes are not affected. Migration guide: [docs/migrations/v4-to-v5.md](docs/migrations/v4-to-v5.md).

- Agent tool input is validated against `inputSchema` by default (`validateToolInput: false` restores 4.x).
- `TkxAgentMessage` no longer loads remote images automatically (list trusted origins in `imagePolicy.allowedOrigins`).
- `piiRedactor` redacts more categories and also redacts model output (`createPiiRedactor({ categories, redactOutput: false })` narrows it).
- Results of MCP and retrieval tools reach the model wrapped in `<untrusted-content>`, and are withheld if the injection detector flags them (`toolResultGuard: false` turns this off).
- `sanitizeHref` allows only http, https, mailto, tel, relative URLs and raster `data:image/*`; links with other schemes render as text (`{ schemes: [...SAFE_URL_SCHEMES, 'sms:'] }` allows more).

Details for each are under Security below.

### Security
- **Agent tool calls are validated by default.** When a tool has no `parse`, `Agent` now checks the model's input against the tool's `inputSchema` before `execute`; invalid input becomes a `tool_error` (`ToolInputValidationError`). Opt out with `validateToolInput: false` or supply your own validator. *Behaviour change:* tools whose schema is stricter than the input they actually accept will now see errors — loosen the schema or add `parse`.
- **Approval boundary for side-effecting tools.** New `Tool.requiresApproval` and `AgentOptions.authorize` policy hook. Tools marked `requiresApproval` are refused unless the policy allows the call. `ToolContext.toolCallId` is now passed to `execute` for idempotency keys. `cancellable()` preserves `requiresApproval`.
- SECURITY.md supported-versions table updated to the 4.x release train; threat model gains T16–T17 (agent runtime).
- **`TkxAgentMessage` image source policy.** Image blocks used to render any URL straight into `<img>`, so a model or injected content could make the user's browser contact any host (a tracking pixel). Now inline base64 raster images and relative URLs render. Absolute URLs render only if their origin is in the new `imagePolicy.allowedOrigins`. Other `http(s)` images show a "Load image from host" button (`remoteImages: 'click-to-load'`, the default) or are refused (`'block'`). Non-http schemes and non-raster inline types are blocked. `imagePolicy.rewrite` can route URLs through your own proxy. Every image now has `referrerPolicy="no-referrer"`. New export: `resolveAgentImage`.
- *Behaviour change:* remote images no longer load automatically. Add trusted origins to `allowedOrigins` to keep the old behaviour for them. A message containing a click-to-load image renders a stateful component, so render it inside a client component when using React Server Components.
- **Agent PII redaction (`piiRedactor`) expanded and made more precise.**
  - New categories: Aadhaar (Verhoeff-checked), PAN, IBAN (mod-97), phone numbers (international, Indian mobile, NANP) and API keys (OpenAI/Stripe-style, AWS, GitHub, Slack, Google).
  - Card numbers now need a valid Luhn checksum and a card-network prefix. The old pattern redacted any 13–16 digit run (order ids, timestamps).
  - SSNs in never-issued ranges are left alone.
  - `piiRedactor` now also redacts model output via `checkGuardrails(…, 'output')`.
  - `guardrailsMiddleware` now checks `{ type: 'text' }` parts of array-form user messages. Before, those bypassed every guardrail.
  - New: `createPiiRedactor({ categories, custom, redactOutput })`, `redactPII()`, `PII_PATTERNS`.
- Internal: the Luhn, Verhoeff (Aadhaar), PAN and IBAN validators moved into a React-free module (`src/engine/pii-checksums.ts`). `isValidAadhaar` and `isValidPan` are still exported from their components.
- *Behaviour change:* more text is redacted (phones, Aadhaar, PAN, IBAN, keys), and `checkGuardrails(text, [piiRedactor], 'output')` now redacts. Use `createPiiRedactor({ categories, redactOutput: false })` to narrow it.
- **Tool-call time limits.** The new `AgentOptions.toolTimeoutMs` sets a default limit for every tool call, and `Tool.timeoutMs` overrides it per tool (`false` means no limit).
  - A call that runs past its limit fails with the new `ToolTimeoutError`. Its `ctx.signal` is aborted, and the model gets the error as the tool result, so the run continues.
  - Time spent in `authorize` (human approval) is not counted.
  - Cancelling a run now rejects a pending tool call at once with `ToolAbortError`, even if the tool ignores `ctx.signal`. `ToolAbortError` moved to core and is still exported from `tools/cancellable`.
  - `cancellable()` keeps `timeoutMs`.
  - Default: no limit, so behaviour is unchanged unless you set one.
- **Disclosure channels.** SECURITY.md, `/.well-known/security.txt`, the issue-template security link and the `package.json` `repository`/`bugs` fields now point at `novaai0401-ui/tekivex-ui`. That is the repository that receives private vulnerability reports; the old advisory link pointed at `007krcs/tekivex-ui`. The `PGP key: [link when live]` and "PGP key on request" placeholders are gone. SECURITY.md now says plainly that no key is published yet and that the GitHub private report form is the encrypted channel. The security.txt `Policy:` URL now uses the default branch (`master`, not `main`).
- **`npm run verify:pgp`** (`scripts/verify-pgp-key.mjs`, run in CI's Security Scan job) checks that SECURITY.md, security.txt and the published key agree. With no key, neither file may mention one. With a key at `landing/public/.well-known/pgp-key.txt`, the key must:
  - be a public key only;
  - not be revoked or expired;
  - be Ed25519/Cv25519 or RSA of 3072 bits or more;
  - have an encryption subkey;
  - carry a UID with the `Contact:` email;
  - stay valid past security.txt's `Expires:`;
  - match the fingerprint in SECURITY.md.

  The key file is copied into the deployed site, and `verify:security-artifacts` fails if `Encryption:` names a key that is missing from the build. To generate, publish and rotate the key, see `docs/runbooks/pgp-key.md`.
- **Threat model re-reviewed against v5.0.0** (`docs/SECURITY-THREAT-MODEL.md`). Every control is now mapped to its source file and tests, and `tests/security-threat-model.test.ts` fails if that map drifts or a new major ships without a re-review. The review found and fixed:
  - `sanitizeHref` was a blocklist, not an allow-list. It let through `blob:`, `data:image/svg+xml` and OS protocol handlers (`ms-msdt:`, `search-ms:`). It also trimmed before removing control characters, so `"\x01 javascript:…"` produced a live `javascript:` URL. It now allows only http, https, mailto, tel, relative URLs and raster `data:image/*`. New export `SAFE_URL_SCHEMES`, and a second argument `{ schemes, allowDataImages }`.
  - TkxBreadcrumb, TkxAnchor, TkxMessageThread attachments and the TkxVideoPlayer download link rendered `href` without any check. Unsafe URLs now render with no link.
  - TkxRichEditor's link check missed control characters (`<a href="java&#9;script:…">` ran on click). It also parsed untrusted HTML in the live document, which starts image requests before sanitising. It now uses `sanitizeHref` and an inert `DOMParser` document.
  - `isSafeAttrName` and `sanitizeHTML` never matched camelCase DOM-clobbering names (`firstChild`, `ownerDocument`, …). `sanitizeHTML` also stripped the allowed `title`/`target` attributes. Fixed; links with a `target` get `rel="noopener noreferrer"`.
  - TkxFileUpload accepted an executable renamed to `.png` because an unrecognised signature counted as a pass. Files claiming PNG/JPEG/GIF/BMP/WebP/PDF/ZIP must now carry that signature.
  - `buildTkxCSP` gains `requireTrustedTypes`. `reportOnly`, which never changed the output, is deprecated.
- *Behaviour change:* `sanitizeHref` now rejects schemes outside the allow-list (for example `sms:`, `ftp:`, custom app schemes). Pass `{ schemes: [...SAFE_URL_SCHEMES, 'sms:'] }` to allow more. Links with such schemes in TkxMarkdown, TkxBreadcrumb, TkxAnchor and TkxMessageThread now render as text.
- **Prompt-injection detector rewritten.** The old detector was three plain regexes; `promptInjectionDetector` is now a scored detector (`src/agent/middleware/injection.ts`).
  - It covers instruction overrides, system-prompt extraction, jailbreak personas, spoofed chat-template tokens and `<system>` tags, data exfiltration, and tool directives.
  - It defeats common evasions: full-width letters, zero-width characters and soft hyphens, Cyrillic and Greek look-alikes, leetspeak, letter spacing, hidden Unicode tag characters, and base64 payloads.
  - New exports: `createPromptInjectionDetector({ threshold, disable, extraPatterns })` and `detectPromptInjection(text)`. `detectPromptInjection` returns the score and matched signals.
  - A test corpus covers 24 attacks and 15 benign texts (`tests/agent/prompt-injection.test.ts`).
- **Tool results are inspected before the model sees them.** The new `AgentOptions.toolResultGuard` is on by default for tools marked with the new `Tool.untrustedOutput` flag. `mcpTools()` and `retrievalTool()` set the flag, and `cancellable()` keeps it.
  - A result that trips the injection detector is withheld. The model gets a `ToolResultBlockedError` message, never the injected text.
  - Clean results are wrapped in `<untrusted-content source=… id=…>`, and `UNTRUSTED_CONTENT_NOTICE` is appended to the system prompt.
  - Configure it with `createToolResultGuard({ guardrails, applyTo, onViolation: 'block' | 'quarantine', label })`, or pass `false` to turn it off. A guard that throws blocks the result.
- *Behaviour change:* results of MCP and retrieval tools now reach the model wrapped in an `<untrusted-content>` envelope, and are withheld if flagged. Those agents also get the notice added to their system prompt. Pass `toolResultGuard: false` to turn this off (the 4.x behaviour).
- **Outbound data rules for agent tools.** New `createEgressPolicy`, passed as `AgentOptions.egress`. It limits what tools may send out of the app.
  - Mark a tool `egress: true` (or `{ hosts, allowPii }` to narrow the policy) and its input is checked before it runs, and before `authorize`, so approvers see what will really be sent:
    - every URL in the input must use an allowed protocol (`https:` by default) and host (`allowedHosts`, `blockedHosts`; `*.example.com` and `host:port` forms);
    - private, loopback, link-local and cloud-metadata addresses are refused unless `allowPrivateNetwork`;
    - PII is blocked (default) or redacted;
    - `maxBytes` caps the payload.
  - With a policy, every tool gets `ctx.fetch`, which applies the same rules to each request's URL, path, query and body, refuses bodies it cannot read, and re-checks each redirect hop.
  - A refused call fails with `EgressDeniedError` and the model gets the error.
  - `onDecision` reports each allow, redact or block for audit logs, without the data.
  - MCP tools are marked `egress: true` by default (`mcpTools(client, signal, { egress })` changes it).
  - Limits: no DNS resolution, so DNS rebinding is not caught; tools that use the global `fetch` bypass it.
  - Threat model T18.
- **Signed approval tokens.** `requiresApproval` tools can now require proof of approval, not just an `authorize` callback that returns `allowed: true`.
  - `createApprovalSigner` issues an HMAC-SHA-256 token (Web Crypto) bound to:
    - the tool-call id;
    - the tool name;
    - a SHA-256 of the exact input (canonical JSON);
    - the approver;
    - an expiry (5 minutes by default);
    - a single-use nonce.
  - `createApprovalVerifier` refuses tokens that are forged, edited, for another call, tool or input, expired, issued in the future, too long-lived, replayed, or from someone `isApprover` rejects. It supports key rotation by key id.
  - `signedApprovalAuthorizer` plugs this into `AgentOptions.authorize`. `createApprovalInbox` hands a token from your approval endpoint to the waiting run.
  - Keep the key on servers: HMAC is symmetric. The default replay store is per process; pass a shared `nonceStore` when several processes verify.

### Added
- **Agent interaction components** in `tekivex-ui/agent`, wired to the agent runtime: `TkxAgentApproval` (pauses a run on `requiresApproval` tools until a person decides, via `createApprovalQueue().authorize`), `TkxAgentPermissions`, `TkxAgentTimeline`, `TkxAgentSources`, `TkxAgentArtifact`, `TkxAgentDiff`, `TkxAgentStatus`, `TkxAgentHandoff`, `TkxAgentError` and `TkxAgentUndo` (with `createUndoStack` and `withUndo`). Supporting functions: `buildTimeline`, `agentStatusFromEvents`, `handoffsFromTimeline`, `diffLines`, `describeAgentError`, `useApprovalQueue`, `useUndoStack`. See docs/AGENT.md.
- `useAgent()` also returns `events` (the latest run) and `status`. Non-breaking.

### Accessibility
- **High contrast, tested.** New `tests/browser/high-contrast.spec.ts` (real browser) and `tests/high-contrast.test.ts`. They found and now guard these fixes:
  - **Forced colours (Windows High Contrast).** Keyboard focus was invisible on the slider, select, radio and pagination: the box-shadow ring is dropped, and `outline: none` stays. Toggle, checkbox and radio looked the same on and off. Solid buttons and the slider track had no edge.
    - A system-colour stylesheet (`Highlight`, `ButtonText`, `CanvasText`, `GrayText`) now fixes all of these. The atomic engine injects it once at runtime, and `tekivex-ui/styles` carries a copy for server-rendered pages.
    - The old global.css block is removed. It set `forced-color-adjust: none` on class names the components never render.
  - **`prefers-contrast: more`.** New `highContrastLight` and `highContrastDark` themes are exported from the root. Every text token is at least 7:1 (WCAG AAA) on every surface.
    - With no `theme` prop, `ThemeProvider` switches to them when the OS asks for more contrast.
    - New props: `followContrastPreference` (default `true`), `highContrastLightTheme` and `highContrastDarkTheme`.
    - An explicit `theme` is never replaced.
  - The browser spec runs axe's AAA `color-contrast-enhanced` rule on ten components in light and dark.
- TkxSlider's track and range carry `data-tkx-part="slider-track"` / `"slider-range"`.

### Performance
- `piiRedactor` is marked pure, so apps that import from `tekivex-ui/agent` without guardrails no longer bundle the PII patterns (`createAgent` alone: 3.7 → 2.4 KB gzip).
- **Unused components are now tree-shaken from the root entry.** An app that imports only `TkxButton` shipped 80–120 KB gzip (webpack 80.5 KB, Vite 91 KB, esbuild 119 KB) because every component in `dist/index.js` survived tree-shaking. It now ships about 10–11 KB with all three. The same fix brings `useDisclosure` from `tekivex-ui/headless` from 25 KB to 0.5 KB. Causes and fixes:
  - `forwardRef` / `memo` / `createContext` calls were not marked pure. A build-time transform (`scripts/vite-plugin-treeshake.mjs`) now adds `/*#__PURE__*/`, and Terser is told to keep annotations.
  - Top-level `X.displayName = '…'` writes are side effects that kept each component alive. They now run only when `process.env.NODE_ENV !== 'production'`, guarded by `typeof process` so `dist/` still loads with no bundler. Dev builds keep the names for React DevTools.
  - Module-level work moved to first use: `TkxForm`'s keyframe `<style>` tag is injected when the first `TkxFormField` mounts, not at import; `TkxQRCode`'s Galois-field tables and `TkxCommandPalette`'s Mac check are computed lazily; the SHA-256 constants, the quantum LRU cache and `SecurityCore` are marked pure.
  - Importing any entry for side effects only now bundles to nothing. New budget scenarios guard this and the per-component sizes.
- `TkxThemeBuilder` (`tekivex-ui/quantum`) no longer pulls the whole quantum engine into apps that use it. It went through the `QuantumAI` aggregate object, which references every engine class, so none of them could be tree-shaken. It now imports `optimizeThemeColors` and `qContrastRatio` directly: an app using `TkxThemeBuilder` from the published build is about 3.0 KB gzip smaller (20.1 → 17.1 KB). A test guards against components importing the aggregate again. `QuantumAI` is unchanged as a public export.

### Fixed
- **Accessibility audit status has one source.** `docs/A11Y-AUDIT.md` still said "the 5 low remain" in its HIGH banner while its LOW banner, the README and the competitive analysis said all 35 findings were fixed. The audit now opens with a Status table, the authoritative record, mapping each of the 35 findings to the release that fixed it and its regression test. The other documents link to it. `tests/a11y-audit-status.test.ts` fails if a finding goes missing, a cited test doesn't exist, or a document claims a status the table doesn't support.
- **Newer TypeScript:** `import 'tekivex-ui/styles'` failed type checking with TS2882 ("Cannot find module or type declarations for side-effect import") under `noUncheckedSideEffectImports`, which Next.js type-checks with, so `next build` failed. The `./styles` export now has a `types` condition pointing at an empty declaration (`dist/styles.d.ts`, plus a `.d.cts` for `require`). The CSS file it resolves to is unchanged.
- **React 18:** `inert` was silently dropped on React 18 (it only understands the string form), leaving collapsed `TkxAccordion` panels and hidden `TkxCarousel` slides in the tab order. Now rendered correctly on React 18 and 19.
- **React 18 types:** `TkxColorPicker` failed `tsc` against `@types/react@18`.
- **Firefox:** `TkxBadge` text could fall to 2.6–3.4:1 contrast. Its black/white text was chosen only by a CSS relative-colour expression, which Firefox did not apply, so badges kept the inherited text colour. `ThemeProvider` now publishes `--tkx-on-<token>` (black or white, decided in JS from the theme's hex), and the badge reads that first. The CSS expression remains the fallback when no provider is mounted. New export: `onColorVars(theme)`. Found by the new Firefox axe run in CI.
- `TkxLiveMetrics`: clickable metric cards (`role="button"`) now activate with Enter and Space, not only the mouse.

### CI
- **Releases publish from master; no tag push.** A new `publish` workflow runs on every push to master. When `package.json` has a version npm doesn't have, it typechecks, tests, builds, checks bundle budgets and `exports`, publishes with provenance, and then creates the `vX.Y.Z` tag and GitHub release (CHANGELOG section as notes, CycloneDX SBOM attached). Pre-releases go to the `next` dist-tag. `scripts/release-check.mjs` makes the decision and refuses a version without a CHANGELOG section or below npm's `latest`. npm auth is Trusted Publishing (OIDC), so the `NPM_TOKEN` secret is no longer used. The tag-triggered `release.yml` and the `release: created` publish job in `ci.yml` are removed, leaving one publish path.
- **Consumer smoke tests.** A new workflow (`consumer-smoke.yml`) packs the tarball and installs it into three fresh apps: Vite + React 18, Vite + React 19, and Next.js App Router (React 19, no `transpilePackages`). Each run:
  - checks there is one copy of React;
  - type-checks against the matching `@types/react` (Vite apps; Next type-checks during `next build`);
  - server-renders through the ESM and CJS entry points in plain Node (Vite apps);
  - makes a production build and serves it;
  - drives it in Chromium: click, type, open and Escape-close a dialog, with no console errors, failed requests or hydration warnings.
  
  `npm run test:consumer` runs it locally. It replaces `scripts/test-nextjs-rsc.mjs`, which only ran `next build`, on React 18, outside CI, and had gone stale. `npm run test:nextjs` now runs the Next.js case.
- **Bundle size budgets.** `bundle-budgets.json` sets a gzip budget for every file in `exports` (ESM, CJS and CSS) and for seven consumer scenarios, such as an app importing only `TkxButton`, bundled from `dist/` with Vite and peer dependencies left external. The build job runs `npm run size:check` and fails if a file or scenario goes over its budget, if an exported file has no budget, or if a budget is left for a file that is no longer exported. Results go to the job summary. `npm run size:update` resets every budget to the current size plus 5%. A test checks that the budget file matches `exports` without needing a build.
- The React 18 test leg was running React 19 (the lockfile version); each leg now installs and asserts its React version. Typecheck and tests pass on both.
- Accessibility job now also runs the strict WAI-ARIA sweep (`npm run aria:check`), and a new job runs the existing axe-core + keyboard browser suite (`tests/browser`) in Chromium, Firefox and WebKit.
- `workflow_dispatch` added to the main CI workflow.

## [4.7.1] — 2026-10-22

Version-only republish of 4.7.0; the package contents are identical. Cut so
the npm page reflects the landing-site and docs work that shipped in the
repository after 4.7.0 (light-theme previews, real component props in the
showcase, zero typecheck errors on the landing).

## [4.7.0] — 2026-10-22

### Fixed — all 16 defects found by the real-browser matrix

The first cross-browser run (below) surfaced 16 accessibility defects that
jsdom could not show. All are fixed, every `test.fixme` is removed, and the
62-test suite passes in Chromium, Firefox and WebKit with no exclusions
beyond demo-authored markup.

- **ThemeProvider (D6).** The `:root { --tkx-* }` style tag was inserted
  *before* other stylesheets, so `global.css` dark defaults won for every
  portalled surface. Light-theme Modal, Drawer, Popover, Menu and DatePicker
  panels painted dark with invisible text. The tag is now the last child of
  `<head>`, re-appended on theme change, and emitted as `:root:root` so a
  later-injected `:root` sheet cannot outrank it. Regression test asserts a
  portalled element's computed variable after a conflicting sheet is added.
- **TkxPopover / TkxMenu (D7, D8).** Trigger wrappers were `role="button"`
  around the caller's real button: nested-interactive and two Tab stops.
  Handlers and ARIA now clone onto the child element; the wrapper is inert.
- **TkxMenu (D9).** Enter, Space and ArrowDown open with the first enabled
  item active and `aria-activedescendant` set; ArrowUp opens on the last.
- **TkxButton (D1) / TkxBadge (D13).** Contrast maths was fed
  `var(--tkx-…)` strings, parsed as black, so every scheme chose white text.
  Foreground now resolves from the raw token (or a CSS relative-colour
  expression for RSC-safe Badge). Warning buttons and default/warning badges
  pass AA.
- **TkxSelect (D2).** `aria-multiselectable` moved off the combobox trigger
  onto the listbox; placeholder uses `textMuted` without opacity (5.3:1).
- **TkxCheckbox (D3, API change).** `onChange` is now
  `(checked: boolean, event) => void`, matching the documented contract. The
  old event-first signature made `onChange={setChecked}` impossible to
  uncheck. `aria-checked="mixed"` is set when indeterminate, as documented.
- **TkxRadioGroup (D4, D5).** Groups generate a name with `useId` when none
  is given, so Tab gives one stop per group and Firefox arrow keys work.
  Hint text no longer sits under the disabled-state opacity.
- **TkxBreadcrumb (D10, D11).** The overflow "…" control is a real list
  item; expanding it moves focus to the first revealed crumb.
- **TkxDataGrid (D12).** `role="grid"`/`treegrid` moved from the wrapper
  `<div>` to the `<table>`; all row, level, expanded and controls wiring
  intact (118 unit tests).
- **TkxDatePicker (D14, D15).** Input is a `role="combobox"` with
  `aria-haspopup="dialog"` and `aria-controls`; the calendar is a real
  `role="grid"` with rows, column headers and `aria-selected` gridcells;
  Home/End and PageUp/PageDown added; the picker no longer opens on focus.
- **TkxSlider (D16).** `aria-valuenow`, fill and thumb are clamped to
  `[min, max]`; the demo no longer passes an out-of-range value.

### Added — real-browser accessibility matrix (Chromium, Firefox, WebKit)

`npm run test:browser` runs 62 Playwright tests per browser against the demo:
axe-core WCAG 2.1 A/AA with serious and critical impact, plus one WAI-ARIA APG
keyboard assertion per widget, for the 20 most-used components. Results and
the run instructions are in `docs/BROWSER-MATRIX.md`. The first run found 16
genuine defects that jsdom could never show (portalled overlays painting with
the wrong theme, `role="grid"` on a `<div>` wrapping a `<table>`, radio groups
with an empty `name`, a checkbox whose `onChange` contract disagrees with its
docs, several contrast failures). Each is a `test.fixme` with a reason, not a
weakened assertion, and is listed in the matrix doc for fixing next.

### Added — bring your own tokens: `themeFromCSSVars`, `readThemeFromDOM`, `tekivex-ui/tailwind`

Point the library at CSS variables you already own instead of adopting a
theme object; `createTheme` and `ThemeProvider` accept `var()` tokens and skip
contrast maths on them with a single dev notice. New `tekivex-ui/tailwind`
entry ships `tekivexPreset` (colours, radii, shadows, z-index mapped to
`var(--tkx-*)`) and `tekivexCssVariables()` for a pasteable `:root` block.
Docs: "Bring your own tokens" in the themes page. 10 tests.

### Added — story catalog covers the top 20 components

`packages/tkx-book` grew from 14 to 34 stories with controls built from the
real prop unions, docs tabs for Button, Input, Select, Modal, Tabs and
DataGrid, and a `npm run book:coverage` gate that fails if any TOP_20
component loses its story. Three existing stories used invented props and were
rewritten against the source.

### Fixed — tooling and contributor surface

- ESLint 9 could not load the legacy `.eslintrc.cjs`, so `npm run lint` had
  been failing at startup; replaced with `eslint.config.js` (same rules) and
  fixed the 127 problems it then reported across 58 files, including four
  genuine rules-of-hooks violations in `TkxMenu` and a dropped `...rest` in
  `TkxProgress`. Lint is zero-warnings clean again.
- The main CI workflow only triggered on `main`, which does not exist; it now
  runs on `master`.
- New `CONTRIBUTING.md`, issue templates, and `docs/GOOD-FIRST-ISSUES.md`
  with 15 scoped starter tasks.
- `docs/audit/ACCESSIBILITY-AUDIT-RFP.md`: a send-ready RFP for a third-party
  WCAG audit, and a Figma Community publishing runbook in
  `packages/figma-kit/README.md`.

### Added — `TkxDataGrid`: multi-level row grouping with per-level aggregates

`groupBy` now accepts `string | string[]`. Passing an array builds a nested
group tree (level 0 by the first key, level 1 within each level-0 group, …).
Every level's header row shows the group value, its leaf-row count and each
column's `aggregate` computed over all leaf rows beneath it, so totals roll
up correctly at every depth. Collapsing a header hides all descendants.

- Group keys for `defaultExpandedGroups` / `onGroupToggle` are **path keys**
  joined with the new exported `GROUP_KEY_SEPARATOR` (`'\u001F'`, chosen so
  it cannot collide with cell text); build them with the new exported
  `groupPathKey('EMEA', 'Sales')`.
- Nested headers indent by `level × indentSize`, carry
  `aria-level={level + 1}` (detail rows `aria-level={depth + 1}`), and their
  `rowheader` cell's `aria-controls` lists every rendered descendant row.
- Keyboard: `ArrowRight` / `ArrowLeft` on a group header cell expand /
  collapse it (at any level), alongside the existing `Enter` / `Space`.
- Sorting applies within leaf groups; filtering removes empty groups at
  every level; an unknown key anywhere in the array warns and renders
  ungrouped.
- Fully backward compatible: a single-string `groupBy` (or a one-element
  array) keeps the same plain keys, DOM attributes and behaviour as before.

## [4.6.0] — 2026-10-10

### Added — `tekivex-ui/webmcp`: the UI itself becomes operable by AI agents

Browser agents are a second user of every web app now — Chrome's WebMCP early
preview exposes `navigator.modelContext`, computer-use models drive pages
through the accessibility tree, in-page copilots call whatever a page lets
them. All of them guess what a widget does. This entry lets components
**declare** it, and routes every agent call through SecurityCore.

| Export | Purpose |
|---|---|
| `registerAgentTool` / `useAgentTool` | Declare a tool: name, description, JSON Schema, handler |
| `useFormAgentTool(form, …)` | Expose a `TkxForm` as `<ns>.describe` / `.fill` / `.submit` — the form's own rules still run |
| `TkxAgentConfirm` | Human-in-the-loop modal for `requiresConfirmation` tools; fails closed when absent |
| `callAgentTool` | The single execution path the browser bridge also uses; typed error codes with suggestions |
| `getAgentToolManifest` / `useAgentToolManifest` / `onAgentToolsChange` | Observability |
| `validateAgentInput` / `resetAgentTools` | Test your schemas in your own suite |

Discovery is published on three surfaces at once — `navigator.modelContext`
when present, a frozen `window.__tekivex_agent_tools__`, and an inert
`<script type="application/tekivex-agent-tools+json">` in `<head>` — so
agents that only see a DOM dump still find the catalog, and nothing depends on
a browser API that is still a proposal.

Security gates on every call: schema validation (unknown keys rejected,
`__proto__` stripped), `sanitizeString` + `sanitizeUnicode` on every string,
per-tool token-bucket rate limiting (30/min default), confirmation gates for
side effects, and an entry in the hash-chained audit log for every
registration, call and refusal. Zero runtime dependencies.

25 tests cover registration rules, every error code, both confirmation
outcomes, unmount-denies-pending, the WebMCP host bridge against a mocked
`navigator.modelContext`, and the form tools end to end against a real
`TkxForm`. Reference: `docs/WEBMCP.md`; docs page at `/webmcp/`.

The landing page gains a "Built for the agentic web" section and `llms.txt`
gains an "AI agents" section so answer engines index both AI entries.

## [4.5.0] — 2026-09-01

### Changed — the MCP server is now part of `tekivex-ui`, not a separate package

`tekivex-mcp@0.1.0` was never published; it is now a subpath of the main
package (`tekivex-ui/mcp`) with a `tekivex-mcp` bin. One package, one version —
the tools answer from this library's own source, so versioning them apart would
have let the catalog drift from the components it describes.

Configure Claude Desktop, Claude Code or Cursor with:

```json
{ "mcpServers": { "tekivex-ui": {
  "command": "npx", "args": ["-y", "--package=tekivex-ui", "tekivex-mcp"] } } }
```

`--package` is required because the bin lives inside `tekivex-ui`. Full setup,
including the authenticated variant, is in `docs/MCP-SERVER.md`.

### Fixed — TypeScript packaging was broken far more deeply than 4.4.0 fixed

4.4.0 added `.js` specifiers to the ten subpath shims and claimed that repaired
NodeNext resolution. Running `attw --profile node16` for the first time showed
that was only the top layer: **350 further internal resolution errors** across
226 distinct specifiers, because every declaration under `dist/src/` is emitted
with extensionless relative paths (tsconfig uses `moduleResolution: "bundler"`).
Consumers on Node16/NodeNext still resolved our types to empty modules.

- New `scripts/fix-dts-specifiers.mjs` post-processes emitted declarations,
  rewriting `./x` to `./x.js` and `./dir` to `./dir/index.js`, and stripping the
  CSS import tsc copies into the root declaration. 547 specifiers rewritten.
- `publint` found nine more real errors: `types` was **last** in every export
  condition, so TypeScript could resolve the `.js` implementation instead of the
  declaration. Conditions are order-sensitive; `types` is now first everywhere.
- Each entry now ships a `.d.cts` twin and the exports map splits `import` and
  `require`, each with its own `types`. Without this, `require()` consumers got
  declarations that "masquerade as ESM" (11 `FalseESM` findings).

Result: `attw --profile node16` is clean for every typed entrypoint, and
`publint` reports "All good!". `./styles` is excluded from the type gate because
it is a CSS side-effect import with no types by design; `node10` resolution is
also out of scope, since it predates `exports` subpaths entirely.

### Added — packaging gates so this cannot regress

```bash
npm run check:exports   # publint
npm run check:types     # attw --profile node16
```

Both run in `prepublishOnly`, alongside catalog regeneration. The class of bug
that shipped silently in every release up to 4.4.0 now fails the publish.

### Added — MCP context budgeting and explicit RSC metadata

- `ui_list_components` returns only name, category, one-sentence summary and RSC
  status, with a new `category` filter (`input`, `data`, `chart`, `overlay`,
  `layout`, `display`, `ai`, `commerce`, `other`). Prop tables and type
  definitions stay exclusively in `ui_get_component_api`, so listing the catalog
  costs a fraction of the context inlining props would.
- `ui_get_component_api` now states server-component status in both directions —
  `rscSafe`, `isClientComponent`, `requiresUseClientDirective`,
  `directiveToPrepend` and a plain-language `rscNote` — so an agent scaffolding
  a Next.js or Remix file never has to infer whether to prepend `'use client'`.

## [4.4.0] — 2026-09-01

### Added — `tekivex-mcp`, a Model Context Protocol server

A new package that gives an AI assistant **ground truth** about this library
rather than letting it guess. Five tools, each answering from something that
actually exists in the repository:

| Tool | Source of truth |
|---|---|
| `ui_list_components` | Catalog extracted from source |
| `ui_get_component_api` | TypeScript compiler API — exact props, types, required flags, and the item shapes those props reference |
| `ui_audit_accessibility` | The same WAI-ARIA 1.2 validator that gates this build |
| `ui_verify_security` | The sinks named in `docs/SECURITY-THREAT-MODEL.md` |
| `ui_scaffold_form` | Catalog — refuses unsupported field types instead of inventing a component |

The motivation is concrete: this repository has itself shipped fixtures using
`label` where the prop was `title`, and `key` where it was `id`. The components
rendered nothing and the tests passed for the wrong reason. Hand-written docs
drift; a catalog extracted by the compiler cannot. Every response carries the
library version so a caller can detect a stale catalog.

Tools fail loudly rather than inventing — an unknown component returns
`not_found` *with ranked suggestions*, and an unsupported field type lists what
is supported.

**Enterprise controls**: optional bearer tokens (`TEKIVEX_MCP_TOKENS`, compared
in constant time), per-principal rate limiting, an input size cap, and an audit
log recording principal, tool and outcome for every call. Authentication is off
by default because over stdio the transport is the trust boundary; it must be
enabled for any other transport. No runtime dependencies — the JSON-RPC subset
an MCP tool server needs is small, and adding a dependency tree to a package
whose selling point is a small supply chain would be self-defeating.

38 tests cover the protocol handshake, every tool, the failure modes, and each
enterprise control.

### Added — `tekivex-ui/a11y-aria` subpath export

The WAI-ARIA 1.2 validator that gates this build is now a public export, so
consumers can run the same conformance checks against their own rendered output
in their test suite or CI. It moved from `tests/aria/` into `src/a11y/aria/`;
the internal gate is unchanged.

### Fixed — type declarations were unusable under Node16/NodeNext resolution

Every subpath `.d.ts` shim re-exported without a file extension
(`export * from './src/headless/index'`). Node16 and NodeNext resolution require
the `.js` extension, so consumers on those settings resolved **every** subpath's
types to an empty module and any named type import failed. All nine shims now
carry the extension, which Bundler resolution ignores. This affected
`tekivex-ui/headless`, `/charts`, `/i18n`, `/themes`, `/agent`, `/quantum`,
`/realtime` and `/experimental` — not just the new entry.

## [4.3.0] — 2026-08-21

### Fixed — the RSC documentation was advertising something that did not exist

`docs/rsc.mdx` claimed *"13 components in tekivex-ui render in Next.js App
Router … no `use client` required"* and named 16 of them. Every one of those
files shipped a `'use client'` directive, so all 16 were Client Components and
the promise did not hold. A consumer following that page would have shipped
JavaScript for components documented as zero-bundle.

### Added — five genuinely server-renderable components

`TkxBadge`, `TkxDivider`, `TkxEmpty`, `TkxIcon` and `TkxSparkline` now render
as React Server Components with **no JavaScript shipped**.

The blocker was never the directive — it was `useTheme()`, which reads React
context and is unavailable in Server Components. The CSS-variable work in 4.1.0
removed the need for it: components paint `var(--tkx-token, fallback)` and
`ThemeProvider` defines those variables on the DOM, so a purely presentational
component can emit the reference directly and let CSS resolve it. New
`src/themes/cssTokens.ts` provides those references with no React import at
all. Theming — including live theme switching — is unaffected, because
resolution happens in CSS rather than JS.

Verified by `tests/rsc-safety.test.ts`, which fails the build if a component
documented as RSC-safe calls a hook or carries the directive, if any other
component silently drops its directive, if `cssTokens` ever imports something
React-touching, or if its fallbacks drift from `quantumDark`.

### Fixed — further stale claims on the docs home page

"13 components are RSC-compatible" → 5. The `1,798 tests` figure → 2,273. Two
more unqualified "WCAG 2.1 AAA" headings replaced with the accurate "WCAG 2.1
AA with an automated WAI-ARIA 1.2 conformance gate" (the AAA claim was retired
in 4.2.0 but these two survived the earlier sweep).

## [4.2.0] — 2026-08-21

### Added — automated WAI-ARIA 1.2 conformance gate

ARIA compliance is now enforced on every test run instead of by periodic
review. `npm run aria:check` fails the build on any violation; `npm run
aria:sweep` + `npm run aria:report` give a triage view. Full details in
`docs/ARIA-CONFORMANCE-SOP.md`.

Every test in the suite doubles as an ARIA probe: whatever a test renders is
validated afterwards, so the ~2,200 renders the suite already performs become
conformance coverage, and a new component is covered the moment it gets its
first test. A normal `vitest run` is unaffected and pays no cost.

Two engines: a spec-driven validator encoded from the W3C role definitions
(`tests/aria/aria-spec.ts`) covering roles, attribute and value grammars, idref
integrity, required and prohibited properties, required context, `aria-hidden`
over focusable content, accessible names and duplicate ids — plus **axe-core**
as an independent second opinion. Layout-dependent rules (contrast, target
size) are disabled under jsdom rather than reporting misleading passes; those
belong to the Playwright suite.

### Fixed — 212 ARIA violations found by the first sweep

- **Dangling idrefs.** `aria-controls` / `aria-activedescendant` /
  `aria-describedby` referencing popups, panels and error nodes that are not
  rendered: `TkxSelect`, `TkxComboBox`, `TkxAutocomplete`, `TkxTabs`,
  `TkxDataGrid`, `TkxPhoneInput`, `TkxCheckbox`, `TkxInput`. In `TkxDataGrid`
  the referenced id never existed in any state.
- **Unnamed widgets.** `TkxToggle`'s `role="switch"` and `TkxForm`'s fields
  used `<label for>` against elements that are not labelable, so the label
  named nothing — the same defect class fixed in `TkxSlider` in 4.0. Also
  `TkxAddressInput` (spans instead of labels), `TkxNumberInput`,
  `TkxFlowChart`, `TkxMessageThread`, `TkxHolographicProgress`, `TkxMenu`, and
  combobox triggers across the Select family.
- **Prohibited properties.** `aria-selected` on `role="listitem"` in
  `TkxFormBuilder`, replaced with `aria-current` (the row designates what the
  properties panel is editing; it is not a selection widget, and `option` would
  forbid its interactive descendants).
- **Invalid values.** `aria-valuenow="NaN"` on `TkxAIConfidenceBar`'s meter
  when `value` was absent; now coerced and clamped, with an honest
  "confidence unavailable" label.

### Added — `getErrorProps()` on `useFormState`

`getFieldProps()` emits `aria-describedby="<name>-error"`, which only resolves
if the consumer renders a node with that id — a footgun that produced a real
dangling reference. `getErrorProps(name)` returns the matching `id`, `role`,
content and hidden state so the pair cannot drift.

### Notes
- New props: `TkxNumberInput.ariaLabel`, `TkxHolographicProgress.ariaLabel`.
- Behaviour change: the `TkxSelect` trigger's accessible name is now its label
  (or placeholder) rather than the selected option's text. This is the correct
  APG combobox behaviour — the value is conveyed by the listbox's
  `aria-selected` — but downstream tests using
  `getByRole('combobox', { name: 'SelectedValue' })` will need updating.
- Gate: 2,255 tests, `aria:check` green, typecheck clean, dist + SBOM rebuilt.

## [4.1.0] — 2026-08-19

### Fixed — four integration defects reported by consuming apps

All four reproduced against the library source first; each is covered by a
regression test. **No breaking changes** — see the compatibility note below.

**1. Components now paint from CSS custom properties.**
Colours were written as inline styles from the JS palette, which meant an app
had to hand-maintain its own palette in lockstep with `globals.css`, and — worse
— inline styles outrank *every* selector, so `:hover` / `[data-active]` rules
lost and had to be reclaimed with `!important` (one app counted ~100).

`useTheme()` now returns a `css` projection whose tokens are
`var(--tkx-<token>, <hex>)` references, and all 1,671 internal paint sites use
it. Two consequences: your `globals.css` can be the single source of truth
(redefine `--tkx-*` and components follow, JS palette as fallback), and app CSS
can win *without* `!important` — redefining a custom property inside a `:hover`
rule cascades into the inline `var()` reference, because custom properties
resolve at use time.

*Compatibility:* the twelve tokens themselves are unchanged hex strings, so
`theme.primary` still returns `#…` and existing colour maths, canvas
`fillStyle`, and hex parsing keep working. `theme.raw` is an explicit alias for
the hex palette. `toCSSVarTheme()` and the `ResolvedTheme` type are exported.

**2. `.tkx-*` no longer forces `display` over app CSS.**
The generated class set `display` at normal class weight (0,1,0). An app rule
such as `@media(min-width:768px){ .burger{display:none} }` scores the same, so
the winner was decided by stylesheet order — and tkx injects at runtime, after
the app's CSS. Result: a burger menu that stayed visible on desktop.
`display` is now emitted inside `:where(.tkx-…)`, i.e. specificity (0,0,0), so
any app selector beats it. Every other declaration keeps its previous weight.

**3. `TkxSelect` treats an empty string as unset.**
`value=""` produced a selection that matched no option, so the trigger rendered
blank instead of the placeholder — forcing `value={x || undefined}` at each call
site. Empty string now means "nothing selected", and any value that matches no
option falls back to the placeholder rather than rendering empty.

**4. `TkxCardHeader` can stop wrapping the title in a heading.**
`title` accepts a `ReactNode` and always wrapped it in `<h3>`, so passing a
heading component produced `<h*>` inside `<h3>` — invalid HTML and an SSR
hydration failure. New `titleAs` prop (default `'h3'`) accepts any heading level
or `'div'` / `'span'`; the prop is documented with the nesting hazard called out.

### Notes
- Two internal call sites deliberately keep the raw hex rather than the `var()`
  reference, because they parse the colour: `TkxHeatmap`'s scale interpolation
  and `TkxThemeStudio`'s seed palette (a theme editor must emit real hex, not a
  self-referential variable).
- Gate: 2,199 tests, typecheck clean, dist + SBOM rebuilt.

## [4.0.0] — 2026-07-10

### Fixed — BREAKING: `sanitizeString` no longer HTML-escapes (double-escape bug)

**Symptom:** visible HTML entities in the UI. A button labelled `Review & ATS`
rendered as **`Review &amp; ATS`**; `He said "hi"` rendered as
`He said &quot;hi&quot;`; `R&D` as `R&amp;D`. Reported from two separate
downstream products before the cause was found here.

**Cause:** `sanitizeString()` entity-encoded `< > & ' " \`` and was applied to
essentially every user-facing string in the library — **321 call sites across
74 components** (labels, titles, placeholders, aria-labels, table cells, menu
items, chat messages…). React already escapes text children and attribute
values on render, in both the client and server renderers, so this was a
*second* escaping pass. The browser then displayed the entity itself.

It also corrupted data: `TkxAutoForm` handed entity-encoded values to
`onSubmit`, so a user named `O'Brien` reached the consumer's server as
`O&#39;Brien`. And it flooded the security event stream — every
"Terms & Conditions" emitted an `xss-sanitized` warning, burying real signals.

Critically, the escaping **provided no security benefit it wasn't already
getting from React**. No component ever passed the result to
`dangerouslySetInnerHTML`; the one genuine HTML sink (`TkxRichEditor`) uses
`sanitizeHTML`, which is unchanged.

**What changed**

- `sanitizeString(value)` is now the **React text path**: it strips NUL and
  disallowed C0 control characters and returns visible text verbatim. Safe for
  children and for attributes (`aria-label`, `title`, `placeholder`, `alt`).
- **New: `escapeHTML(value)`** — the previous entity-escaping behaviour, for
  genuine HTML sinks (`innerHTML`, template strings, non-React renderers).
  Exported from the root, `tekivex-ui/headless`, and `SecurityCore`.
- `sanitizeHTML()`'s no-DOMParser (SSR) fallback now calls `escapeHTML`, which
  is the one place the old semantics were correct.
- Security events: `sanitizeString` emits only when it strips control
  characters (`detail.stripped`); `escapeHTML` emits on escaping
  (`detail.escapes`).

**Migration.** Most apps need no change and simply stop showing `&amp;`. If you
called `sanitizeString` yourself and fed the result into `innerHTML`, a
template string, or any non-React renderer, switch that call to `escapeHTML` —
that is the only breaking case, and it is why this is a major release.

**Security posture is unchanged.** React escaping (text), `sanitizeHref`
(URLs), `sanitizeHTML` (rich HTML), `sanitizeUnicode` (Trojan Source), Trusted
Types, and CSP are all untouched. `docs/SECURITY-THREAT-MODEL.md` T1 has been
rewritten to describe the real mechanism, and the README's sanitisation
example — which had always been wrong, claiming stripping where the code
escaped — is corrected.

Regression coverage in `tests/double-escape-repro.test.tsx` plus rewritten
assertions in the security, AutoForm, and MessageThread suites.

## [3.32.0] — 2026-07-09

### Fixed — accessibility: the APG audit is now fully closed (zero deferrals)

Completes the two remainders that v3.30.0 shipped as documented partial fixes.
Every one of the 35 confirmed findings in `docs/A11Y-AUDIT.md` is now fully
fixed.

- **`TkxDataGrid`** — the keyboard model is complete per APG Grid:
  - True per-cell **roving tabindex**: exactly one cell carries `tabIndex=0`
    (initially the first; it follows arrow-key focus, survives virtual-window
    unmounts via remembered coordinates, and editable cells join the roving
    model instead of holding a permanent tab stop). The grid container is no
    longer a Tab stop — Tab enters directly on the active cell and Tab leaves
    the grid.
  - **PageUp/PageDown** move by a viewport-sized page of rows (measured from
    the virtualization viewport when virtual, ~10 rows otherwise), clamped.
  - **Virtualization-aware navigation**: Arrow/Page/Ctrl+Home/Ctrl+End work in
    absolute row space — navigating past the rendered window scrolls the
    virtual viewport and focuses the target once it renders; Ctrl+End reaches
    the true last row even when unrendered.
- **`TkxCascader`** — full tree-structure semantics on the flat-column DOM:
  `aria-level`/`aria-setsize`/`aria-posinset` on every treeitem,
  `aria-expanded` on parents tracking the drill-in path, and `aria-owns` from
  each expanded parent to its child column's `role="group"` (guarded so no
  dangling idrefs).

New regression tests in both suites (DataGrid 95, Cascader 8). Two DataGrid
tests that pinned the interim v3.30 container-tab-stop model were revised to
the final roving contract, with in-test justification.

## [3.31.0] — 2026-07-09

### Fixed — accessibility (all 5 LOW findings; APG audit now fully addressed)

Closes out the LOW tier of `docs/A11Y-AUDIT.md` — with this, **all 35 confirmed
findings from the APG audit are addressed** (only the two documented partial
deferrals under MEDIUM #6/#22 remain open):

- **`TkxCommandPalette`** — the search combobox now has a real accessible name
  (was placeholder-only), localizable via the new `searchCommands` locale key.
- **`TkxAccordion`** — item triggers are wrapped in `role="heading"` with a new
  `headingLevel` prop (default 3) so screen-reader heading navigation works;
  the redundant `role="button"` on the native button is removed.
- **`TkxNumberInput`** — the input is now `role="spinbutton"`, making its
  previously-inert `aria-valuemin/max/now` actually reach AT; adds
  `aria-valuetext` for formatted values and `aria-readonly`.
- **`TkxSlider`** — the visible label's dangling `htmlFor` (which can't
  activate a `role="slider"` div) is replaced with a working `aria-labelledby`
  association; range thumbs keep distinguishable "start"/"end" names.
- **`TkxField`** — `aria-describedby` no longer emits dangling idrefs (hint id
  while an error is shown; error id when `isInvalid` has no error string).

9 regression tests in `tests/a11y-low-fixes.test.tsx`.

### Added — i18n: the 7 optional a11y label keys translated into all 44 locales

`selectNoOptions`, `dropdownMenu`, `commandPalette`, `dataGrid`, `pagination`,
`dismiss`, and the new `searchCommands` were English-fallback-only since v3.26.
They now have native translations in all 43 non-English locales, matching each
table's register and using platform-conventional terms (e.g. ja コマンドパレット,
fr « Ignorer » for dismiss, transliterated loans in Indic scripts).

## [3.30.0] — 2026-07-09

### Fixed — accessibility (all 26 MEDIUM findings from the APG audit)

Burns down the entire MEDIUM tier of `docs/A11Y-AUDIT.md` across 20 components
(~90 new regression tests; suite grew 2058 → 2148, all green):

- **Dialog focus management** — `TkxCommandPalette` and `TkxColorPicker` now
  trap Tab inside their dialogs and restore focus to the opener on every close
  path (Escape, selection, backdrop/outside click) via the shared
  `useFocusTrap`. `TkxDrawer` gains an accessible-name fallback (`ariaLabel`
  prop, default "Drawer") when untitled.
- **Keyboard-operable custom controls** — `TkxColorPicker`'s sat/bright area,
  hue track, and alpha track are now real ARIA sliders (`role="slider"`,
  value min/max/now/text, Arrow/Shift+Arrow/PageUp/PageDown/Home/End, visible
  focus ring) instead of mouse-only divs. `TkxStepper` clickable steps and
  `TkxPopover` non-interactive triggers are focusable and Enter/Space-operable
  (real `<button>` triggers stay untouched — no duplicate controls).
  `TkxSpeedDial` returns focus to the FAB on close and its `aria-controls` now
  points at the real visible `role="menu"` (the hidden duplicate is gone).
- **Combobox contracts** — searchable `TkxSelect` moves the combobox contract
  (`aria-expanded/controls/activedescendant/autocomplete`) onto the search
  input that actually holds focus; multi-select tag ✕ / Clear-all are real
  sibling buttons (no interactive-in-interactive nesting) with
  Backspace-removes-last-tag. `TkxMentions` exposes the active suggestion via
  `aria-activedescendant`. `TkxCascader` wires `aria-controls` +
  `aria-activedescendant` from the trigger to the tree. `TkxDatePicker` wires
  `aria-controls` to its dialog **and ships a full roving-tabindex calendar
  keyboard model** (focus enters the grid on open/ArrowDown, Arrow keys move
  the focused day across month boundaries, Enter/Space selects, Escape returns
  to the input).
- **Correct semantics** — `TkxDropdown` selectable items drop the invalid
  `aria-selected` for `menuitemradio`/`menuitemcheckbox` + `aria-checked`.
  `TkxCarousel` hidden/cloned slides are `inert` (no more tabbing into
  off-screen slides) and the thumbnail strip drops fake `tablist` roles for a
  labeled group with `aria-current`. `TkxAccordion` collapsed panels are
  removed from the accessibility tree (`aria-hidden` + `inert`) after the
  collapse animation. `TkxTag`'s remove button is a sibling of — not nested
  inside — the clickable body. `TkxRating` exposes arrow-key changes via
  `aria-activedescendant`.
- **Widget plumbing** — `TkxTabs` derives its tab count from the actual tabs
  (arrow nav no longer silently no-ops without `tabCount`) and skips disabled
  tabs, including Home/End. `TkxSlider` sets `aria-valuetext` from
  `formatValue`. `TkxTable` virtual mode sets `aria-rowcount`. `TkxDataGrid`
  gains a keyboard model: single Tab stop on the grid, Arrow-key cell focus,
  Home/End + Ctrl variants, treegrid expand/collapse, `aria-colcount`.

Honest deferrals (tracked in `docs/A11Y-AUDIT.md`): Cascader `aria-owns`/
`aria-level`/`aria-setsize`; DataGrid per-cell roving tabindex, PageUp/PageDown
paging, and virtualization-aware nav; DatePicker `role="grid"` markup (would be
invalid ARIA on its flat 42-button grid). The 5 LOW findings remain.

## [3.29.0] — 2026-07-08

### Fixed — accessibility (HIGH findings from an APG audit)

An adversarially-verified audit of the interactive components against their
WAI-ARIA Authoring Practices pattern found **35 confirmed violations** (recorded
in `docs/A11Y-AUDIT.md`). This release fixes the 4 HIGH ones and honestly walks
back the unqualified "WCAG 2.1 AAA" header to "targeting AA, with a tracked path
to AAA":

- **`TkxDropdown`** — a non-interactive trigger (icon/text) left the menu
  impossible to open by keyboard (bare `<div onClick>`; WCAG 2.1.1). The wrapper
  is now promoted to a focusable menu button (Enter/Space/ArrowDown) **only when
  the trigger isn't already interactive**, so passing a real `<button>` is
  unchanged (no duplicate control).
- **`TkxMenu`** — arrowing moved only a visual highlight; the panel held DOM
  focus with no `aria-activedescendant`, so screen readers announced nothing.
  Each item now has a stable id and the panel exposes `aria-activedescendant`.
- **`TkxCascader`** — the option tree was mouse-only. Items are now focusable
  with Enter/Space to select and Arrow keys to drill in/out (WCAG 2.1.1).
- **`TkxCarousel`** — auto-advancing slides had no keyboard-reachable pause
  (hover-only). Adds a persistent Play/Pause toggle when `autoPlay` is on
  (WCAG 2.2.2 Pause, Stop, Hide).

6 regression tests in `tests/a11y-high-fixes.test.tsx`. The 26 medium + 5 low
findings are tracked in `docs/A11Y-AUDIT.md` for subsequent cycles — this is an
honest, multi-release effort, not a solved claim.

## [3.28.0] — 2026-07-08

### Added — `useVariableVirtualList` + TreeView & MessageThread virtualization

A variable-height windowing hook (exported from the root and
`tekivex-ui/headless`) — the harder sibling of `useVirtualList`. Measures row
heights via a `ResizeObserver` and caches them keyed by a **stable item id** (so
a measured height survives index shifts from tree expand/collapse or message
prepend), builds prefix-sum offsets with binary-search windowing, and owns
scroll-anchoring internally (pin-to-bottom, pixel-stable on prepend).

Applied to:

- **`TkxTreeView`** — windows the flattened visible-node list above ~50 nodes
  (small trees keep the exact previous all-rendered path). `aria-setsize`/
  `aria-posinset` are now computed **per sibling group** (they previously
  miscounted every node at the same depth), and off-window keyboard focus
  scrolls the target into view before focusing.
- **`TkxMessageThread`** — windows threads above 40 messages, preserving
  scroll-to-bottom pinning (stays pinned on append, pixel-stable on prepend),
  with a "N new ↓" pill and an `sr-only` live region that announces the latest
  message even when it's outside the window.

This shipped through an adversarial-review workflow; two real defects the
reviewers caught were fixed before release: a TreeView roving-tabindex bug where
collapsing an ancestor of the focused node dropped the whole tree out of the tab
order (now falls back to the first row; regression-tested), and a MessageThread
a11y bug where the windowed container kept `aria-live` and announced old
messages as they scrolled into view (the container is now a plain labelled
region; the `sr-only` mirror owns announcements).

> Known tradeoff (documented, not a regression to hide): in a virtualized
> `TkxMessageThread`, per-message action buttons on messages **outside** the
> current window are not in the DOM, so they aren't Tab-reachable until scrolled
> into view — inherent to virtualization. Short threads (≤40) are unaffected.

## [3.27.0] — 2026-06-18

### Added — `useVirtualList` list-virtualization primitive

A shared, tested fixed-height windowing hook (exported from the root and
`tekivex-ui/headless`). Renders only the items visible in a scroll container
(plus overscan), so a 100k-row list stays cheap. Five components already
hand-rolled this pattern; it's now one reusable primitive with an `enabled`
gate for small lists.

### Fixed — TkxTransferList virtualizes long lists

`TkxTransferList` rendered every option — a large list built thousands of DOM
nodes per panel. It now windows lists longer than 60 items via `useVirtualList`
(short lists keep the exact previous all-rendered path). Keyboard navigation
scrolls off-window rows into view before focusing them, and each option carries
`aria-setsize`/`aria-posinset` so screen readers still announce the true
position in the full list.

> Note: `TkxTreeView` (expand/collapse + roving focus) and `TkxMessageThread`
> (variable-height messages + autoscroll) are **not** yet virtualized — those
> need variable-height windowing and are deferred to a later release rather than
> rushed. The `useVirtualList` primitive shipped here is the foundation for both.

## [3.26.0] — 2026-06-18

### Fixed — runtime quality

- **`TkxToast`** used a module-level singleton store, so a second
  `TkxToastProvider` (or two at different positions) double-rendered every
  toast. Refactored into a store factory: default providers share one global
  store but only the first renders it (extras dev-warn); a new `isolated` prop
  gives a provider its own private store for an independent second region.
  `useToast()` reads the nearest provider's store (falls back to the global
  store — back-compatible). Adds a module-level **`toast()`** export for firing
  from non-React code, **pause-on-hover** (banks the remaining time, not a
  reset), and a per-toast **`onDismiss`** callback.
- **i18n:** `TkxSelect`, `TkxDropdown`, `TkxSnackbar`, `TkxCommandPalette`, and
  `TkxDataGrid` hardcoded English UI strings/aria-labels despite the 44-locale
  system. They now read from `useLocale()` (new optional keys, English
  fallback) so translations actually apply. English output is byte-identical.
- **`TkxSEO`:** the client-only limitation is now stated loudly in the JSDoc and
  the doc page (crawlers that don't run JS won't see the tags — use your
  framework's head API for SSR/SSG). Added `article:*` Open Graph props
  (`articleAuthor`, `articlePublishedTime`, `articleModifiedTime`,
  `articleSection`, `articleTags`), and the effect now keys on a stable
  serialization so an unmemoized `schema` object no longer rewrites the head
  every render.

## [3.25.0] — 2026-06-18

### Fixed — the calendar finally speaks your locale

- **`TkxDatePicker`**: weekday and month labels were hardcoded English
  constants — every one of the 44 advertised locales saw English calendar
  headers. Labels are now derived from `Intl.DateTimeFormat` for the active
  locale (default `en`, unchanged output for English users). Also added:
  - `weekStartsOn` (0–6) — start the week on Monday (or any day); header row,
    grid layout, and keyboard navigation all follow.
  - `name` — a hidden input so the picker submits in plain HTML forms
    (ISO date; `start/end` joined for ranges).
  - Ref forwarding to the text input.
- **`TkxTooltip`**: now renders in a portal (`document.body`) with viewport
  collision flip/shift — no more clipping inside `overflow: hidden` or
  transformed ancestors. `content` widened to `ReactNode` (strings still
  sanitized), plus controlled `open`/`onOpenChange` and `disabled`. Public
  API is fully back-compatible.

### Demo

- The playground app gains live pages for the six newest components:
  Textarea, Field, ComboBox, Code, Splitter, Descriptions.

## [3.24.0] — 2026-06-18

### Added — layout primitives (Tier 2 gap closure)

- **`TkxSplitter` / `TkxSplitterPane`** — resizable split panes (horizontal /
  vertical). Pointer-drag with per-pane `minSize`/`maxSize` clamping,
  controlled (`sizes` + `onResize`/`onResizeEnd`) or uncontrolled
  (`defaultSize`, normalized to 100%), double-click reset, and the full
  WAI-ARIA window-splitter keyboard pattern — each gutter is a focusable
  `role="separator"` with `aria-valuenow`; arrow keys move the divider,
  Home/End snap to the limits. The library's editor/studio components
  (FlowChart, Spreadsheet, ThemeStudio) finally have a host layout.
  Gotcha (documented): the parent must give the splitter a height.
- **`TkxDescriptions`** — read-only key/value detail view for record pages.
  `bordered` renders a real `<table>` with `<th scope="row">` labels;
  non-bordered renders a semantic `<dl>` grid. Responsive `column` count
  (number or `{xs,sm,md,lg}`), per-item `span` with clamping, horizontal /
  vertical layouts, `size` scale, `title`/`extra` header slots. String
  content passes through the sanitizer.

### Fixed

- **`TkxAadhaarInput`**: masked mode (the default) was uneditable — the
  X-masked value fed back through onChange, so every keystroke destroyed
  previously typed digits; a full Aadhaar could not be typed at all. Masking
  now applies **at rest**: real digits show while the field is focused,
  `XXXX XXXX 1234` on blur. Privacy posture unchanged; regression tests added.
- Focus traps (`useFocusTrap`, `TkxCommand`) restore focus to the opener on
  close per the WAI-ARIA dialog pattern (shipped in the 3.23.0 line, noted
  here for visibility).

## [3.23.0] — 2026-06-18

### Added — four missing form/input primitives (Tier 1 gap closure)

A user-perspective gap analysis found the library, despite 120+ components,
was missing the most-reached-for input primitives. All four ship in this
release, each with tests and a doc page:

- **`TkxTextarea`** — the multi-line counterpart to `TkxInput`. Same
  `label`/`hint`/`error`/`isRequired` chrome, plus `autoResize`
  (`minRows`/`maxRows`), a `showCount`+`maxLength` live character counter,
  Unicode-safe input, and ref forwarding. (Seven components previously
  hand-rolled raw `<textarea>`s because no primitive existed.)
- **`TkxField`** — the standalone form-control wrapper. Gives *any* control
  (custom widgets, third-party inputs, plain elements) the standard accessible
  label + hint + error chrome, injecting `id`/`aria-describedby`/
  `aria-invalid`/`aria-required` via cloneElement or a function child.
- **`TkxComboBox`** — multi-select combobox with removable token chips.
  Typeahead filtering, full keyboard model (arrows + Enter toggle,
  Backspace-on-empty removes the last chip, Escape closes),
  `aria-multiselectable` listbox with `aria-activedescendant`, controlled +
  uncontrolled, `maxSelected` cap, hidden input for plain form posts.
  (`TkxAutocomplete` remains the single-select control.)
- **`TkxCode`** — zero-dependency syntax-highlighted code block
  (ts/tsx/js/jsx/json/bash/css/html/python). Tokenizes into React spans —
  no `dangerouslySetInnerHTML` — with theme-token colours, optional line
  numbers, line highlighting, copy button, and filename header. Honest about
  being a regex-scale highlighter for snippets, not a full grammar.

### Fixed

- **Focus restore on close** for `TkxCommand` (command palette): its local
  focus trap never returned focus to the opener, dropping keyboard users at
  the top of the page. The shared `useFocusTrap` hook (Modal/Drawer) also
  gained a defensive restore guard. Verified by live keyboard testing —
  Escape now returns focus to the triggering element.

## [3.22.1] — 2026-06-18

### Fixed — components no longer crash on undefined data (async-load robustness)

A no-mercy render smoke test (mount every component with no props) found **42
components that hard-crashed the whole React tree** when a required data prop was
`undefined` — exactly what happens while data is still loading: `Cannot read
'map' of undefined`, `items is not iterable`, `destructure 'role' of undefined`,
`STATUS_ICONS[status] is not a function`, etc. A library component must degrade
to an empty/placeholder state, not white-screen the host app.

Defensive guards were added across 42 data-driven components (default arrays to
`[]`, guard object access, early-return an empty state) — including DataGrid,
Table, Select, Menu, Accordion, Breadcrumb, Stepper, TreeView, Toolbar,
TransferList, Segmented, List, OrgChart, PivotTable, Spreadsheet, FormBuilder,
AutoForm, Gantt, MindMap, Result, Chat, MessageThread, CommandPalette, Carousel,
Tooltip, Tour, Tabs, Form/FormField, FormulaBar, Mentions, SpeedDial,
RichTextDisplay, Subscription, Anchor, Timeline, and Command. Behaviour is
unchanged when data **is** provided — only the previously-crashing `undefined`
path now renders empty instead of throwing. `TkxPivotTable` no longer throws on
empty `values` (renders an empty state).

Also: the demo site no longer shows a stale hardcoded version (`v3.17.0`) — it
now reads the version from `package.json`. New `tests/smoke-empty-mount.test.tsx`
guards the highest-risk components against re-breaking.

## [3.22.0] — 2026-06-17

### Added — TkxAutoForm (schema-to-UI form generator)

Renders a complete, themed, accessible, security-hardened form from a
`FormSchema` (the same model `TkxFormBuilder` produces) — no manual field
wiring. String values pass through the security kernel on submit (so a
`TkxSecurityDashboard` lights up). Per-field `aria-invalid`/`aria-describedby`,
a focus-managed error summary, `defaultValues`/`onSubmit`/`sanitize`/`redactPII`.

### Fixed — library-wide component audit (user-perspective sweep)

A 122-component audit (recorded in `docs/COMPONENT-AUDIT.md`) drove a wave of
correctness, theming, accessibility, and honesty fixes:

- **TkxQRCode now produces a *scannable* code.** The previous render filled the
  data region with a seeded-random pattern and did not scan. Replaced with a
  real dependency-free ISO/IEC 18004 encoder (GF(256) Reed–Solomon, byte +
  alphanumeric, auto version 1–10, L/M/Q/H, all 8 masks, BCH format/version
  bits), verified against the canonical "HELLO WORLD" spec codeword vector.
- **Light-mode theming.** Editor/grid components (`TkxFlowChart`,
  `TkxFormBuilder`, `TkxFormulaBar`, `TkxGantt`, `TkxMindMap`, `TkxPivotTable`,
  `TkxSpreadsheet`, `TkxHolographicAdvanced`) referenced `--tkx-*` CSS variables
  the theme never defined, so they were dark-only. New `tkxThemeVars(theme)`
  helper binds them to the live theme. Plus hardcoded-hex cleanups in
  `TkxStepper`, `TkxToggle`, `TkxSlider`, `TkxAvatar`, `TkxCarousel`,
  `TkxAIConfidenceBar`, `TkxAIThinking`.
- **TkxCalendarHeatmap** timezone off-by-one — a point dated `2026-06-17` could
  land on the wrong day. Date handling is now local-calendar consistent.
- **TkxBreadcrumb** collapse ellipsis was a no-op (collapsed items unreachable);
  it now expands in place.
- **TkxWatermark** ran a 1s `setInterval` on every instance; now only when
  `intensifyOnDevtools` is set.
- **A11y:** roving tabindex now follows focus in `TkxToolbar`/`TkxTransferList`
  (was a tab-trap); `TkxTour` has a real focus trap; `TkxSignaturePad` canvas is
  keyboard-operable (Backspace clears, Ctrl/Cmd+Z undoes).
- **TkxCurrencyInput** caret-position restoration on reformat is now implemented.
- **TkxPagination** rows-per-page selector now recomputes totals for uncontrolled
  use; removed dead code.
- **Passthrough:** `className`/`style` added on `TkxAppBar`, `TkxBottomNav`,
  `TkxList`, `TkxLiveFeed`, `TkxRealTimeChart`, `TkxResult`, `TkxTimeline`,
  `TkxSegmented`, `TkxSpin`.
- **Honesty:** removed false claims / dead props — `TkxCascader.multiple`
  (no-op), `TkxClock.theme` (unused), `TkxLiveMetrics.refreshInterval` (no-op),
  `TkxCheckout.steps` (nonexistent), `TkxImageEditor` pinch-zoom/pan claims,
  `TkxAIThinking` "Quantum AI" marketing subtitle; `TkxMindMap` labels are now
  sanitized.

### Documentation

18 new component pages for previously-undocumented components (`gauge`,
`heatmap`, `funnel-chart`, `treemap`, `sparkline`, `auto-form`,
`calendar-heatmap`, `command-palette`, `flow-chart`, `form-builder`, `kanban`,
`spreadsheet`, `pivot-table`, `rich-editor`, `gantt`, `mind-map`,
`theme-studio`, `message-thread`) — each with a real props table and the
non-obvious working details surfaced by the audit.

## [3.21.0] — 2026-06-16

### Added — the security kernel is now observable (`TkxSecurityDashboard`)

The security kernel has always blocked XSS, Trojan-Source unicode, PII
leaks, clickjacking, rate-limit abuse, and MIME forgery — but silently.
Consumers had no way to *see* it work. This release surfaces every
defensive action as an observable event stream and ships a drop-in
dashboard to render it.

**New security-event stream** (`src/engine/security.ts`):

- `onSecurityEvent(listener)` — subscribe to defensive actions; returns
  an unsubscribe function.
- `getRecentSecurityEvents()` — snapshot of a bounded (500-entry) ring
  buffer.
- `clearSecurityEvents()` — clear the in-memory buffer (does **not**
  touch the SHA-256 audit chain).
- `emitSecurityEvent(type, message, severity?, detail?)` — public so
  consumers can record their own signals.
- Types: `SecurityEvent`, `SecurityEventType`, `SecuritySeverity`.

All seven event types are now emitted by the primitives themselves:
`xss-sanitized` (`sanitizeString`), `unicode-stripped` (`sanitizeUnicode`
— the Trojan-Source / CVE-2021-42574 vector, severity `critical`),
`pii-redacted` (`scrubPII`, with redaction count), `audit` (every
`audit()` entry), `clickjacking-detected` (`installFrameBuster`),
`rate-limited` (`createRateLimiter` on bucket exhaustion), and
`mime-rejected` (`sniffMimeType` on magic-byte mismatch). Emission is
**zero-overhead** when no listener is attached and nothing is blocked,
and a throwing listener can never break the primitive that emitted.

**New component** (`tekivex-ui` root export):

- `<TkxSecurityDashboard />` — zero-config drop-in. Summary tiles
  (XSS / Trojan-Source / PII / audit counts), a live scrolling event log
  (severity-coloured, `aria-live`), one-click JSON export for a SIEM /
  incident report, and a clear button. `compact` and `hideExport` props.
- `useSecurityEvents(maxEvents?)` — the underlying hook. Self-
  subscribing; needs **no** provider. Returns
  `{ events, counts, bySeverity, clear, toJSON }`.
- `<SecurityProvider>` — **optional**. Shares one event buffer app-wide
  so multiple dashboards / widgets stay in sync.

12 new tests in `tests/security-events.test.ts` cover the pub/sub
contract, the bounded ring buffer, throwing-listener resilience, and
every primitive's emission (and non-emission on clean input).

## [3.20.1] — 2026-05-31

Documentation-only patch. No code changes — the dist tarball is
byte-identical to 3.20.0 except for `README.md` and `CHANGELOG.md`.

### Added — npm page now communicates the 14-package ecosystem

The `tekivex-ui` README now opens with a "14-package ecosystem at a
glance" install matrix covering every sibling package on npm
(`create-tekivex-app`, `tekivex-security-core`, `tekivex-audit`,
`tekivex-india`, `tekivex-india-admin`, `tekivex-finance`,
`tekivex-content`, `tekivex-pdf`, `tekivex-templates`, `tekivex-3d`,
`tekivex-figma-kit`, `tekivex-add`, `tekivex-form`). Consumers landing
on https://www.npmjs.com/package/tekivex-ui can now see in one screen
which package to install for which job, without having to visit the
docs site.

Reason for the patch publish: the npm package page only renders the
README from the most recently published version. The matrix went onto
master after 3.20.0 shipped, so a tiny patch publish is the only way
to get it onto the npm page without waiting for the next code release.

### Related — docs

- New full reference at https://ui.tekivex.com/ecosystem/ (grouped by
  intent, with collision callouts for tekivex-india vs tekivex-india-admin,
  tekivex-form vs tekivex-ui, tekivex-add vs create-tekivex-app).

## [3.20.0] — 2026-05-30

The **address-cascade** release. Closes the v3.20 roadmap item for
`TkxAddressInput` raised by Indian-market consumers who need explicit
Country → State → District → Sub-district dropdowns. Net non-breaking;
existing code paths render byte-for-byte the same UI as v3.19.

### Added — `TkxAddressInput` cascading-divisions support

- **`divisionsSource?: DivisionsLoader` prop** on `TkxAddressInput`.
  When supplied, the component prepends a cascading row of four
  dropdowns above the PIN field — Country, State / UT, District, and a
  per-state-labelled Sub-district. When omitted, the UI is identical to
  v3.19 (PIN-only).
- **`DivisionsLoader` interface** — pluggable async data source with
  four methods (`countries`, `states`, `districts`, `subDistricts`) plus
  an optional regional-naming hook `subDistrictLabel(country, state)`.
  Returning `"Taluka"` for Maharashtra, `"Tehsil"` for UP, `"Mandal"`
  for AP, `"Block"` for West Bengal, etc. — the dropdown label and the
  helper-text use whatever string the loader returns, falling back to
  `"Sub-district"`.
- **`AdminDivision` interface** — `{ code, name, localName? }`. `code`
  is stable (ISO 3166-1 alpha-2 / ISO 3166-2 / LGD); `localName` is the
  regional-script display name.

### Added — `AddressValue` schema (additive fields, all optional)

- `subDistrict?: string` — display name of the picked sub-district.
- `countryCode?: string`, `stateCode?: string`, `districtCode?: string`,
  `subDistrictCode?: string` — stable codes from the loader. Useful for
  storing the structured value in a database without normalising on
  display strings.

No existing field changed shape. `pin`, `postOffice`, `city`, `state`,
`country`, `line1`, `line2` are all still typed identically.

### Why

Two consumer reports surfaced the same gap: the team needed a form with
explicit Country → State → District → Taluka dropdowns, but
`AddressValue` had no sub-district field and `TkxAddressInput` only
shipped the PIN-lookup path. The right fix was to add a pluggable data
source so consumers in any region can use any data they want — and ship
a companion package (`tekivex-india-admin`, v0.1, separate npm) that
provides the LGD snapshot for India. The companion package is on its
own release schedule because GoI admin boundaries change (district
splits, UT reorganisations) and that data updates shouldn't gate
library versions.

### Tests

13 tests on `TkxAddressInput` total — 6 backward-compat (PIN lookup,
6-digit gate, dropdown render, error states, address lines) + 7 new
covering the cascade path (no-source-no-dropdowns, source-renders-4,
country → states call, full cascade emit shape, regional label
switching MH↔AP, downstream-clear on upstream pick, PIN-still-works).

### Companion package roadmap

- `tekivex-india-admin` v0.1 — separate npm package, ships
  `lgdSnapshot()` returning a `DivisionsLoader`. Currently in license
  audit (GODL-India) before data ingestion. Not blocking v3.20.

## [3.19.1] — 2026-05-29

The **`/headless` security re-exports** patch. Pure additive — no API
breaks, no behavior changes, no bundle-size impact for existing consumers.

### Added — `tekivex-ui/headless` now re-exports the full security kernel

The security primitives that the components use internally are now reachable
from the headless subpath directly. Previously the recipes documented
imports from `tekivex-ui` (the main entry), which pulls in component types
even for server-side / Node / Edge consumers who only want the engine.

New re-exports from `tekivex-ui/headless`:

- **Input sanitization** — `sanitizeUnicode`, `sanitizeJSON` (joining
  `sanitizeString`, `sanitizeProps` which were already there)
- **Magic-byte file type verification** — `sniffMimeType`
- **PII redaction (Luhn-validated)** — `scrubPII`
- **Tamper-evident audit log** — `audit`, `getAuditLog`,
  `verifyAuditIntegrity`, `sha256Hex`
- **CSP + Trusted Types** — `buildTkxCSP`, `installTrustedTypes`
- **Environment checks** — `isFramed`
- **Client-side rate limiting** — `createRateLimiter`

Plus the supporting types: `AuditEntry`, `AuditFilter`, `CSPDirectives`,
`TkxCSPOptions`, `RateLimiter`, `PropSchema`, `ValidationResult`,
`ComponentPermissions`.

Same implementations the components use internally — exposed here so
server-side consumers, Node/Edge runtimes, and custom-UI builders can
reach them without pulling in the full component bundle. The recipes at
`/recipes/secure-file-upload`, `/recipes/audit-trail`, and
`/recipes/pii-redaction-before-llm` will be updated to prefer the
`tekivex-ui/headless` import path in a docs follow-up.

### Why

Server-side consumers (Next.js Route Handlers, Remix loaders, RSC, Edge
functions) writing audit entries or scrubbing PII before logs shouldn't
need the React component types in scope. The `/headless` subpath is the
right home for behavior-only primitives. This patch closes the gap.

## [3.19.0] — 2026-05-29

The **stabilization + scope-cleanup** release. Closes the v3.19 named
roadmap items: `TkxPeerChat` promotion, DataGrid tree data, and a
documentation honesty sweep. Net non-breaking; `TkxMessageThread`
preserved as a deprecated alias for one minor cycle.

### Added — peer chat

- **`TkxPeerChat`** — the v3.18.x `TkxMessageThread` preview is now the
  stable v3.19 name. Same component, same props, same source file. The
  prop API is frozen for the v3.x cycle.
- **Typing indicator** on `TkxPeerChat`. New `typingUserIds`,
  `onTypingStart`, `onTypingStop` props. Component renders the indicator
  below the message list — "Priya is typing…" (1), "Priya and Marcus are
  typing…" (2), "Several people are typing…" (3+). Unknown sender IDs
  fall back to "Unknown" so raw IDs never leak. Animated three-dot
  ellipsis under `prefers-reduced-motion: no-preference`, static `…`
  otherwise. `role="status"` + `aria-live="polite"`. Consumer drives
  `typingUserIds` from their presence channel; consumer reacts to
  `onTypingStart` / `onTypingStop` to broadcast their own typing state
  (`onTypingStart` fires on first keystroke of a session; `onTypingStop`
  fires on 3s idle, blur, or send).

### Added — data grid

- **Tree data / hierarchical rows** on `TkxDataGrid`. New `childRowsKey`
  prop + `defaultExpandedRows` + `onRowExpand` + `indentSize` + per-column
  `tree: boolean`. Parent rows render with a disclosure caret; children
  indent by depth; table role becomes `treegrid` with proper
  `aria-level` / `aria-expanded` / `aria-setsize` / `aria-posinset`.
  Leaf rows render a space-reserving placeholder so columns stay aligned.
  Tree-data + cell editing, selection, sorting (per-depth), and
  pagination (flat visible row list) all interoperate; tree-data is
  ignored when `groupBy` is set (groupBy wins, dev warning logged).
  Recursion is capped at 32 levels to defend against circular references.
  11 new tests; 81 total on `TkxDataGrid`.

### Added — playground demo

- **`/playground/components/message-thread`** — live demo of the new
  `TkxPeerChat`. Includes a 2-person code-review chat, a 4-person
  incident-response group with reply threading + edited message +
  soft-delete + failed-delivery state, and an attachment showcase using
  real public URLs for image / audio / video / file. v3.18.2 shipped the
  component but had no live preview; this fixes that.

### Changed

- **`TkxMessageThread` deprecated as an alias for `TkxPeerChat`.** Same
  function reference (verified by reference-equality smoke test); zero
  bundle impact (tree-shakers drop whichever name the consumer doesn't
  import). Will be removed in v3.20. Update consumer imports at your
  leisure.

### Docs — honesty sweep

- **Documentation overclaim sweep**: 59 edits across 54 files. Hard
  claims of "WCAG 2.1 AAA compliant" / "fully accessible — AAA
  compliant" replaced with "self-tested against WCAG 2.1 AAA criteria
  via the internal `meetsAAA()` helper. Third-party audit on roadmap,
  not completed." Hit:
  - 48 component MDX files under `docs-site/`
  - `docs-site/src/content/docs/index.mdx` — also stripped a fabricated
    "Trusted by — 940 weekly downloads on npm" claim with no backing
    logos. Replaced with neutral install-footprint copy.
  - `docs-site/src/content/docs/components/index.mdx` and
    `typography.mdx`
  - `docs-site/src/content/docs/components/experimental/quantum-form.mdx`
  - `docs-site/astro.config.mjs` (site description)
  - `landing/src/pages/About.tsx` (page meta + body)
  - `landing/src/sections/Hero.tsx` (the old 3D hero, now at
    `/examples/3d`, still had "audit-firm engagement open" copy)
  - `demo/docs/ChatPage.tsx` (two "AAA compliant" demo strings)
  - `scripts/generate-component-mdx.mjs` (the template that would have
    re-introduced the overclaim on next regeneration)

### Coverage

- 1,798 → **1,819 tests** (+21: 11 DataGrid tree-data + 10 typing
  indicator). 125 test files, 0 todos, 0 failures, typecheck clean.

### Bumped

- `package.json` version: 3.18.2 → 3.19.0.

## [3.18.2] — 2026-05-28

The **honest scope** release. Consumer feedback caught that none of
the existing chat components (`TkxChat`, `TkxAIChatBubble`,
`TkxAgentMessage`) fit peer-to-peer messaging — they're all LLM
conversation primitives. v3.18.2 ships a real P2P primitive without
faking it, and clarifies the scope on the existing components so the
mistake doesn't repeat. Also bumps headline counts to reflect the new
component.

### Added

- **`TkxMessageThread`** — a peer-to-peer chat primitive (742 LOC,
  21 tests). Covers arbitrary `senders: Record<string, PeerSender>`
  identity, image / file / audio / video attachments (with
  magic-byte verification via `sniffMimeType` — mismatched files are
  refused per-file with an inline warning, good files still flow
  through to `onAttach`), reactions with a configurable emoji
  picker, one-level reply threading rendered both as a quoted block
  above the bubble AND as a cancellable chip above the composer,
  inline edit + soft-delete actions, five delivery-state icons on
  own messages (sending / sent / delivered / read / failed), and
  "Today" / "Yesterday" / locale-formatted day separators with
  consecutive-message grouping in 5-minute windows.

  Backend-dependent features (typing indicators, real-time message
  arrival, delivery-state transitions, presence updates, upload
  progress, end-to-end encryption) are explicitly NOT implemented
  and called out at the bottom of the source file as consumer
  responsibilities. Pre-1.0: API may shift; the stable `TkxPeerChat`
  promotion is named in [`docs/ROADMAP.md`](./docs/ROADMAP.md) v3.19.

### Changed

- **`TkxChat`** scope clarified in JSDoc — it's an LLM conversation
  primitive (OpenAI / Anthropic role model, string content), not a
  peer-to-peer messenger. Points consumers at `TkxMessageThread` if
  they need attachments / reactions / threading / real sender
  identity. No behavioural change.

### Docs

- `docs/ROADMAP.md` v3.19 section adds a named `TkxPeerChat`
  commitment with the full prop sketch as a promotion target for the
  v3.18.x `TkxMessageThread` preview.

## [3.18.1] — 2026-05-28

### Fixed

- **Subpath type declarations missing from the tarball** ([reported by
  consumer](https://github.com/007krcs/tekivex-ui/issues/), thank you).
  `package.json` `exports` declared `types` fields for 8 subpaths
  (`./themes`, `./charts`, `./headless`, `./i18n`, `./quantum`,
  `./realtime`, `./agent`, `./experimental`) pointing at `./dist/*.d.ts`,
  but only `dist/index.d.ts` actually shipped. TypeScript consumers
  importing from any subpath got `TS2307: Cannot find module
  'tekivex-ui/<subpath>'` — runtime worked, types broke.

  Root cause: shim `.d.ts` files were created manually before publish
  during v3.18.0 prep, but `prepublishOnly` re-ran `npm run build`
  immediately before the tarball went up and wiped them.

  Fix: new `scripts/emit-dts-shims.mjs` runs as the final step of
  `npm run build`. It writes one `dist/<entry>.d.ts` per subpath that
  re-exports from `./src/<entry>/index` (where `tsc` actually emits the
  full declarations). The script exits non-zero if any backing
  declaration is missing, so a broken tarball can't accidentally ship
  again.

  Verified with the exact repro from the consumer's issue:
  `npx tsc --noEmit` on `import { TkxLineChart } from 'tekivex-ui/charts'`
  + agent + themes now exits 0.

## [3.18.0] — 2026-05-28

The **Next.js compatibility + consumer-feedback** release. Pulls forward
v3.19 / v3.20 / v3.21 roadmap items in one ratchet and fixes every issue
the v3.17 consumer review surfaced — most critically the webpack/RSC chunk
format incompatibility that made the library unusable in Next.js.

Everything below is non-breaking and opt-in. See
[`docs/ROADMAP.md`](./docs/ROADMAP.md) for the full timeline and
[`TROUBLESHOOTING.md`](./TROUBLESHOOTING.md) for integration guidance.

### Added — security mailbox + SBOM + threat-model deploys

- **Tamper-evident SHA-256 audit chain** replaces FNV-1a for `audit()` and
  `verifyAuditIntegrity()`. Pure-JS FIPS 180-4 implementation, sync API
  preserved.
- **Luhn (mod-10) validation** in `scrubPII()` credit-card matcher — no
  more false positives on 13-digit order IDs.
- **`sanitizeUnicode`** wired into 6 additional inputs: `TkxMentions`,
  `TkxRichEditor`, `TkxAutocomplete`, `TkxOTP`, `TkxNumberInput`,
  `TkxFormulaBar`. Trojan Source / bidi / zero-width chars stripped on
  user-typed input across the board.
- **`sanitizeJSON`** dogfooded in `useWebSocket` — incoming WS payloads now
  parse-and-scrub `__proto__` / `constructor` / `prototype` keys by default.
- **CycloneDX SBOM** published at `landing/public/security/sbom.json` →
  `https://ui.tekivex.com/security/sbom.json` after redeploy.
- **`security.txt`** (RFC 9116) at `/.well-known/security.txt`. Mailbox:
  `novaai0401@gmail.com`.
- **`scripts/verify-security-artifacts.mjs`** — pre-deploy guard. Validates
  security.txt + SBOM + SECURITY.md and aborts build if missing or stale.
  Wired into `scripts/build-unified-site.mjs` as step 6.
- **`scripts/generate-sbom.mjs`** — regenerate the SBOM on every release
  (`npm run sbom:generate`).
- **socket.dev + SBOM badges** added to README.

### Added — components

- **`TkxSparkline`** (own-SVG, zero deps) — inline trend chart for
  dashboards. Variants: line / area / bar. Optional points, smoothing,
  inline value display.
- **`TkxGauge`** (own-SVG, zero deps) — speedometer/arc gauge with
  thresholds, ticks, formatValue, `role="meter"` + full ARIA.
- **`TkxHeatmap`** (own-SVG, zero deps) — categorical matrix heatmap with
  sequential / diverging / custom color scales, contrast-aware value
  labels, click handlers.
- **`TkxFunnelChart`** (own-SVG, zero deps) — conversion funnel with stage labels, drop-off percentages, vertical / horizontal orientations.
- **`TkxTreemap`** (own-SVG, zero deps) — squarified treemap with value-proportional rectangles, contrast-aware labels, click handlers.

### Added — forms

- **`zodResolver()` + `useFormWithZod()`** in `tekivex-ui/headless`. Zod is
  a structural-type peer (not a hard dep); consumer brings their own.
- **`valibotResolver()` + `useFormWithValibot()`** — same pattern for
  Valibot.
- **`createRHFBindings({ Controller })`** — React Hook Form adapter for 5+
  components (`TkxRHFInput`, `TkxRHFSelect`, `TkxRHFCheckbox`, `TkxRHFToggle`,
  `TkxRHFRadio`, plus `TkxRHFNumberInput` / `TkxRHFDatePicker`). RHF is a
  structural-type peer (no hard dep) — consumer passes their own `Controller`.

### Added — data grid

- **`pinned: 'left' | 'right'`** column prop on `TkxDataGrid`. Sticky
  positioning with scroll-aware boundary shadow. DOM order preserved so
  ARIA `aria-colindex` and CSV export reflect logical column order, not
  visual.
- **Row grouping + aggregations** on `TkxDataGrid`. New `groupBy` prop
  buckets rows by a column key; each group renders a collapsible header
  with row count plus per-column `aggregate` values (`sum` / `avg` /
  `count` / `min` / `max` or a custom function). `defaultExpandedGroups`
  controls initial state, `onGroupToggle` reports changes,
  `aria-expanded` reflects open/closed. Pagination spans groups; CSV
  export emits detail rows only.
- **Cell-level editing** on `TkxDataGrid`. Per-column `editable` flag
  (or predicate), `editor: 'text' | 'number' | 'select' | (custom render)`,
  `validateCell()` blocks invalid commits with inline error, `onCellEdit`
  fires with `(rowId, columnKey, newValue, oldValue, row)`. Double-click
  or `Enter` / `F2` opens the editor; Escape cancels; blur commits.
  Promise return on `onCellEdit` shows loading state.

### Added — i18n

- **9 new locales** — `bg` (Bulgarian), `hr` (Croatian), `et` (Estonian),
  `fi` (Finnish), `lt` (Lithuanian), `lv` (Latvian), `sk` (Slovak),
  `sl` (Slovenian), `no` (Norwegian Bokmål). Total **35 → 44** locales
  toward the v4.0 target of 70.
- **CLDR plural-rules engine** in `tekivex-ui/i18n` — `getPluralCategory(locale, n)`
  returns `'zero' | 'one' | 'two' | 'few' | 'many' | 'other'` via
  `Intl.PluralRules`. Companion `pluralize(locale, n, forms)` substitutes
  `{count}` into the chosen form. Fallback for environments without
  `Intl.PluralRules`.

### Forms — extended

- **Async field validation** in `useFormState`. New `validateAsync: { [field]: async (val, values) => string | null }`
  + `debounceMs` (default 300). Surfaces `validating[field]: boolean` and
  separate `asyncErrors` map so consumers can render "Checking…" vs the
  final error message. In-flight calls cancel when the field value
  changes again.
- **Form-level errors** — validators may now return a `_root` key that
  surfaces as `rootError`. Useful for cross-field validation and
  server-rejected submissions.

### Added — experimental subpath

- New `tekivex-ui/experimental` entry. The 4 `TkxAI*` / `TkxQuantumForm`
  components moved here. Source unchanged; opt-in import keeps the
  production component count defensible at 110.

### Changed

- README rewritten around a single positioning sentence: *"The React
  component library that ships with a threat model."* Component count
  reconciled to **116 production + 4 experimental** across README,
  package.json, landing page, About page.
- Test badge count corrected to **1,798 passing** (was stale "1,300+" /
  "1,034").
- Locale count corrected to **44** (was stale "27"). 9 new locales added: bg, hr, et, fi, lt, lv, sk, sl, no.
- `WCAG 2.1 AAA` claim softened to **"AAA target (audit-firm engagement
  open)"** until a third-party VPAT signs.
- Repo URL canonicalized to `github.com/007krcs/tekivex-ui` across all
  docs, packages, and scripts.
- Hero tagline replaced; "And a 3D toolkit. And a spreadsheet. And…"
  removed.
- `./themes` and `./styles` package exports verified to resolve to real
  built files.
- `three` declared as optional peer to match the existing `recharts`
  pattern.

### Coverage

- `TkxDataGrid`: 5 → 66+ tests (column pinning, row grouping, cell editing).
- `TkxSelect`: 8 → 51 tests.
- `TkxDatePicker`: 14 → 57+ tests (range + multi modes, presets, format/parsing, view modes, keyboard, locale, edge cases).
- `TkxMenu`: smoke → 33 tests (incl. submenu open-on-click + open-on-ArrowRight, bug fixed in this slice).
- `TkxOrgChart`: smoke → 12+ tests.
- `TkxTreeView`: smoke → 14+ tests.
- Security engine: 77 tests, all passing under SHA-256 audit chain.
- Overall: 1,429 → **1,798** tests (+333 across the slice). **0 todos** —
  first time since v2.x.

### Tooling

- `npm run partner:add` CLI — append a design-partner entry to the
  landing page with quote-permission-proof guard.
- `npm run verify:security-artifacts` — standalone validator for
  security.txt + SBOM + SECURITY.md freshness.
- `docs/outreach/` — ready-to-send email drafts + mailto launcher for the
  3 audit-firm and 5 partner-vertical outreach tracks.
- `docs/wcag-audit/` — Deque / TPGi / WebAIM scoping playbook.
- `docs/design-partners/` — partner-acquisition playbook with 3 outreach
  templates.
- `docs/ROADMAP.md` — public, version-anchored roadmap through v4.0 with
  a "what we will NOT do" section.

### Removed

- README boasts: "*No `src/` in npm tarball (IP protection)*",
  "*demand-driven release*" line, the "27 locales / 1034 tests / 99 / 113
  components" stale numbers.
- `Encryption:` and `Acknowledgments:` lines from `security.txt` —
  pointed at URLs that didn't resolve.

### Fixed

- **Style-conflict warning**: removed simultaneous shorthand-and-longhand
  background usage in `TkxStepper` connector elements. Both horizontal and
  vertical `Connector` components were setting `background` (shorthand) and
  `backgroundImage` (longhand) on the same element, triggering React's
  *"Updating a style property during rerender (background) when a conflicting
  property is set (backgroundImage)"* warning ~5× per render in a real
  consumer's Next.js dev console. Switched to longhand-only
  (`backgroundColor` + `backgroundImage`) — now silent.
- **ThemeProvider SSR**: `mode="auto"` no longer causes hydration mismatch
  — first render uses deterministic default, `prefers-color-scheme`
  resolution moved to `useEffect`. New `themeInitScript()` helper for
  FOUC-free auto detection. New `suppressHydrationWarning` prop for
  strictest opt-in.
- **Critical**: dist no longer emits Vite's chunked runtime format. Each
  public entry (`index`, `themes`, `charts`, `headless`, `i18n`, `quantum`,
  `realtime`, `agent`, `experimental`) is now a self-contained single-file
  bundle, eliminating webpack incompatibility in Next.js / React Server
  Components. Previously consumers hit
  `TypeError: Cannot read properties of undefined (reading 'call') at
  mountLazyComponent in react-server-dom-webpack-client` because Vite's
  multi-entry lib mode emitted `chunk-*.js` files in Vite's runtime format,
  which webpack's RSC module factory map cannot register — even with
  `transpilePackages: ['tekivex-ui']` in `next.config.mjs`. The build now
  runs `vite build` once per entry with `inlineDynamicImports: true`
  (driven by `scripts/build-all-entries.mjs`), producing universally
  consumable output across Vite, webpack, esbuild, Rollup, Parcel, and
  Turbopack. Trade-off: the dist tarball grows ~30% from duplicated shared
  internals (security engine, TKX CSS engine, etc.); tree-shaking keeps
  the per-app runtime cost flat.
- **`TkxMenu` submenu panel rendered empty when opened via click or
  ArrowRight** — `onClick` on submenu items and the `ArrowRight` handler
  only set `openSubmenuId` but not the required `submenuPos`, leaving the
  portal panel blank. Both paths now call `openSubmenu(item, el)` which
  sets both. Hover interaction was already correct.
- **`TkxDatePicker` re-opened immediately after Escape close** — the
  Escape handler restores focus to the input, which triggered `onFocus`'s
  `setOpen(true)` and re-opened the picker on the same tick. Now suppresses
  the next focus-driven open with a one-shot `suppressNextFocusOpen` ref.
- Previously-`it.todo` tests for both bugs converted to real assertions;
  all pass.
- **TKX engine arbitrary CSS-property test activated** — the test for
  `tkx('[--my-var:red]')` was an `it.todo` placeholder; the engine fix
  shipped in v3.17.0 but the test was never enabled. Now a real assertion.
  Suite reaches **0 todos** for the first time since v2.x.

## [3.17.0] — 2026-05-18

### Added — `tekivex-ui/agent`

New zero-dependency, provider-agnostic agent runtime under the `tekivex-ui/agent` sub-export.
Built on a Ports & Adapters architecture: every external concern (model, transport, memory,
sanitization, observability, retrieval) is behind an interface.

**Providers**: `AnthropicProvider`, `OpenAIProvider`, `GeminiProvider`, `OllamaProvider`.

**Core**: `Agent` / `createAgent`, `Tool` / `defineTool`, `Memory` (`InMemoryStore`,
`SlidingWindowMemory`, `SummarizingMemory`, `VectorMemory`), `Transport` interface +
`fetchTransport`, `Sanitizer`, `Middleware`.

**Capabilities**:
- Token usage + cost tracking middleware
- Retry / backoff middleware
- Anthropic prompt cache passthrough (`cacheable()`)
- `generateObject()` — structured JSON output
- MCP (Model Context Protocol) client + tool adapter
- `runEval()` + `judgeWithLLM()`
- `cancellable()` tool wrapper
- OpenTelemetry middleware (vendor-neutral sink)
- Guardrails (PII redaction, prompt-injection detector)
- `createDeepResearch()`
- A2A (Agent-to-Agent) client + tool + server route
- `Recorder` + `ReplayProvider`
- DevTools panel + `useEventCollector` hook

**UI components**: `TkxAgentMessage`, `TkxToolCallCard`, `TkxReasoningTrace`.

**Framework bindings**: React (`useAgent`), Vue, Svelte, Solid — all on the same vanilla controller.

**Server runtime**: `createAgentRoute()` for Next/Hono/Bun/Workers/Deno + `createAgentClient()`.

**Tests**: 79 unit tests across 15 files + 4 live tests against a real Ollama server.

**Docs**: `docs/AGENT.md` reference + cookbook at `examples/agent/01..18-*.ts`.

**Demo page**: New `/agent` route in the demo site with live ReplayProvider chat,
tool-call card, reasoning trace, and a live "Try with your local Ollama" section that
auto-detects local models and streams responses without a backend.

### Fixed

- TKX engine: arbitrary CSS custom-property values (e.g. `[--my-var:red]`) are now
  emitted correctly. The custom-property check now runs before the allowlist-gated
  general arbitrary-property handler.

## [3.16.1] — 2026-05-04

### Fixed

- **`sanitizeString` no longer renders the literal word "undefined"**
  ([#25](https://github.com/007krcs/tekivex-ui/pull/25)). Passing an absent
  optional prop (e.g. a missing `label`, `placeholder`, or `hint`) used to
  surface the string `"undefined"` in the UI because `String(undefined)`
  returns the literal `"undefined"`. The sanitizer now treats `null` and
  `undefined` as the empty string. This is a one-line root-cause fix that
  silently corrects every component that pipes an optional prop through
  the sanitizer (≈200 call-sites: `TkxInput`, `TkxAutocomplete`,
  `TkxBreadcrumb`, `TkxBottomNav`, `TkxCascader`, `TkxChat`,
  `TkxCheckbox`, `TkxClock`, `TkxFileUpload`, `TkxAppBar`, and others).
- **`TkxAppBar` now has a real `leading` slot**
  ([#25](https://github.com/007krcs/tekivex-ui/pull/25)). The component's
  documented slots were `title / logo / actions / navigation` — there was
  no `leading` prop, so consumers passing `leading={<BackButton/>}` saw
  their back-arrow silently dropped. The new `leading?: ReactNode` prop
  renders before the logo and is the canonical home for back arrows and
  drawer toggles. The `navigation` prop continues to host full nav menus.

### Tests

- Regression test asserting `sanitizeString(null)` and
  `sanitizeString(undefined)` return `''`, and that the literal word
  `"undefined"` never appears in their output.
- Smoke test asserting `TkxAppBar` renders the `leading` slot, and that
  passing no optional props produces no `"undefined"` in the rendered text.

### Migration

No code changes required. Behavior changes:

- `sanitizeString(null)` now returns `''` (previously `'null'`).
- `sanitizeString(undefined)` now returns `''` (previously `'undefined'`).

If you were relying on the old behavior anywhere, pass an explicit string.

## [2.2.0] — 2026-04-07

### Added
- **Form Component** (`TkxForm`, `TkxFormField`, `useTkxForm`) — Context-based form controller with field-level validation, error propagation, and submit handling
- **Layout System** (`TkxLayout`, `TkxHeader`, `TkxSider`, `TkxContent`, `TkxFooter`) — Composable page layout with collapsible sidebar
- **Grid System** (`TkxRow`, `TkxCol`) — 24-column responsive grid with breakpoints
- **ConfigProvider** (`TkxConfigProvider`, `useConfig`) — Global configuration for locale, direction, component defaults
- **Typography** (`TkxTitle`, `TkxText`, `TkxParagraph`) — Semantic text components with copy support
- **Spin** (`TkxSpin`) — Loading indicator with overlay, delay, and fullscreen modes
- **Empty** (`TkxEmpty`) — Empty state display with illustration and action slot
- **Statistic** (`TkxStatistic`, `TkxCountdown`) — KPI display with formatting and countdown timer
- **Theme Palette** — `generatePalette(hex)` generates 50-900 color shades from any hex
- **Design Tokens** — Exported `typography`, `spacing`, `breakpoints`, `shadows`, `zIndex`, `radii` scales

### Changed
- Expanded `ThemeTokens` exports to include palette generator and design token scales
- Updated root exports with all new components and utilities

## [2.1.0] — 2026-04-07

### Added
- **13 Enterprise Components**: Breadcrumb, Popover, Autocomplete, TreeView, Toolbar, TransferList, SpeedDial, AppBar, BottomNav, Snackbar, DataGrid, Masonry, RichTextDisplay
- **20 Component Test Files** (143 test cases) covering Input, Badge, Card, Toggle, Alert, Modal, Checkbox, Radio, Select, Progress, Tooltip, Avatar, Skeleton, Divider, Accordion, Tabs, Slider, Pagination, Rating, OTP
- **i18n/RTL System** — `I18nProvider` with 6 locales (en-US, es-ES, ar-SA, fr-FR, de-DE, ja-JP) and RTL detection
- **TKX CSS Recipes** — 5 practical patterns (Card Grid, Form, Nav, Stats, TKX vs Tailwind)
- Reduced-motion fixes for Card, Modal, Tooltip
- Touch support for Slider (`touch-action: none`) and Select (`touch-action: manipulation`)
- SSR guard for `useEscapeKey` hook

### Fixed
- Tree-shaking: refined `sideEffects` in package.json
- Doc pages: Carousel, Clock, Command, NumberInput, VideoPlayer now use DemoSection with code examples

## [2.0.2] — 2026-04-07

### Fixed
- Updated LICENSE and README copyright year to 2026
- Added homepage URL (https://ui.tekivex.com/) to package.json

## [2.0.1] — 2026-04-07

### Fixed
- Added homepage URL to npm package metadata

## [2.0.0] — 2026-04-06

### Added
- **9 New Components**: Menu, Clock, VideoPlayer, Stepper, ColorPicker, NumberInput, OTP, Command, Carousel
- **Rewrites**: Select (portal dropdown, multi-select), Accordion (5 variants, true height animation), DatePicker (range/multi, presets, time picker)
- **3 New Templates**: Blog/CMS, Admin Settings, Landing Page — all with "Build Your Own" code examples
- **Responsive Templates** — All 7 templates work on mobile/tablet/desktop
- **About Us** and **License** pages with enterprise positioning
- Icon component wired into navigation
- Slider improvements: vertical, tooltip, formatValue, onChangeEnd, gradient
- Video Player improvements: skip 10s, volume slider, loading spinner, error retry, chapter markers

### Fixed
- 4 runtime crashes (ChatPage, RatingPage, PortfolioTemplate, EcommerceTemplate)
- Mobile responsive layout with hamburger menu and sidebar toggle
- DatePicker rangeValue format (tuple vs object)
- Clock size prop (string enum vs number)
- Admin Settings crash (Tabs activeIndex, Avatar props)
- Supply Chain "undefined" label (missing Input label prop)
- Stepper clipping in DemoSection
- OTP page now shows code examples

## [1.0.0] — 2026-03-01

### Added
- Initial release with 28 components
- Quantum Dark and Aurora Light themes
- TKX Atomic CSS Engine
- WCAG 2.1 AAA compliance
- Zero-trust security engine
- Full TypeScript support
