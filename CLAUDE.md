# Easy Grades — project memory

Platform for UFAM students: pick the course, upload the e-Campus "Histórico Escolar Analítico" PDF and get progress, a flowchart, suggestions, a forecast and a CR projection.
What to build, what is in progress and what is done: `docs/desenvolvimento.md` (the only work log; keep it up to date).

## Architecture
- `packages/core`: pure TS domain logic + zod schemas. Shared by api and web. Exported as TS source (`exports: ./src/index.ts`).
- `apps/api`: Fastify 5, stateless. `POST /api/parse` (multipart `curriculo`, `historico`) returns `{ curriculum, transcript }`. Serves the web build in production.
- `apps/web`: Vite + React 19 + Tailwind v4 + shadcn/ui + shadcn charts + @xyflow/react. Parsed JSON lives in IndexedDB only.

## The curriculum comes from the e-Campus
The e-Campus publishes every course matrix **without authentication**, so the app never asks the student for the
curriculum PDF:
- `POST /ecampus/gradesCurriculares/loadCursos` (`nivel_curso=3`) → the 198 undergraduate courses.
- `POST /ecampus/gradesCurriculares/loadVersoes` (`curso=<IDCURSO>`) → the versions of one course.
- `POST /ecampus/gradesCurriculares/report` (`nivel_curso`, `curso`, `versao`) → the matrix as a PDF, the same one the
  student downloads by hand.
`apps/api/src/ecampus/client.ts` talks to it (3 requests at a time, timeouts, no cookies, no student data).
`CurriculumService` caches the parsed matrix in memory (6 h) and the lists for 12 h. The API exposes
`GET /api/courses`, `GET /api/courses/:id/versions` and `GET /api/curriculum`; `POST /api/parse/historico?curso=&versao=`
pairs the published matrix with the uploaded transcript and refuses the pair when the versions differ.
`apps/api/scripts/check-curricula.mts` (`pnpm --filter @easy-grades/api curricula:check`) walks the matrices and
reports the ones that stopped parsing; the `curricula` workflow runs it on a schedule.

## Commands
- `pnpm install` / `pnpm dev` (api :3001, web :5173 with /api proxy)
- `pnpm test` · `pnpm typecheck` · `pnpm lint` · `pnpm build`
- `pnpm --filter @easy-grades/api curricula:check` (walks the matrices the e-Campus publishes; `-- --all` for every
  course and version, `-- --course IE17` for one)
- `pnpm react-doctor` (full react-doctor) · `pnpm react-doctor:changed` (only new issues vs main) · `pnpm react-doctor:gate` (score 100/100, 0 errors; same check as pre-push and CI). Not `pnpm doctor`: that name is pnpm's built-in environment check.
- `docker build -t easy-grades . && docker run -p 8080:8080 easy-grades`
- `pnpm --filter @easy-grades/web icons` regenerates `apps/web/public/icons/` from `apps/web/brand/icon.svg` (commit the PNGs).

## Domain rules (do not change without evidence)
- **CR** = Σ(nota × CH) / Σ CH over statuses aprovado, disp_nota, transf_real, reprovado_nota, reprovado_freq; **truncated** to 3 decimals. `equivalencia`, `disp`, `disp_calend`, `matriculado`, `trancado` do NOT count.
  - Evidence: on a real e-Campus histórico, this is the only combination (status set × weight) that reproduces the CR printed on the document. It matches the UFAM Guia do Aluno: "qualquer reprovação ainda que por falta baixará seu coeficiente". Checked locally by `apps/api/test/real-pdfs.test.ts` (parsed CR must equal the printed one) and pinned in CI by `packages/core/src/cr.test.ts` on the fictional sample history.
  - **To confirm:** `reprovado_freq` without a grade → counted as 0; `trancado` → not counted. Neither appeared in the real histórico used for calibration.
- **Progress:** hours from the transcript CH (not the curriculum), category from the transcript section. `outros`/`externa` don't count. Capped per category. Sample fixture: 2070/3200 = 64.69%.
- **Prerequisites:** `string[][]`; same BLOCO = AND, different BLOCOs = OR.
  - Matrices that do not group prerequisites into blocks print **`SEM BLOCO`** instead of `BLOCO n`. Those
    prerequisites are required too, and all of them of one course form a single group. Reading only the numbered
    form dropped every prerequisite of those courses (21% of a sample of 24 courses).
  - A "**TRONCO COMUM**" section is mandatory: its courses join the obligatory category and its hours join the
    obligatory budget, so the sum of the obligatory courses still equals the hours the matrix requires.
- **Planning candidates** (`rankCandidates` / `buildCatalog`): mandatory courses, plus electives while elective hours are pending, plus **extension courses** ("Práticas Extensionistas") while extension hours are pending — they are normal courses (code, credits, prerequisites) and how the student reaches the required 320 h. ENADE, completed and in-progress courses are out. `pickWithinCredits` honors the credit cap and the hours ceilings (elective and extension). The graduation forecast schedules the mandatory path only (electives and extension stay as pending hours).
- **Overview trajectory metrics** (`insights.ts`): the pace ETA divides the remaining hours by the average of the completed terms and counts from the latest term (the average leaves out the approved hours of a term still in progress); the next milestone counts the enrolled hours first, so a milestone the current term reaches says the current term; attempts stop at the first approval, so a generic code reused for approved optional courses is not a retake; the CR projection covers only the remaining mandatory courses, at 10 (best) and 5 (worst); the delay metric uses the last graded attempt per mandatory course and excludes equivalence/transfer/disp; streaks and judgement ignore terms with only enrolment, lock, equivalence or disp entries.
- **PDF parsing is coordinate-based.** In the curriculum, a course's first prerequisite is printed ~1.8pt above the course baseline and extra ones are stacked on the lines BELOW it. So a prerequisite belongs to the nearest course row at (≤3pt below) or above it on the same page. This was verified against the content-stream order of the real PDF: 117/117 courses match. In the transcript, everything above the "Situação do Aluno:" label on each page is the student header and is ignored, except the whitelisted Curso / Versão (Currículo) / Ano/Período Ingresso values.
- **Section headers and footer labels are matched by keyword and by prefix, not exactly.** Matrices vary the wording: "OBRIGATÓRIAS", "OBRIGATÓRIAS INCLUÍNDO EXTENSÃO", "ATIVIDADES DE EXTENSÃO", "TRONCO COMUM"; the footer says "CARGA HORÁRIA DE OBRIGATÓRIAS INCLUÍNDO" or "CARGA HORÁRIA DE ATIVIDADES ACADÊMICO-". An exact match dropped whole sections: FA01 went from 76 courses to 30 and lost every prerequisite.
- **The curriculum version is read leniently** (`CURRICULUM_VERSION_RE` in the core): `2025/2`, `1978/S`, `1981`, `2026-1` and `78/EOB` all occur.
- **A row of the matrix holds one prerequisite**, stacked one per line; a course with two prerequisites of the same
  block shows them on consecutive lines. The parser groups them by the printed label, not by the line.

## Security & privacy (hard rules)
- The parser output is whitelisted. Never add student name, matrícula, CPF, RG, filiação, birth date, forma de ingresso or docente names to any schema. `apps/api/test/transcript.test.ts` has a PII leak test; keep it.
- The server persists nothing: no disk writes, logs carry no body/filename/IP, buffers live only for the request.
- The only outbound call is to the e-Campus. The public course list and matrices carry **no student data**. The one
  exception, being built (`docs/desenvolvimento.md`, "Entrar com o e-Campus"), is `POST /api/ecampus/sync`: it relays the
  CPF and password the student typed to the e-Campus login, during that request only, and never stores, logs or returns
  them. No other route may send a CPF, a matrícula or a student document to the e-Campus.
- The sign-in limits (`apps/api/src/ecampus/login-guard.ts`) live in each instance's memory only: the CPF and, with
  `ECAMPUS_IP_LIMITS=true`, the IP are kept for at most 15 minutes and only as an HMAC whose key is generated at boot
  and never leaves the process. 2 failures per CPF (counted when the login starts, so simultaneous attempts cannot slip
  through), 10 failures and 60 syncs per IP, 30 logins per minute in total, on sliding windows; the e-Campus locks an
  account after 5 wrong passwords and up to 2 instances count separately. An e-Campus outage does not count as a failure.
- `DIAG_IP=true` turns on `GET /api/_diag/ip`, which echoes X-Forwarded-For back to the caller only; turn it on just to
  confirm Cloud Run's format, then off.
- Profile choices carry the course code and name only (`ProfileOptionSchema` refuses long digit runs), never the
  matrícula the e-Campus prints next to each profile.
- `extractItems` copies the bytes before handing them to pdfjs, which takes the buffer and detaches it. Without the
  copy the caller's array comes back empty.
- **Never touch Trancamento de Curso.** No agent, script, test, smoke run or app route may open, call or automate anything under `/ecampus/trancamentoCurso` (or any trancamento flow/endpoint). Do not click it in the browser, even to inspect.
- Real PDFs are never committed (`*.pdf` in .gitignore). Tests build synthetic PDFs with pdf-lib.
- No third-party scripts, CDNs or analytics in the web app; fonts self-hosted.

## Accounts (personal project — never the work identity)
- git identity is set **repo-locally**: `Daniel Trindade <danieloliveiratrindade@gmail.com>`. The machine's global git config is the WORK identity; never commit with it here and never change `git config --local`.
- GitHub: this is a personal project. Before creating remotes or pushing, run `gh auth status` and make sure the active account is the owner's personal account.

## Workflow
- One branch per feature (or per group of tasks) from `main`. Merge with `--no-ff` after the whole-branch review.
- **Default: Claude implements directly in the session**, item by item from `docs/desenvolvimento.md` (TDD, commit per item). No spec/plan documents: record what you are about to build, what is in progress and what got done in that file, and move items between its sections as work advances. Do not start subagents, Orca workers or orchestration unless the user asks for them in that session.
- **Review with the `code-review` skill** (`/code-review`) on the task's or the branch's diff, not with reviewer subagents or workers. Apply the fixes directly and re-run the gates.
- **Orca orchestration only on request.** When the user asks for it, the recipe is:
  - implementers, alternating per task: **OpenCode v2** (agent id `opencode2`, never plain `opencode`, model `opencode-go/deepseek-v4.1-flash#max` in a git-excluded `opencode.json` at the worktree root) and **Codex** `gpt-6-luna`, effort high;
  - reviewer: Claude `claude-opus-5-5`, effort medium; if Opus is out of quota, Codex `gpt-6.1-sol`, effort low;
  - each worktree card on the Orca board carries `--workspace-status` and a short PT-BR `--comment`.
- **Machine memory is tight:** run one full test suite at a time (never `pnpm test` in parallel with lint, typecheck or another suite) and remove finished worktrees.
- **Every branch touching `apps/web`: run `pnpm react-doctor:changed` and fix every error before requesting review.**
- **Score gate:** the pre-push hook (simple-git-hooks, installed by `prepare`) runs `pnpm react-doctor:gate` (score 100/100 and 0 errors) before any push or PR. CI runs the same gate in the "Lint, types, tests, React Doctor, build" job and blocks the merge when it fails. The gate calls react-doctor's score API and sends the diagnostics report (rules, files and lines) to that service, so it does not use `--no-telemetry`. Always require 100/100 for the full web app. The threshold is fixed. Fix diagnostics before pushing. `pnpm react-doctor:changed` stays local and without telemetry.
- TDD: failing test first. Commit per task.
- **No AI attribution in commits:** never write `Co-Authored-By: Claude` or `Generated with Claude Code`, and never add any co-author trailer for an agent or model. The `commit-msg` hook (`scripts/commit-msg.mjs`, installed by `prepare`) strips those lines before the commit is created.

## Gotchas
- pnpm 11: `allowBuilds:` in pnpm-workspace.yaml (not `onlyBuiltDependencies`); `pnpm deploy` requires `--legacy`.
- pdfjs-dist 6: import `pdfjs-dist/legacy/build/pdf.mjs`; pass `Uint8Array` (not Buffer); destroy the loading task (`task.destroy()`), not the doc; options `disableFontFace, useSystemFonts:false, useWorkerFetch:false, enableXfa:false` (`isEvalSupported` was removed in v6).
- Windows: keep the repo at a short path; pnpm's nested store can exceed MAX_PATH (260 chars) and break Vitest startup with `ERR_PACKAGE_IMPORT_NOT_DEFINED`.
- `react-doctor` local runs (`pnpm react-doctor`, `pnpm react-doctor:changed`) use `--no-telemetry`, which turns off the score API, share URL and crash reporting. The score gate (`pnpm react-doctor:gate`) is the one place that uses the score API, so it does not pass `--no-telemetry`.
- `pnpm doctor` is pnpm's built-in environment check and shadows any script with that name, so react-doctor runs as `pnpm react-doctor` / `pnpm react-doctor:changed`.

## Frontend conventions
- Design "Caneta" (replaces "Grafite"; research in `docs/research/2026-10-16-rebranding-estetica-ios.md`), iOS-inspired, not an iOS copy. Tokens are English and live in `apps/web/src/styles/index.css` (light, `prefers-color-scheme: dark`, `prefers-contrast: more`): `--canvas`, `--surface`, `--ink`, `--ink-muted`, `--hairline`, `--field`, `--pen` (pen blue, the one accent), `--pen-ink` (the accent as text), `--pen-tint`, `--pen-foreground`, `--success` / `--success-tint` (approval and positive status or trend icons, always with text), `--warning` / `--warning-tint` (amber: still savable, like one class of absences left or a hard but reachable grade; `ATTENTION_STYLE`, always with an icon and text), `--danger` / `--danger-foreground` (already lost), with Tailwind aliases such as `bg-pen`, `text-ink-muted`, `border-hairline`. Blue marks navigation, progress, focus, "em curso" and at most one primary action per screen (`<Button variant="accent">`); other buttons use `ink`. `src/styles/tokens.test.ts` reads `index.css` and enforces the WCAG ratios in every mode, including text on the glass over any content color; run it after any color change.
- Copy is PT-BR, sentence case, no ALL-CAPS labels, no "→". The brand symbol source is `apps/web/brand/icon.svg` (3×3 grid on a pen blue gradient `#4677EE`→`#1F47B4`, done cells white, pending cells white at 22%); the favicon is a copy, `BrandMark` inlines it (a test compares both, gradient included), and `scripts/generate-icons.mjs` renders the PNGs with the same continuous full-bleed gradient background. `BrandMark` accepts `size` and `className`; each gradient uses a local ID from `useId`. Run `pnpm --filter @easy-grades/web icons` to regenerate the committed PNGs.
- Typography: the body is the system font (`-apple-system, system-ui, "Segoe UI", Roboto`); Mona Sans (self-hosted, `@fontsource-variable/mona-sans/wdth.css`) is only for headings, big numbers and course codes through `heading-ink` (weight 750, wdth 106) and `code-label` (87.5% width). The scale follows iOS Dynamic Type with fixed line heights: `text-large-title` (34) for each screen's `h1`, `text-title1`–`text-title3`, `text-headline`, `text-body` (17 on mobile, 16 from md), `text-callout`, `text-subhead`, `text-footnote`, `text-caption`, `text-stat`. There is no `text-display`.
- Shape: controls (buttons, inputs, chips, segmented, badges) are capsules (`rounded-full`); cards `rounded-card` (20), list groups `rounded-group` (16), flowchart nodes `rounded-node` (12), sheet tops `rounded-sheet` (28); inner elements are concentric (`calc(parent radius − padding)`).
- Glass: the `glass` utility is for the navigation layer only (tab bar, headers, menus, floating controls, toasts, sheets), never on cards, lists, charts or nodes, and never glass on glass. Every glass property comes from `--glass-*` tokens; they turn solid without `backdrop-filter`, under `prefers-contrast: more` / `prefers-reduced-transparency: reduce`, and with `html[data-appearance="solid"]`. The user's choice comes from `lib/appearance.ts` (`useAppearance`, key `appearance` in localStorage), applied in `main.tsx` before the first render because the CSP blocks inline scripts.
- Base components: `Card`, `ListGroup` / `ListGroupRow` (iOS inset grouped list, rows ≥ 44 px, inset hairline), `SegmentedControl` and `ChipGroup` (both wrap `ChoiceGroup`, which keeps the keyboard behaviour). `SegmentedControl` draws one raised pill (`.segment-indicator`) that slides to the checked segment with the snappy spring; the segments are equal width, so its offset is its own width.
- Navigation shell: five sections (Semestre, Visão geral, Fluxograma, Disciplinas, Planejamento; the tab bar says "Planejar"). The app opens on Semestre when the dataset has a current term, else on Visão geral. Below md, a floating glass `TabBar` (capsule, 5 links, sliding `.tab-indicator` pill with the snappy spring) that minimizes on downward scroll (`useScrollMinimize`: 48 px threshold, 16 px hysteresis from the last turning point) to a "<section>: mostrar seções" button; keyboard focus or a tap expands it; only keyboard focus then moves to the current link; it never minimizes on the flowchart. Each screen's `h1` is its section name, rendered by the shell (`PageTitle`, `text-large-title`, with the course as context line); screens have no `h1` of their own. Below md, `CompactHeader` (glass, `scroll-edge`) fades in when the title leaves the screen (`useInView`) and is `aria-hidden`; on the flowchart it is always shown and carries the `h1`. The ⋯ menu floats top-right below md. From md, a sticky glass header holds the brand, `SectionNav` (capsule segmented links) and, from lg, the actions; the ⋯ menu then only offers "Aparência". The `Dashboard` mounts one set by media query, never both.
- Overview (v2, critique in `apps/web/.impeccable/critique/`, mockup `docs/mockups/visao-geral.html`): it answers "when do I graduate and what holds me back". Order: `VerdictCard` (the sentence from `graduationVerdict`, what is left, the pace against the ideal and the maximum, `ProgressBand` with the enrolled hours hatched, and a chip linking the Semestre summary), `PathChart` (hours per term from `termHours`, the current term hatched, the earliest graduation term with a flag, the pace term outlined), `RemainingList` (one list per category, courses named, "Registrar atividade" opens the AACC form in a sheet, then the screen's accent "Montar o próximo semestre"), `CrTargetCard` (targets around the CR in a `SegmentedControl`, the needed average from `crTarget`, a hand-drawn line), `GradesCard` (one-sentence answer, bands, failures framed as recovery) and `ReferenceGroup` (official table and ENADE folded in `<details>`). From lg, two columns: trajectory left, CR, grades and reference right. Verdict copy lives in `features/overview/overview-copy.ts`. Nothing on this screen uses Recharts.
- Courses: capsule search with an icon (visually hidden label), carded table from md, iOS grouped list (`ListGroupRow`) below md; one `section` + one `h2` per group, sticky below the fixed headers (`top-[calc(env(safe-area-inset-top)+2.75rem)]`, from md `top-[calc(env(safe-area-inset-top)+var(--app-header-height))]` — `--app-header-height` is the desktop header row, 3.8125rem, 4.5625rem under `pointer: coarse`).
- Bottom chrome: `body[data-tab-bar='expanded'|'minimized']` and `body[data-bottom-accessory]` (set with `useBodyData`) feed `--tab-bar-space` + `--accessory-space` = `--bottom-chrome` in `index.css`. The main padding, the "Meu semestre" bar (`bottom: var(--tab-bar-space) + 8px`) and the toasts all read it; never hard-code those offsets.
- Menus (`[data-slot='dropdown-menu-content']`) and toasts are glass through unlayered rules in `index.css` and the `Toaster` `style` prop; `ui/dropdown-menu.tsx` and `ui/sonner.tsx` stay unpatched.
- Status is always icon + text (`components/state-style.ts`), never color alone. Flowchart nodes show the status word, and their accessible name ends with it.
- Flowchart cards show code, name and credits — never the grade (grades live in Disciplinas and Visão geral). The card size is fixed (`COURSE_NODE_HEIGHT`), so the name is line-clamped to 2 lines and the credits line is pinned to the bottom; keep the layout's `rowHeight` above the card height. The screen opens on the graph at every width (the stored "lista" choice wins), and "Exportar PNG" exports the graph image from either view: with the list on screen the graph mounts for the capture and leaves right after, and the button shows "Exportando…" while it runs. The canvas is edge to edge on phones; React Flow's own `Controls` are gone: `FlowZoomControls` (glass vertical capsule, `useReactFlow`, no animation with reduced motion) and `FlowLegendPanel` (glass, collapsed on phones) float over it and are hidden from the PNG export. The minimap is an opaque `rounded-group` card. Nodes use `rounded-node`.
- Planning: catalog and chosen courses are grouped lists (`ListGroupRow`), the lg+ panel is a card, `CreditMeter` cells sit inside one capsule, `GradeInput` is a capsule, and "Usar sugestão" is the screen's accent button. Below md the "Meu semestre" bar (`.semester-bar`) slides beside the minimized tab bar pill (fixed `w-40`), and the bottom chrome then reserves one row.
- Upload: dropzones are surface cards (pen border and check icon when filled); "Ler meus PDFs" is the accent button.
- PNG export (`features/flowchart/export-*.ts`, `ExportSheet.tsx`): on a touch screen the image opens in a bottom sheet with the share sheet (`navigator.share` with files) instead of a download — an installed iOS PWA has no downloads UI, and the share sheet is where the image reaches Photos or Files. The capture picks the scale from the device (`exportPixelRatio`): on a desktop up to 4x within an 8192 px side and 32 MP, so the PNG stays sharp when zoomed; on a touch screen it stays inside 4096 px and 16 MP, where mobile Safari returns a blank image. It runs inside `withTimerFrames`: html-to-image waits for a `requestAnimationFrame` after decoding, which a backgrounded/occluded page does not paint, freezing the export with the button stuck on "Exportando…".
- Motion: `--ease-snap` for fades and color (≤250 ms), `--ease-drawer` for the current sheet, and spring easings `--ease-spring-smooth` / `--ease-spring-snappy` (`linear()` sampled from SwiftUI's `Spring(duration:bounce:)`; the CSS duration is the settle time, ~380/430 ms) for spatial movement only. Press feedback (scale 0.97) comes from `Button`; there is no `.press` class. Tooltips are 125 ms (set in `index.css`, read by tw-animate). Also: the one-time reveal of a dataset (the progress band sweep, 700 ms, with the overview bars rising from `scaleY(0.4)`, 450 ms, 40 ms apart), the CR target answer swapping with a 2 px blur (200 ms), reference disclosures settling in (200 ms; closing is instant), and a 40 ms column stagger in the flowchart. Reduced motion removes transforms, clip reveals and the stagger, and keeps opacity fades at ≤150 ms.
- Hover styles are gated to `(hover: hover) and (pointer: fine)` by the `hover` variant in `index.css`.
- shadcn 4 (`radix-nova`): generated files in `src/components/ui/` are not hand-edited, except these documented patches:
  - `button.tsx`: motion patch (press scale, explicit transition list, `motion-reduce` override).
  - `button.tsx`: also capsule radius on every size (the per-size `rounded-[min(...)]` were removed) and the `accent` variant (`bg-pen`).
  - `input.tsx`: capsule radius and `px-4`.
  - `slider.tsx`: forwards `aria-label` / `aria-labelledby` to the Thumb, because Radix reads the accessible name from the Thumb.
  - `switch.tsx`: explicit transition list instead of `transition-all`, and the thumb adds `motion-reduce:transition-none`.
  - `sheet.tsx` is unpatched. Bottom sheets use `DetentSheet` (`components/DetentSheet.tsx`): `medium` (50% of visible viewport) and `large` (92%); the grabber has a 44 × 44 px target and dragging starts only on the grabber or header. Each gesture reaches at most one detent and only the smallest can close. Restore focus through `returnFocusRef` or the valid opener in `onCloseAutoFocus`. Geometry uses `visualViewport` (including `offsetTop`) with `innerHeight` fallback; the scrollable body is compensated for the active detent. `ExportSheet` uses only content-fit `medium`, capped at 50% of the visible viewport. Motion and overlay dimming live in `index.css` under `[data-slot='sheet-content'][data-detent]`; use shared glass tokens and their solid/contrast/transparency fallbacks, and don't add motion classes or a second blur to the overlay.
  
  react-doctor ignores the folder via `apps/web/doctor.config.json`.
- Heavy code is lazy: Dashboard (from App), FlowchartScreen, and every Recharts chart. The chart file (`ProjectionChart`) suppresses `prefer-dynamic-import` with a `react-doctor-disable-next-line` comment directly above the recharts import, because it is only reached through `React.lazy`; keep the rule on and add the same comment for any new false positive.
- React Flow colors that end up in SVG attributes (minimap nodes, background dots) must be set in CSS, not via props with `var(--x)`.
- Vite `assetsInlineLimit: 0` keeps fonts out of `data:` URIs (CSP `font-src 'self'`).

## Entrar com o e-Campus (web)
- Storage v2 (`lib/storage.ts`): the dataset carries `semester`, `source` ('ecampus' | 'pdf') and `profileCourse`; plans and reveals are keyed by `datasetKey` (course code + version), so a refresh keeps them. Every record goes through `kvGet` / `kvSet` / `kvDel` in `lib/storage.ts`. `setPersistence(false)` ("Não salvar neste aparelho") routes reads and writes to an in-memory map, so nothing reaches the disk and nothing an earlier session saved on that browser leaks in; `kvDel` ("Limpar dados") reaches the disk in either mode. Never call idb-keyval directly.
- The password lives only in `useEcampusSync`'s ref during one sync and is cleared when it ends, fails or is cancelled.
- "Atualizar" (⋯ menu and the wide header) opens `RefreshSheet`. `mergeRefresh` keeps the paired matrix when the e-Campus stops publishing it; `diffSync` feeds the "Novidades" card (Visão geral), the unseen marks (shown on the next Semestre visit only) and the retired planned evaluations. An unreachable e-Campus keeps the saved data and toasts "Tentar".
- Semestre: `NowCard` ("Agora", at most 3 items), "Em curso" rows ordered by risk with absences and grade side by side, "Encerradas", and `CourseDetailSheet`. Copy lives in `projection-copy.ts` (past the absence limit the course reads "reprova por falta", whatever the grade). With an MEE below 8 and PF or MF posted, the projection is `finalTaken` ("aprovado/reprovado na final", the final mean with two decimals as the e-Campus prints it): it wins over empty evaluation columns and planned evaluations, stops the classes-left warning and retires the plans. The MEE the e-Campus publishes wins over the computed one; planned evaluations in `semester-storage.ts`, retired when the e-Campus registers more evaluations than when they were planned.
- "Contar como aprovada" (`earlyApproval` / `withEarlyApprovals` in the core, `useCountedApprovals` in the Dashboard): only a settled approval (direct with every grade in, or a passed final; absences and course load known and within the limit; regular terms only). The store keeps the codes per term, the grade is recomputed on every sync, a posted course loses its mark, and every screen reads the transcript with those `matriculado` rows of the same term approved; `applied` (what really counts) drives the row, the sheet and the overview card. The official CR and percent are dropped only while a row is actually swapped, and the pace leaves out the approved hours of the term in progress.
- `#/privacidade` (`PrivacyPage`) renders above every app state. `lib/contact.ts` holds the contact address, which only the owner fills in; empty shows "Contato em breve".

## Planejamento
- The plan (chosen courses and grades) is stored under `planning-plan` (`features/planning/plan-storage.ts`), keyed by `datasetKey` (course code + version): a refresh of the same version keeps it, another course or version starts empty. "Limpar dados" clears it with the dataset (`App.tsx`, `handleClear`).
- Toasts: Sonner sets its offsets as inline custom properties, so `index.css` sets `bottom` with `!important`, from `--bottom-chrome` (tab bar + the "Meu semestre" bar while `PlanningBoard` shows it below lg, via `useBodyData('bottomAccessory', ...)`).

## API parsing
- PDF parsing runs in a terminable worker thread: `apps/api/src/parser-worker.ts`, started by `parser-worker-client.ts`. This is what lets the 10 s timeout actually stop pdfjs; a main-thread parse could not be interrupted.
- The worker also reads a transcript on its own (`parseTranscriptInWorker`), for the flow where the matrix comes from the e-Campus.
- **The matrix is read in the process, not in the worker** (`parseCurriculumDocument`). It is a small public document
  (a few hundred milliseconds) and a worker start costs seconds — in the test run, where the worker boots through
  tsx, it cost 10 to 13 s per request and made the suite flaky. Keep the matrix out of the worker.
- tsup emits `dist/parser-worker.js` next to `dist/server.js`. The Docker image needs it, and it copies all of `dist/`.

## PWA
- Config in `apps/web/src/pwa/pwa-options.ts` (`vite-plugin-pwa` 2.x, `registerType: 'prompt'`, Workbox `generateSW`). Precache: js, css, html, woff2, svg, png. The manifest `theme_color` is pen blue `#2A5BD7` and `background_color` is `#F4F4F2`; the `theme-color` metas in `index.html` follow the color scheme (`#F4F4F2` light, `#0E0F11` dark).
- **The SW never caches `/api` or PDFs**: both are NetworkOnly and excluded from the `navigateFallback` (`navigateFallbackDenylist`). Workbox matches a RegExp `runtimeCaching.urlPattern` against the full href, so those rules are functions that test `url.pathname`. `pwa-options.test.ts` pins this by calling the matchers with real URLs.
- The API serves `sw.js`, `workbox-*.js` and `manifest.webmanifest` (the files `vite-plugin-pwa` emits with `registerType: 'prompt'` and the virtual register module) with `Cache-Control: no-cache`; the manifest as `application/manifest+json`. The CSP sets `worker-src` and `manifest-src` to `'self'` explicitly (`apps/api/test/pwa-static.test.ts`).
- Icons (192, 512, 512 maskable, apple-touch 180) are generated from `brand/icon.svg` by `scripts/generate-icons.mjs`. Never edit the PNGs by hand.
- UX: `PwaUpdatePrompt` (toast "Nova versão disponível", stays until dismissed through its close button; `useRegisterSW`), `useInstallApp` (native prompt, or the iOS Safari steps dialog), `useOnline` (disables "Ler meus PDFs" offline). The `virtual:pwa-register/react` module is stubbed in `test-setup.ts`.

## Core fixture
- `packages/core/src/__fixtures__/sample.ts` is FICTIONAL (`@easy-grades/core/fixtures`). Conference against real PDFs exists only in the local test `apps/api/test/real-pdfs.test.ts`, which is skipped unless `report.pdf` and `historico.pdf` sit at the repo root (or in `REAL_PDF_DIR`). Never commit those PDFs.

## Deploy
- `docker build -t easy-grades .` → single image; `PORT` (8080), `STATIC_DIR`, `TRUST_PROXY` (a hop count; production runs `1`. The old value `true` now means one hop too, so a service still configured with it is safe; never set `1` on an image older than `parseTrustProxy`, which reads it as off and puts every user in one rate-limit bucket).
  - Cloud Run appends the real client address as the last `X-Forwarded-For` entry and keeps whatever the caller sent before it (checked with `DIAG_IP` on 2026-12-17). `TRUST_PROXY=true` would take the first entry, which the caller controls, and both the per-IP sign-in limits and the request rate limit could be dodged. Fastify 5 ignores a bare number, so `parseTrustProxy` (`apps/api/src/trust-proxy.ts`) turns the count into a function; typos fail the boot. Trusting the first hop holds only while traffic reaches the container straight from the Google front end; an external load balancer would add a hop.
- Production: Cloud Run service `easy-grades`, project `easy-grades-ufam`, region `us-central1` (Tier 1: the free tier covers it, including North America egress). URL: https://easygrades.com.br (the service's own address, https://easy-grades-951677258273.us-central1.run.app, keeps working and is what the CD smoke-tests)
- **Domain:** `easygrades.com.br` and `www.easygrades.com.br` are Cloud Run domain mappings (free, Google-managed certificate; a load balancer would cost a fixed monthly fee). The zone lives on registro.br's DNS in advanced mode: the A/AAAA records and the `www` CNAME come from `gcloud beta run domain-mappings describe --domain <domain> --region us-central1`, and the `google-site-verification` TXT proves the ownership, so keep it.
  - The API answers `www` with a 308 to the bare domain (`apps/api/src/app.ts`), because IndexedDB is per origin and two hosts would split the student's saved data.
  - For the same reason, data saved on the `run.app` address does not show up on the new domain; `run.app` is not redirected, so it stays reachable there.
- **CD deploys every merge to main** (`.github/workflows/cd.yml`, runs after CI succeeds on a push to main):
  1. `image`: builds once and pushes `ghcr.io/<owner>/<repo>:{sha-<commit>,latest}`.
  2. `deploy` (GitHub environment `production`): pulls that image **by digest**, pushes it to Artifact Registry `us-central1-docker.pkg.dev/easy-grades-ufam/easy-grades/easy-grades:sha-<commit>`, runs `gcloud run deploy --image` and smoke-tests `/api/health`.
  - Only the image changes. Service account, scaling, memory, env vars and public access live on the service; change them by hand with your own gcloud account (`gcloud run services update ...`).
  - Image names are forced lowercase: `github.repository` keeps the owner's case and Docker rejects uppercase references, so the `image` job emits `ghcr.io/danieltrindade/easy-grades`. `gcloud` runs with `CLOUDSDK_AUTH_ACCESS_TOKEN` (the auth action's access token); no credentials file is written.
- **Pipeline security (do not weaken):**
  - No service-account key exists. GitHub authenticates through Workload Identity Federation: pool `github`, provider `easy-grades`. The provider's attribute condition accepts only repository_id 1414027694, owner_id 29515575, `ref == refs/heads/main` and `environment == production`. The deployer impersonation is bound only to subject `repo:DanielTrindade@29515575/easy-grades@1414027694:environment:production` (immutable subject format: repos created after 2026-07-15 carry owner/repo IDs in `sub`).
  - The `production` environment only allows the `main` branch. Its variables are `GCP_PROJECT_ID`, `GCP_REGION`, `GCP_WIF_PROVIDER` and `GCP_DEPLOYER_SA`. None of them is secret.
  - Deployer `github-deployer@easy-grades-ufam.iam.gserviceaccount.com` has three grants and none at project level: `run.developer` on the service, `artifactregistry.writer` on the `easy-grades` repo, and `iam.serviceAccountUser` on the runtime account. It cannot change IAM; this was tested by impersonation.
  - Runtime account: `easy-grades-run@...`, with no roles. Never run the service as the default Compute account, which has Editor on the project.
  - Workflow token: `permissions: {}` at the top, then per job. Only `deploy` gets `id-token: write`. The access token lives 15 min, no credentials file is written, checkout uses `persist-credentials: false`, and the Google actions are pinned by commit SHA.
  - `concurrency: cd-production` never cancels a deploy halfway.
- Manual fallback (personal gcloud account): `gcloud run deploy easy-grades --source . --project easy-grades-ufam --region us-central1 --quiet`. `.gcloudignore` keeps `*.pdf` (the real PDFs at the root), node_modules and dist out of the upload. Check it with `gcloud meta list-files-for-upload .` after changing it.
- Zero-cost guards:
  - min-instances 0 and max-instances 2;
  - Artifact Registry cleanup policies (`easy-grades` and `cloud-run-source-deploy`) keep the 2 newest images;
  - the source bucket deletes objects after 3 days;
  - a 5 BRL budget sends alerts;
  - the `_Default` log sink excludes Cloud Run request logs, which would otherwise store client IPs.
