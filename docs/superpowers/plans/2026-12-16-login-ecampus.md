# Entrar com o e-Campus — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O aluno entra com CPF e senha do e-Campus e o app traz, numa requisição sem estado, o histórico e as notas e faltas do semestre. O histórico alimenta tudo o que já existe; as notas e faltas vão para a tela nova "Semestre". Tudo fica guardado só no aparelho, e cada atualização mostra o que mudou.

**Architecture:**
- **Core:** schemas, códigos de erro e contas puras do semestre (frequência, projeção, novidades e o cartão "Agora").
- **API:**
  - uma sessão HTTP com allowlist, criada e descartada a cada requisição;
  - um parser do HTML de notas;
  - um guarda contra abuso que vive só na memória;
  - a rota `POST /api/ecampus/sync`, que faz login, perfil, PDF e notas e sai do e-Campus num `finally`. A resposta vem em NDJSON, com as etapas.
- **Web:** armazenamento v2, entrada com login, sheet de atualizar, tela Semestre como primeira aba e página de privacidade.

**Tech Stack:** TypeScript estrito, Fastify 5, zod 4, cheerio (novo, só na API), Vitest 5, React 19, Tailwind v4, shadcn 4, idb-keyval.

**Spec:** `docs/superpowers/specs/2026-12-16-login-ecampus-design.md`. Ler antes de começar; a spec é a autoridade. Apoio:
- `docs/research/2026-12-16-seguranca-login-ecampus.md`
- `docs/research/2026-12-16-ecampus-paginas-autenticadas.md`
- `docs/research/2026-12-16-ecampus-amostras/getNotas-fragmento.html`
- mockups em `docs/superpowers/specs/2026-12-16-login-ecampus-mockups/` (`entrada.html`, `semestre.html`)

## Global Constraints

- **Senha, cookie e sessão do e-Campus nunca saem da requisição.** Não vão para disco, log, token, fila, cache nem resposta. O logout roda num `finally` em todo caminho, inclusive erro, timeout e cliente que desconecta.
- **Whitelist de saída:** só os schemas do core. Nome, matrícula, CPF, perfil e docente nunca entram em schema, resposta, log ou fixture.
- **Allowlist de rede:**
  - só `https://ecampus.ufam.edu.br`, nos caminhos de `ECAMPUS_PATHS` (Task 4);
  - redirecionamento manual;
  - verificação de TLS sempre ligada.
- **Limites de leitura:** PDF até 5 MB (`MAX_FILE_BYTES`), HTML até 1 MB.
- **Limites contra abuso, por instância:**
  - 2 falhas de senha por CPF a cada 15 min, e um sucesso zera;
  - 10 falhas por IP a cada 15 min;
  - 60 syncs por IP a cada 15 min;
  - 30 logins por minuto no total.
  - A mensagem nunca diz quantas tentativas restam.
- **Regras acadêmicas (Res. 023/2017):**
  - MEE ponderada pelos pesos;
  - aprova direto com MEE ≥ 8;
  - média final `MF = (2·MEE + PF)/3`, aprovando com MF ≥ 5;
  - presença mínima de 75%, com limite de faltas `⌊0,25 × CH⌋`;
  - cada aula perdida soma 2 faltas, e as aulas que ainda podem ser perdidas são `⌊(limite − FT)/2⌋`;
  - a nota necessária é arredondada **para cima** em 0,1.
- **Copy:** PT-BR, sentence case, voz "você", sem caixa alta, sem "→".
- **Status:** sempre ícone + texto. **Âmbar = atenção, vermelho = já perdido.**
- **Visual Caneta:**
  - tokens de `index.css`;
  - `glass` só na navegação (tab bar, header, sheet, toast, ⋯);
  - cartões e listas opacos;
  - um único `accent` por tela;
  - alvos ≥ 44 px.
- **Componentes:** `Card`, `ListGroup`/`ListGroupRow`, `DetentSheet`, `Button`, `Input` e `StatusBadge`. Nada de editar `src/components/ui/` além dos patches do CLAUDE.md.
- **TDD:** o teste que falha vem primeiro.
- **Gates por tarefa:** `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build` passando. Se a tarefa toca `apps/web`, também `pnpm react-doctor:changed` com 0 erros, corrigindo em vez de suprimir.
- **Commits:** um por tarefa, com a mensagem indicada. Nenhum `Co-Authored-By` nem trailer de agente.
- **Nunca:**
  - abrir `report.pdf` ou `historico.pdf` reais;
  - mexer em `git config`;
  - fazer login no e-Campus (só o dono roda o smoke da Task 8);
  - escrever o e-mail ou o CPF de alguém em arquivo do repositório.

## Review Focus

Falhas que nenhum teste de caminho feliz pega. Cada uma tem um teste na tarefa dona, marcado **[RF-n]**.

1. **[RF-1] O e-Campus devolve a página de login no meio do fluxo**, com a sessão caída depois do login. Esperado: `ECAMPUS_UNAVAILABLE`, logout chamado, sem laço. *(Task 4)*
2. **[RF-2] O cliente fecha a aba ou cancela durante o sync.** Esperado: o servidor aborta as buscas e ainda chama `GET /home/logout`. *(Task 7)*
3. **[RF-3] Peso ou nota em formato inesperado** (`1,5x`, `2X`, `10,00`, célula com `&nbsp;`). Esperado: aceita quando dá para ler sem ambiguidade; senão `semester: null` com `semesterError: 'ECAMPUS_CHANGED'`, e o histórico continua chegando. *(Task 5)*
4. **[RF-4] O mesmo CPF digitado com e sem máscara** (`123.456.789-09` e `12345678909`). Esperado: conta no mesmo contador de falhas. *(Task 6)*
5. **[RF-5] Disciplina do semestre que não está na matriz**, como uma optativa de outro currículo. Esperado: mostra só o número de faltas, sem limite nem "restam", e a tela não quebra. *(Task 2, Task 13)*

## Branches & review

| Branch (a partir de `main`) | Tarefas | Paralelismo |
|---|---|---|
| `feat/ecampus-core` | 1–3 | em sequência (a 3 usa as funções da 2) |
| `feat/ecampus-api` | 4–8 | 4, 5 e 6 em paralelo; 7 depois delas; 8 por último |
| `feat/ecampus-web` | 9–14 | 9 e 10 em paralelo; 11–13 em sequência; 14 por último |

- `feat/ecampus-api` e `feat/ecampus-web` saem de `main` **depois** do merge de `feat/ecampus-core`. A web só junta a API depois do merge dela.
- Execução por **Orca orchestration** (skills `orca-cli` e `orchestration`). O coordenador só despacha e roteia.
- **Implementadores:**
  - tarefas ímpares: **OpenCode v2** (`opencode2`), com `opencode-go/deepseek-v4.1-flash#max` no `opencode.json` excluído do git na raiz do worktree;
  - tarefas pares: **Codex** `gpt-6-luna`, esforço high.
- **Revisão:** Claude `claude-opus-5-5`, esforço medium, a cada tarefa e na branch inteira. Sem Opus, Codex `gpt-6.1-sol`, esforço low. As correções voltam para um implementador.
- **Board:** cada worktree com `--workspace-status` e um comentário curto em PT-BR, atualizado a cada despacho, revisão e merge.
- **Merge:** `--no-ff` em `main` depois da revisão da branch. Antes do push, `gh auth status` na conta pessoal; o pre-push roda `pnpm react-doctor:gate`.

---

### Task 1: Core — schemas do semestre e do sync, erros novos e CPF

**Files:**
- Create: `packages/core/src/semester-schemas.ts`, `packages/core/src/cpf.ts`
- Modify: `packages/core/src/errors.ts`, `packages/core/src/index.ts`, `apps/api/src/errors.ts`, `apps/api/src/parsers/documents.ts`
- Test: `packages/core/src/semester-schemas.test.ts`, `packages/core/src/cpf.test.ts`, `packages/core/src/errors.test.ts` (criar se não existir)

**Interfaces:**
- Produces:
  - `PERIODS = ['1', '2', 'ferias1', 'ferias2', 'especial'] as const`, `type Period`
  - `PERIOD_CODES: Record<string, Period>` = `{ '201': '1', '202': '2', '203': 'ferias1', '204': 'ferias2', '401': 'especial' }`
  - `EvaluationSchema = z.object({ index: z.number().int().min(1).max(10), weight: z.number().positive().max(100), grade: z.number().min(0).max(10).nullable() })`
  - `SemesterCourseSchema = z.object({ code: z.string().regex(/^[A-Z0-9]{3,10}$/), name: z.string().min(1).max(200), classGroup: z.string().max(12), evaluations: z.array(EvaluationSchema).max(10), mee: Grade, pf: Grade, mf: Grade, absences: z.number().int().min(0).max(999).nullable(), status: z.string().max(4).nullable(), posted: z.boolean() })`, onde `Grade = z.number().min(0).max(10).nullable()`
  - `SemesterSchema = z.object({ year: z.number().int().min(1960).max(2100), period: z.enum(PERIODS), courseCode: z.string().regex(/^[A-Z0-9]{2,8}$/), courses: z.array(SemesterCourseSchema).max(30) })`
  - `SyncStageSchema = z.enum(['historico', 'notas', 'montando'])`
  - `SyncResultSchema = z.object({ curriculum: CurriculumSchema.nullable(), curriculumError: z.literal('CURRICULUM_NOT_FOUND').optional(), transcript: TranscriptSchema, semester: SemesterSchema.nullable(), semesterError: z.literal('ECAMPUS_CHANGED').optional() })`
  - `SyncLineSchema = z.union([z.object({ stage: SyncStageSchema }), z.object({ result: SyncResultSchema }), ErrorResponseSchema])`
  - `ProfileOptionSchema = z.object({ courseCode: z.string().regex(/^[A-Z0-9]{2,8}$/), label: z.string().max(220) })`
  - tipos `Evaluation`, `SemesterCourse`, `Semester`, `SyncStage`, `SyncResult`, `ProfileOption`
  - `isValidCpf(input: string): boolean` e `normalizeCpf(input: string): string | null` (11 dígitos, ou `null` se inválido)
  - `checkPairing(curriculum: Curriculum, transcript: Transcript): boolean`, com a mesma regra de `buildParseResponse`
- `ErrorResponseSchema` ganha `options: z.array(ProfileOptionSchema).max(10).optional()` dentro de `error`.
- `ERROR_CODES` ganha `ECAMPUS_AUTH`, `ECAMPUS_LOCK_GUARD`, `ECAMPUS_UNAVAILABLE`, `ECAMPUS_CHANGED`, `PROFILE_CHOICE`, `CURRICULUM_NOT_FOUND` e `INVALID_CPF`, com as mensagens **exatas** da spec §6.7. Para `PROFILE_CHOICE`, a mensagem é "Seu CPF tem mais de um curso ativo. Escolha qual acompanhar.".

- [ ] **Step 1: Criar a branch `feat/ecampus-core` a partir de `main`.**
- [ ] **Step 2: Escrever os testes que falham.**
  - `cpf.test.ts`:
    - `isValidCpf('123.456.789-09')` e `isValidCpf('12345678909')` são `true`;
    - `'11111111111'`, `'123.456.789-00'` e `'1234567890'` são `false`;
    - `normalizeCpf(' 123.456.789-09 ') === '12345678909'`;
    - `normalizeCpf('abc') === null`.
  - `semester-schemas.test.ts`:
    - um semestre com `{ index: 3, weight: 2, grade: null }` passa;
    - `grade: 10.5` falha, e `period: 'verao'` falha;
    - chaves extras (`matricula`, `nome`) somem no `parse`, provando a whitelist;
    - `SyncLineSchema` aceita `{ stage: 'notas' }`, `{ result: … }` e `{ error: { code: 'ECAMPUS_AUTH', message } }`;
    - `checkPairing` devolve `false` quando curso ou versão diferem (fixtures de `__fixtures__/sample.ts`).
  - `errors.test.ts`: todo código tem mensagem não vazia, e `ERROR_MESSAGES.ECAMPUS_LOCK_GUARD` contém "5 erros".
- [ ] **Step 3: Rodar `pnpm --filter @easy-grades/core test`.** Esperado: FAIL (módulos inexistentes).
- [ ] **Step 4: Implementar.**
  - Exportar tudo pelo barrel.
  - `isValidCpf` usa os dígitos verificadores padrão e rejeita sequências repetidas.
  - `ERROR_STATUS` da API: `ECAMPUS_AUTH` 401, `ECAMPUS_LOCK_GUARD` 429, `ECAMPUS_UNAVAILABLE` 503, `ECAMPUS_CHANGED` 502, `PROFILE_CHOICE` 409, `CURRICULUM_NOT_FOUND` 404, `INVALID_CPF` 400.
  - `buildParseResponse` passa a usar `checkPairing`.
- [ ] **Step 5: Rodar `pnpm test` e `pnpm typecheck`.** Esperado: PASS.
- [ ] **Step 6: Commit** — `feat(core): semester and sync schemas, e-Campus error codes and CPF validation`

### Task 2: Core — frequência e projeção do semestre

**Files:**
- Create: `packages/core/src/semester.ts`
- Test: `packages/core/src/semester.test.ts`

**Interfaces:**
- Consumes: `Evaluation`, `SemesterCourse`, `Curriculum` (Task 1).
- Produces:
  - `type Tone = 'ok' | 'warning' | 'danger'`
  - `interface Attendance { absences: number; limit: number | null; classesLeft: number | null; tone: Tone }`
  - `attendance(absences: number | null, hours: number | null): Attendance`
    - limite `⌊0,25 × hours⌋`, aulas restantes `⌊(limite − FT)/2⌋`, nunca negativas;
    - tom `danger` quando FT > limite; `warning` quando restam ≤ 2 aulas; `ok` nos demais;
    - sem `hours`, `limit` e `classesLeft` são `null` e o tom é `ok`.
  - `courseHours(curriculum: Curriculum, code: string): number | null`
  - `weightedMean(evaluations: Evaluation[]): number | null` (só as que têm nota; `null` sem nenhuma)
  - `type Projection`:
    - `{ kind: 'posted' }`
    - `{ kind: 'waiting' }`
    - `{ kind: 'direct' }`
    - `{ kind: 'final'; needed: number }`
    - `{ kind: 'finalImpossible' }`
    - `{ kind: 'pending'; mean: number | null; neededForDirect: number | null; directImpossible: boolean; guaranteed: boolean }`
  - `project(course: SemesterCourse, planned?: { weight: number }[]): Projection`
  - `ceilTenth(value: number): number`, com tolerância de ponto flutuante: `ceilTenth(9.25) === 9.3` e `ceilTenth(5) === 5`.

- [ ] **Step 1: Escrever os testes que falham**, com os valores dos mockups.
  - `attendance`:
    - `(12, 60)` → `{ limit: 15, classesLeft: 1, tone: 'warning' }`;
    - `(6, 60)` → `classesLeft: 4`, `ok`;
    - `(8, 90)` → `{ limit: 22, classesLeft: 7 }`;
    - `(16, 60)` → `danger`, `classesLeft: 0`;
    - **[RF-5]** `(4, null)` → `{ absences: 4, limit: null, classesLeft: null, tone: 'ok' }`.
  - `weightedMean` de pesos 2, 2, 1 com notas 6, 7, 9 → `7`.
  - `project`:
    - P1 6,5 (1×), P2 7,0 (1×) e P3 (2×) sem nota → `pending`, `neededForDirect: 9.3`;
    - P1 5,0 (2×), trabalho 8,0 (1×) e P2 (2×) sem nota → `pending`, `directImpossible: true`, `neededForDirect: null`;
    - P1 8,5, P2 9,0 e trabalho (1×) sem nota → `neededForDirect: 6.5`;
    - com uma avaliação prevista de peso 1 somada à P3 (2×), a mesma nota vale para as três unidades de peso pendentes;
    - todas com nota e MEE 5,0 → `{ kind: 'final', needed: 5 }`;
    - MEE 2,0 → `finalImpossible` (precisaria de 11);
    - MEE 8,5 com tudo lançado → `direct`;
    - `posted: true` → `posted`;
    - sem avaliações nem previstas → `waiting`;
    - quando a nota mínima nas pendentes é ≤ 0 → `guaranteed: true`.
- [ ] **Step 2: Rodar `pnpm --filter @easy-grades/core test semester`.** Esperado: FAIL.
- [ ] **Step 3: Implementar e exportar pelo barrel.** A nota necessária `x` sobre os pesos pendentes `Wp` resolve `(Σ peso·nota + Wp·x) / (Wg + Wp) = 8`.
- [ ] **Step 4: Rodar `pnpm --filter @easy-grades/core test`.** Esperado: PASS.
- [ ] **Step 5: Commit** — `feat(core): attendance limit and grade projection for the current term`

### Task 3: Core — novidades e cartão "Agora"

**Files:**
- Create: `packages/core/src/changes.ts`
- Test: `packages/core/src/changes.test.ts`

**Interfaces:**
- Consumes: `Semester`, `Transcript`, `Curriculum`, `attendance`, `project`, `courseHours` (Tasks 1–2).
- Produces:
  - `type Change`, onde `…` são os campos comuns `courseCode: string; courseName: string`:
    - `{ …; kind: 'grade'; label: string; to: number }`
    - `{ …; kind: 'evaluationAdded'; label: string; weight: number }`
    - `{ …; kind: 'absences'; from: number; to: number }`
    - `{ …; kind: 'final'; to: number }`
    - `{ …; kind: 'posted' }`
    - `{ …; kind: 'transcript'; status: string }`
  - `diffSync(prev: { semester: Semester | null; transcript: Transcript } | null, next: { semester: Semester | null; transcript: Transcript }): Change[]`
    - sem `prev`, devolve `[]`;
    - compara por código da disciplina e índice da avaliação;
    - uma disciplina nova no histórico, ou com status alterado, vira `transcript`.
  - `interface NowItem { courseCode: string; tone: 'warning' | 'danger' | 'news'; text: string }`
  - `nowItems(semester: Semester, curriculum: Curriculum | null, changes: Change[]): NowItem[]`
    - no máximo **3**, na ordem `danger`, `warning` e `news`;
    - uma disciplina com risco de falta e de nota vira uma frase só;
    - frases exatas: `"<Nome>: só pode faltar mais 1 aula e precisa de 9,3 na P3."`, `"<Nome>: saiu a P2 (6,0)."` e `"<Nome>: passou do limite de faltas."`.

- [ ] **Step 1: Escrever os testes que falham.**
  - `diffSync`:
    - a P2 de "Estatística Aplicada" passando de `null` para 6 → `{ kind: 'grade', label: 'P2', to: 6 }`;
    - faltas de 10 para 12 → `absences`;
    - `posted` de `false` para `true` → `posted`;
    - sem mudança → `[]`;
    - `prev` nulo → `[]`.
  - `nowItems`, com o semestre do mockup:
    - o 1º item é Sistemas Distribuídos, com a frase exata;
    - o 2º é "Estatística Aplicada: saiu a P2 (6,0).";
    - com 5 riscos, devolve 3;
    - os números saem com vírgula e uma casa.
- [ ] **Step 2: Rodar `pnpm --filter @easy-grades/core test changes`.** Esperado: FAIL.
- [ ] **Step 3: Implementar e exportar.**
- [ ] **Step 4: Rodar `pnpm test`.** Esperado: PASS.
- [ ] **Step 5: Commit** — `feat(core): sync changes and the "Agora" summary`
- [ ] **Step 6: Revisão da branch e merge `--no-ff` em `main`.**

### Task 4: API — sessão HTTP com o e-Campus

**Files:**
- Create: `apps/api/src/ecampus/session.ts`
- Modify: `apps/api/src/ecampus/client.ts` (exportar o semáforo como `ecampusGate`)
- Test: `apps/api/test/ecampus-session.test.ts` e, em `apps/api/test/fixtures/ecampus/`:
  - `login.html`, com "Acesso ecampus";
  - `home-perfis.html`, com um `<select id="perfil">` sintético de dois perfis, "Aluno - 00000000" e "Aluno - 00000001";
  - `notas-index.html`, com `#ano value="2026"` e `#periodo option[selected]=202`;
  - `getNotas.html`, copiado de `docs/research/2026-12-16-ecampus-amostras/getNotas-fragmento.html`.

**Interfaces:**
- Produces:
  - `ECAMPUS_PATHS`, um `Set` com estes caminhos:
    - `/ecampus/home/login`, `/ecampus/home/loginValida`, `/ecampus/home/setModulo/22`, `/ecampus/home/setPerfil`, `/ecampus/home/index` e `/ecampus/home/logout`;
    - `/ecampus/reportHistoricoEscolarAnalitico/index`;
    - `/ecampus/notasEFrequencia/index` e `/ecampus/notasEFrequencia/getNotas`.
  - `class EcampusAuthError`, `class EcampusUnavailableError`
  - `interface Profile { value: string; label: string; active: boolean }`. `active` quando o rótulo começa com "Aluno -". O `value` nunca sai do servidor.
  - `interface EcampusSessionLike`:
    - `login(cpf: string, senha: string): Promise<void>`
    - `activateStudentModule(): Promise<void>`
    - `listProfiles(): Promise<Profile[]>`
    - `selectProfile(value: string): Promise<void>`
    - `fetchTranscriptPdf(): Promise<Uint8Array>`
    - `fetchSemesterHtml(): Promise<{ html: string; year: number; periodCode: string }>`: faz o GET do index para ler os padrões do formulário e depois o POST `getNotas`
    - `logout(): Promise<void>`
  - `createEcampusSession(opts: { signal: AbortSignal; fetch?: typeof fetch }): EcampusSessionLike`
  - `readLimited(response: Response, maxBytes: number): Promise<Uint8Array>`

- [ ] **Step 1: Criar a branch `feat/ecampus-api` a partir de `main`, já com a core mergeada.**
- [ ] **Step 2: Escrever os testes que falham**, com um `fetch` falso que grava as chamadas.
  - **Login:**
    - faz `POST …/home/loginValida` com corpo `usuario=12345678909&senha=s3nh%40&enviar=Entrar`, `redirect: 'manual'` e `User-Agent` começando por `EasyGrades/`;
    - a página com "Acesso ecampus" lança `EcampusAuthError`.
  - **Cookies:** os `Set-Cookie` do login voltam no `Cookie` das chamadas seguintes e não vazam entre duas sessões.
  - **Redirecionamento:** para outro host, ou para um caminho fora da allowlist, lança `EcampusUnavailableError` sem seguir.
  - **[RF-1]** `fetchSemesterHtml` recebendo a página de login lança `EcampusUnavailableError`.
  - **Tamanho:** HTML acima de 1 MB, ou PDF acima de 5 MB, lança `EcampusUnavailableError`.
  - **PDF:** `fetchTranscriptPdf` envia `_action_report=Emitir+Documento` e rejeita uma resposta que não começa com `%PDF-`.
  - **Notas:** `fetchSemesterHtml` lê `ano=2026` e `periodo=202` do index e faz o POST `getNotas` com esses valores.
  - **Perfis:** `listProfiles` lê os dois perfis da fixture.
  - **Logout:** `logout` faz `GET …/home/logout` e não lança nem com 500.
  - **Abort:** abortar o `signal` rejeita as chamadas pendentes.
- [ ] **Step 3: Rodar `pnpm --filter @easy-grades/api test ecampus-session`.** Esperado: FAIL.
- [ ] **Step 4: Implementar.**
  - Cookie jar mínimo com `response.headers.getSetCookie()`.
  - No máximo 3 redirecionamentos, só para o mesmo host e para caminhos da allowlist.
  - Usa o `ecampusGate`.
  - Timeout de 20 s por chamada, e 30 s para o PDF. O logout usa um `AbortSignal.timeout(5000)` **próprio**, independente do `signal` da sessão.
  - Os erros nunca carregam corpo nem URL com dados.
- [ ] **Step 5: Rodar os testes da API.** Esperado: PASS.
- [ ] **Step 6: Commit** — `feat(api): stateless e-Campus session with allowlist and size limits`

### Task 5: API — parser do HTML de notas e frequência

**Files:**
- Create: `apps/api/src/parsers/semester.ts`
- Modify: `apps/api/package.json` (dependência `cheerio`)
- Test: `apps/api/test/semester-parser.test.ts`

**Interfaces:**
- Consumes: `SemesterSchema`, `PERIOD_CODES` (Task 1); a fixture `getNotas.html` (criar aqui se a Task 4 ainda não tiver criado).
- Produces:
  - `class SemesterLayoutError extends Error`
  - `parseSemesterHtml(html: string, ctx: { year: number; periodCode: string }): Semester`. Lança `SemesterLayoutError` quando falta a grade com as 27 colunas da legenda, a segunda tabela ou o código do curso no cabeçalho.
  - `parseProfileCourse(html: string): { courseCode: string; label: string } | null`, que lê só "Curso:" do cabeçalho.

- [ ] **Step 1: Escrever os testes que falham** com a amostra.
  - 6 disciplinas, de `FAK101` a `FAK106`, unidas pela ordem das linhas.
  - FAK101:
    - avaliações `[{ index: 1, weight: 1, grade: 8 }, { index: 2, weight: 1, grade: 9 }, { index: 3, weight: 1, grade: 8.5 }]`;
    - `mee: 8.5`, `absences: 2`, `status: 'AP'`, `posted: true`.
  - FAK103: a avaliação 3 tem `weight: 2, grade: null`; `mee`, `pf` e `mf` são `null`; `posted: false`.
  - FAK105: `status: 'RN'`.
  - FAK106: `evaluations: []`, `absences: null`, `posted: false`.
  - O período sai `'2'` para `periodCode: '202'`, e `courseCode` sai `'XX01'`.
  - O resultado passa em `SemesterSchema`, e o JSON não contém `00000000` nem "Matrícula".
  - **[RF-3]**
    - `1,5x` vira `1.5` e `2X` vira `2`;
    - a nota `10,00` vira `10`;
    - a célula com `&nbsp;` conta como vazia;
    - um peso `abc` lança `SemesterLayoutError`.
  - Um HTML com o cabeçalho e nenhuma disciplina resulta em `courses: []`.
  - Um HTML sem a grade lança `SemesterLayoutError`.
- [ ] **Step 2: Rodar `pnpm --filter @easy-grades/api test semester-parser`.** Esperado: FAIL.
- [ ] **Step 3: Implementar com cheerio** (`load(html)`, sem executar scripts).
  - Sempre `trim()` e trocar a vírgula por ponto.
  - `posted` = a célula EF contém `img[alt="Notas Efetivadas"]`.
- [ ] **Step 4: Rodar os testes.** Esperado: PASS.
- [ ] **Step 5: Commit** — `feat(api): parse the e-Campus grades and attendance page`

### Task 6: API — guarda contra abuso

**Files:**
- Create: `apps/api/src/ecampus/login-guard.ts`
- Test: `apps/api/test/login-guard.test.ts`

**Interfaces:**
- Consumes: `normalizeCpf` (Task 1).
- Produces:
  - `type GuardVerdict = 'ok' | 'cpf' | 'ip' | 'global'`
  - `class LoginGuard` com:
    - `constructor(opts?: { now?: () => number; key?: Uint8Array; ipLimits?: boolean; maxEntries?: number })`
    - `check(cpf: string, ip: string | null): GuardVerdict`
    - `recordAttempt(ip: string | null): void`
    - `recordFailure(cpf: string, ip: string | null): void`
    - `recordSuccess(cpf: string): void`
    - `debugSnapshot(): unknown`, só para testes
  - A chave é o HMAC-SHA256 de `normalizeCpf(cpf)` com uma chave de `crypto.randomBytes(32)` gerada no construtor. O CPF em claro nunca fica em mapa.

- [ ] **Step 1: Escrever os testes que falham**, com relógio falso.
  - **Por CPF:**
    - depois de 2 `recordFailure` do mesmo CPF, `check` devolve `'cpf'`, e 15 min depois volta a `'ok'`;
    - `recordSuccess` zera o contador;
    - **[RF-4]** as falhas de `'123.456.789-09'` e `'12345678909'` contam juntas.
  - **Por IP:**
    - com `ipLimits: true`, 10 falhas do mesmo IP (CPFs diferentes) dão `'ip'`, e 60 `recordAttempt` do mesmo IP em 15 min também;
    - com `ipLimits: false`, o IP nunca bloqueia.
  - **Global:** o 31º login em 1 min dá `'global'`.
  - **Tamanho:** com `maxEntries: 3`, o 4º CPF descarta o mais antigo.
  - **PII:** `JSON.stringify(debugSnapshot())` não contém os 11 dígitos.
- [ ] **Step 2: Rodar o teste.** Esperado: FAIL.
- [ ] **Step 3: Implementar** com janelas fixas por chave e expiração preguiçosa.
- [ ] **Step 4: Rodar o teste.** Esperado: PASS.
- [ ] **Step 5: Commit** — `feat(api): per-CPF, per-IP and global login limits kept in memory`

### Task 7: API — rota `POST /api/ecampus/sync`

**Files:**
- Create: `apps/api/src/routes/ecampus.ts`, `apps/api/src/ecampus/curriculum-lookup.ts`
- Modify:
  - `apps/api/src/app.ts`: `AppOptions` ganha `createEcampusSession?` e `ipLimits?`; `SAFE_ROUTE_IDS` ganha `'/api/ecampus/sync': 'api.ecampus.sync'`; o logger ganha `redact: ['req.body.cpf', 'req.body.senha']`.
  - `apps/api/src/server.ts`: `ipLimits` vem de `ECAMPUS_IP_LIMITS === 'true'`.
- Test: `apps/api/test/ecampus-sync.test.ts`, `apps/api/test/logging.test.ts` (acréscimos)

**Interfaces:**
- Consumes:
  - `EcampusSessionLike`, `EcampusAuthError`, `EcampusUnavailableError` e `createEcampusSession` (Task 4);
  - `parseSemesterHtml`, `parseProfileCourse` e `SemesterLayoutError` (Task 5);
  - `LoginGuard` (Task 6);
  - `SyncResultSchema` e `normalizeCpf` (Task 1);
  - `parseTranscriptInWorker` e `CurriculumService`, que já existem.
- Produces:
  - `findCurriculumIds(service: CurriculumService, courseCode: string, version: string): Promise<{ courseId: number; versionId: number } | null>`
  - Rota com corpo `{ cpf: string; senha: string (1..128); perfilCurso?: string }` e `bodyLimit: 4096`.
    - **Antes do fluxo, respostas HTTP comuns:** `INVALID_CPF`, `ECAMPUS_LOCK_GUARD`, `RATE_LIMITED` (IP ou global), `ECAMPUS_AUTH`, `ECAMPUS_UNAVAILABLE` e `PROFILE_CHOICE` (409 com `options`).
    - **Depois:** `200 application/x-ndjson` com as linhas `{"stage":"historico"}`, `{"stage":"notas"}`, `{"stage":"montando"}` e por fim `{"result":…}` ou `{"error":…}`.

- [ ] **Step 1: Escrever os testes que falham**, com uma sessão falsa injetada (`createEcampusSession`) e o `reader` falso de `curriculum-routes.test.ts`.
  - **Caminho feliz:**
    - as quatro linhas chegam na ordem;
    - `result.transcript.courseCode === 'IE17'`, `result.curriculum` não é nulo e `result.semester.courses.length === 6`;
    - a sessão recebeu `login`, `activateStudentModule`, `fetchTranscriptPdf`, `fetchSemesterHtml` e `logout`, nessa ordem e com `logout` uma vez só.
  - **Senha errada:** 401 `ECAMPUS_AUTH` com logout. Na 3ª tentativa do mesmo CPF, 429 `ECAMPUS_LOCK_GUARD` **sem** chamar `login`.
  - **CPF inválido:** 400 `INVALID_CPF`, sem criar sessão.
  - **Dois perfis ativos:**
    - sem `perfilCurso`, 409 `PROFILE_CHOICE` com `options: [{ courseCode: 'XX01', label: 'XX01 - Curso Fictício (Integral)' }, …]`, e a resposta não contém `00000000`;
    - com `perfilCurso: 'XX01'`, o fluxo segue e chama `selectProfile`.
  - **Layout de notas quebrado:** `semester: null` e `semesterError: 'ECAMPUS_CHANGED'`, com o histórico presente.
  - **Matriz não publicada:** `curriculum: null` e `curriculumError: 'CURRICULUM_NOT_FOUND'`.
  - **e-Campus fora:** `login` lançando `EcampusUnavailableError` → 503 `ECAMPUS_UNAVAILABLE`, com logout.
  - **[RF-2]** Abortar o cliente depois da linha `historico` aborta o `signal` da sessão e chama o logout.
  - **Logs** (em `logging.test.ts`): com o logger capturado, um sync feliz e um com senha errada não deixam nos logs o CPF, a senha, "Acesso ecampus" nem `FAK101`.
- [ ] **Step 2: Rodar `pnpm --filter @easy-grades/api test ecampus-sync logging`.** Esperado: FAIL.
- [ ] **Step 3: Implementar** na ordem da spec §6.1:
  1. validar o corpo e normalizar o CPF;
  2. `guard.check`;
  3. criar a sessão, com um `AbortController` ligado a `request.raw.on('close')` e a um timeout total de 30 s;
  4. `login`, registrando falha ou sucesso no guarda;
  5. `activateStudentModule`;
  6. resolver o perfil. Com mais de um ativo e sem `perfilCurso`, trocar para cada um, ler `parseProfileCourse` em `fetchSemesterHtml` e responder `PROFILE_CHOICE`;
  7. abrir o fluxo NDJSON;
  8. buscar o PDF e passar por `parseTranscriptInWorker`;
  9. buscar as notas e passar por `parseSemesterHtml`;
  10. `findCurriculumIds` e `getCurriculum`;
  11. validar com `SyncResultSchema` e emitir.

  O logout fica sempre no `finally`. Nenhum `catch` loga o erro, só o mapeia para um código.
- [ ] **Step 4: Rodar `pnpm test`.** Esperado: PASS, inclusive o teste de vazamento de PII que já existe.
- [ ] **Step 5: Commit** — `feat(api): POST /api/ecampus/sync with streamed stages and logout on every path`

### Task 8: API — smoke real (só o dono roda) e diagnóstico do IP

**Files:**
- Create: `apps/api/scripts/ecampus-smoke.mts`
- Modify:
  - `apps/api/package.json`: script `ecampus:smoke`;
  - `apps/api/src/app.ts`: rota `GET /api/_diag/ip`, registrada **só** com `opts.diagIp === true`;
  - `apps/api/src/server.ts`: `diagIp` vem de `DIAG_IP === 'true'`.
- Test: `apps/api/test/diag-ip.test.ts`

**Interfaces:**
- Consumes: `createEcampusSession`, `parseSemesterHtml`, `parseTranscriptDocument`.
- Produces: `GET /api/_diag/ip` → `{ forwardedFor: string | null; ip: string }`, devolvido só a quem chamou. Nada é logado.

- [ ] **Step 1: Escrever os testes que falham.**
  - Sem `diagIp`, a rota responde 404.
  - Com `diagIp: true`, devolve o `x-forwarded-for` enviado.
  - O IP não aparece nos logs.
- [ ] **Step 2: Implementar a rota.**
- [ ] **Step 3: Implementar o smoke.**
  - Lê `ECAMPUS_CPF` e `ECAMPUS_SENHA` do ambiente e recusa rodar sem eles.
  - Roda login, módulo, perfis, PDF, notas e logout.
  - Imprime **só a forma**:
    - número de perfis e rótulos reduzidos ao código do curso;
    - bytes do PDF e se ele começa com `%PDF-`;
    - número de disciplinas e quantas têm `posted`;
    - os campos presentes;
    - se o `setPerfil` mudou o curso lido no cabeçalho.
  - Nunca imprime notas, nomes nem matrícula.
- [ ] **Step 4: Rodar `pnpm test`.** Esperado: PASS.
- [ ] **Step 5: Commit** — `chore(api): owner-run e-Campus smoke script and a gated IP diagnostic`
- [ ] **Step 6: Passos do dono** (fora do agente; o resultado vai no PR).
  - **Smoke:** no próprio terminal, `! ECAMPUS_CPF=… ECAMPUS_SENHA=… pnpm --filter @easy-grades/api ecampus:smoke`. Confirma `setPerfil`, `setModulo/22` e o ícone EF.
  - **IP:**
    1. depois do merge, fazer um deploy com `DIAG_IP=true` e abrir `/api/_diag/ip`;
    2. anotar qual entrada do `X-Forwarded-For` é o cliente;
    3. ajustar `trustProxy` e ligar `ECAMPUS_IP_LIMITS=true`;
    4. remover `DIAG_IP`.
- [ ] **Step 7: Revisão da branch, merge `--no-ff` e push.**

### Task 9: Web — tom âmbar, estado "Atenção" e quinta aba

**Files:**
- Modify:
  - `apps/web/src/styles/index.css`: `--warning` e `--warning-tint` nos modos claro, escuro e `prefers-contrast: more`, com os aliases `--color-warning*`;
  - `apps/web/src/styles/tokens.test.ts`;
  - `apps/web/src/components/state-style.ts`;
  - `apps/web/src/lib/use-hash-view.ts`;
  - `apps/web/src/components/section-icons.ts`;
  - `apps/web/src/components/TabBar.tsx` e `apps/web/src/components/SectionNav.tsx`.
- Test: `tokens.test.ts`, `state-style.test.ts`, `TabBar.test.tsx`, `use-hash-view.test.ts` (criar)

**Interfaces:**
- Produces:
  - as classes Tailwind `text-warning`, `bg-warning-tint` e `border-warning`
  - `ATTENTION_STYLE = { icon: TriangleAlert, badge: 'bg-warning-tint text-warning border-warning-tint', iconColor: 'text-warning' }`
  - `VIEWS = ['semestre', 'visao-geral', 'fluxograma', 'disciplinas', 'planejamento']` e `VIEW_LABELS.semestre = 'Semestre'`
  - `TAB_LABELS: Record<View, string>`, igual a `VIEW_LABELS` exceto `planejamento: 'Planejar'`
  - `viewFromHash(hash: string, fallback: View = 'visao-geral'): View` e `useHashView(fallback?: View): View`
  - `SECTION_ICONS.semestre = Gauge`

- [ ] **Step 1: Criar a branch `feat/ecampus-web` a partir de `main`, já com a core e a API mergeadas.**
- [ ] **Step 2: Escrever os testes que falham.**
  - **Contraste:** `--warning` sobre `--canvas`, `--surface` e `--warning-tint` fica ≥ 4,5:1 nos três modos.
  - **Hash:** `viewFromHash('#/semestre') === 'semestre'`, `viewFromHash('', 'semestre') === 'semestre'` e `viewFromHash('#/xyz') === 'visao-geral'`.
  - **TabBar:** renderiza 5 links na ordem de `VIEWS`, com o rótulo "Planejar". A pílula usa `translateX(0%)` em `semestre` e largura de 1/5.
- [ ] **Step 3: Rodar `pnpm --filter @easy-grades/web test`.** Esperado: FAIL.
- [ ] **Step 4: Implementar.**
  - **Tokens:** claro `#8F5600`/`#FBEFD9`, escuro `#F0B35B`/`#3A2B12`. Sob `prefers-contrast: more`, `--warning` vira `#6F4200` no claro e `#FFC97A` no escuro.
  - **TabBar:** `grid-cols-5` e `w-[calc((100%-0.5rem)/5)]`.
  - **SectionNav:** ganha a aba nova. No desktop, o rótulo continua "Planejamento".
- [ ] **Step 5: Rodar `pnpm test` e `pnpm react-doctor:changed` e conferir a tab bar em 320 px no navegador.** Esperado: PASS, 0 erros, sem rótulo cortado.
- [ ] **Step 6: Commit** — `feat(web): attention tone, Semestre tab and five-tab bar`

### Task 10: Web — armazenamento v2, identidade do dataset e modo sem salvar

**Files:**
- Modify: `apps/web/src/lib/storage.ts`, `apps/web/src/features/planning/plan-storage.ts`, `apps/web/src/lib/aacc-storage.ts`, `apps/web/src/App.tsx`, `apps/web/src/features/planning/PlanningScreen.tsx`
- Create: `apps/web/src/features/semester/semester-storage.ts`, que guarda as avaliações previstas e as disciplinas com novidade ainda não vistas
- Test: `storage.test.ts`, `plan-storage.test.ts` (criar se não existir), `semester-storage.test.ts`

**Interfaces:**
- Consumes: `SyncResult`, `Semester`, `ParseResponse`.
- Produces:
  - `STORAGE_VERSION = 2`
  - `interface DatasetData { curriculum: Curriculum; transcript: Transcript; semester: Semester | null }`
  - `interface Dataset { data: DatasetData; savedAt: string; revealed: boolean; source: 'ecampus' | 'pdf'; profileCourse: string | null; ephemeral: boolean }`
  - `datasetKey(data: DatasetData): string` → `` `${curriculum.courseCode}:${curriculum.version}` ``
  - `setPersistence(enabled: boolean): void` e `isPersistent(): boolean`. Com `false`, toda escrita de `storage.ts`, `plan-storage.ts`, `aacc-storage.ts` e `semester-storage.ts` vira no-op.
  - `saveDataset(data: DatasetData, meta: { source; profileCourse; previous: Dataset | null }): Promise<Dataset>`. Mantém `revealed` quando o `datasetKey` bate com o anterior.
  - `loadPlan(key: string)` e `savePlan(key: string, state)`, com `PLAN_STORAGE_VERSION = 2` e o campo `datasetKey`
  - `loadPlanned(period: string, courseCode: string): Promise<{ weight: number }[]>` e `savePlanned(period, courseCode, items)`
  - `reconcilePlanned(semester: Semester): Promise<string[]>`: devolve os códigos cujas previsões foram descartadas porque o e-Campus cadastrou uma avaliação nova
  - `loadUnseen(): Promise<string[]>`, `saveUnseen(codes: string[])` e `clearUnseen()`
  - `clearAll(): Promise<void>`: apaga dataset, plano, AACC, previsões e novidades

- [ ] **Step 1: Escrever os testes que falham.**
  - **Migração:** um registro v1 carrega com `semester: null` e `source: 'pdf'`.
  - **Plano:**
    - um plano v1 com o `savedAt` do dataset carregado migra para `datasetKey` sem se perder;
    - `saveDataset` do mesmo curso e versão mantém `revealed: true` e o plano;
    - com outro curso, o plano não carrega.
  - **Modo sem salvar:** com `setPersistence(false)`, nenhum `save*` escreve (o IndexedDB fica vazio). `setPersistence(true)` volta a escrever.
  - **Previsões:** `reconcilePlanned` descarta as de `FAK103` quando o número de avaliações cadastradas sobe e devolve `['FAK103']`.
  - **Limpar:** `clearAll` apaga todas as chaves.
- [ ] **Step 2: Rodar os testes.** Esperado: FAIL.
- [ ] **Step 3: Implementar.** Ajustar `App.tsx` para usar `clearAll` e a nova assinatura de `saveDataset`, e o `PlanningScreen` para `datasetKey`.
- [ ] **Step 4: Rodar `pnpm test` e `pnpm react-doctor:changed`.** Esperado: PASS, 0 erros.
- [ ] **Step 5: Commit** — `feat(web): storage v2 keyed by course and version, with a no-save mode`

### Task 11: Web — entrada com o e-Campus

**Files:**
- Modify: `apps/web/src/lib/api.ts`, `apps/web/src/App.tsx`, `apps/web/src/features/upload/UploadScreen.tsx` (vira o caminho do PDF dentro da entrada)
- Create:
  - `apps/web/src/lib/ndjson.ts`
  - em `apps/web/src/features/entry/`: `EntryScreen.tsx`, `EcampusLoginForm.tsx`, `SyncProgress.tsx`, `ProfileChoice.tsx`, `use-ecampus-sync.ts` e `cpf-mask.ts`
- Test: `ndjson.test.ts`, `api.test.ts` (acréscimos), `EcampusLoginForm.test.tsx`, `EntryScreen.test.tsx`, `use-ecampus-sync.test.ts`

**Interfaces:**
- Consumes: `SyncLineSchema`, `SyncResultSchema`, `ProfileOption`, `isValidCpf`, `normalizeCpf` e `checkPairing` (Task 1); `saveDataset` e `setPersistence` (Task 10).
- Produces:
  - `readNdjson(body: ReadableStream<Uint8Array>, onLine: (line: unknown) => void): Promise<void>`
  - `syncEcampus(input: { cpf: string; senha: string; perfilCurso?: string }, onStage: (stage: SyncStage) => void, signal?: AbortSignal): Promise<SyncResult>`. `ApiError` ganha `options?: ProfileOption[]`.
  - `fetchCurriculum(courseId: number, versionId: number, signal?: AbortSignal): Promise<Curriculum>`
  - `formatCpf(digits: string): string`, com máscara progressiva `000.000.000-00`
  - `useEcampusSync()` → `{ state, start(input), choose(courseCode), cancel() }`. `state` é um destes:
    - `{ kind: 'idle' }`
    - `{ kind: 'syncing'; stage: 'login' | SyncStage }`
    - `{ kind: 'choose'; options: ProfileOption[] }`
    - `{ kind: 'error'; code: ErrorCode; message: string }`
    - `{ kind: 'done'; result: SyncResult }`
  - A senha vive só no estado do formulário e no fechamento de `start`. Ela é descartada em `done`, `error` e `cancel`.
  - `EntryScreen` recebe `{ onReady(result: SyncResult, meta: { profileCourse: string | null; ephemeral: boolean }): void; onPdf(data: ParseResponse): void; onCancel?: () => void }`.

- [ ] **Step 1: Escrever os testes que falham.**
  - **`readNdjson`:** com pedaços que cortam uma linha ao meio, entrega 3 objetos; uma linha inválida lança `ApiError('INTERNAL')`.
  - **`syncEcampus`:**
    - chama `onStage` com `historico`, `notas` e `montando` e resolve com o `result`;
    - 409 vira `ApiError` `PROFILE_CHOICE` com `options`;
    - uma linha `{ error }` no meio rejeita com o código dela.
  - **Formulário:**
    - os campos têm `autocomplete="username"`, `inputmode="numeric"` e `autocomplete="current-password"`;
    - CPF inválido mostra "CPF inválido." sem chamar a API;
    - o botão do olho alterna o `type` da senha;
    - o aviso contém "não fica guardada", e o link "Como tratamos seus dados" aponta para `#/privacidade`;
    - "Não salvar neste aparelho" envia `ephemeral: true`.
  - **Erros:**
    - `ECAMPUS_AUTH` aparece no campo de senha, com `aria-invalid` e "CPF ou senha incorretos.";
    - `ECAMPUS_LOCK_GUARD` aparece num aviso âmbar acima do formulário.
  - **Carregamento:** `SyncProgress` marca "Entrar no e-Campus" como concluída quando chega `historico`. "Cancelar" aborta e volta a `idle`.
  - **Mais de um curso:** `PROFILE_CHOICE` mostra "Qual curso você quer acompanhar?" com um rádio por opção, e "Continuar" refaz o sync com `perfilCurso`.
  - **Matriz ausente:** com `curriculum: null`, aparece o `CurriculumPicker` existente, que chama `fetchCurriculum`. Se `checkPairing` falhar, aparece a mensagem de `CURRICULUM_MISMATCH`.
  - **PDF:** "Prefiro enviar o PDF do histórico" leva ao fluxo atual, que continua funcionando.
- [ ] **Step 2: Rodar os testes.** Esperado: FAIL.
- [ ] **Step 3: Implementar conforme `entrada.html`.**
  - Fundo `grid-paper`, `BrandMark`, o título atual e o subtítulo exato da spec.
  - O formulário num `Card`, com "Entrar com o e-Campus" como `Button variant="accent"`. Duas colunas a partir de lg.
  - Offline, o botão fica desativado (`useOnline`).
  - No `App.tsx`:
    - o estado `upload` renderiza `EntryScreen`;
    - `onReady` chama `setPersistence(!ephemeral)` e `saveDataset(…, { source: 'ecampus' })`, e leva o hash para `/semestre` quando há semestre;
    - `onPdf` mantém `/visao-geral`.
- [ ] **Step 4: Rodar `pnpm test` e `pnpm react-doctor:changed`.** Esperado: PASS, 0 erros.
- [ ] **Step 5: Commit** — `feat(web): sign in with the e-Campus, with real progress and profile choice`

### Task 12: Web — atualizar, "Atualizado em", fora do ar e novidades

**Files:**
- Create: `apps/web/src/features/entry/RefreshSheet.tsx`, `apps/web/src/features/semester/ChangesCard.tsx`
- Modify: `apps/web/src/components/Dashboard.tsx`, `OptionsMenu.tsx`, `PageTitle.tsx`, `apps/web/src/App.tsx`
- Test: `RefreshSheet.test.tsx`, `ChangesCard.test.tsx`, `Dashboard.test.tsx` e `OptionsMenu.test.tsx` (acréscimos)

**Interfaces:**
- Consumes: `EcampusLoginForm` (com a prop `variant: 'entry' | 'refresh'`) e `useEcampusSync` (Task 11); `diffSync` (Task 3); `saveDataset`, `saveUnseen` e `reconcilePlanned` (Task 10).
- Produces:
  - `RefreshSheet` com `{ open; onOpenChange; lastUpdated: string; profileCourse: string | null; onSynced(result: SyncResult): void; returnFocusRef }`
  - `ChangesCard` com `{ changes: Change[]; since: string }`
  - `Dashboard` ganha `onRefreshed(result: SyncResult): void`
  - `PageTitle` ganha `updatedAt?: string`, e a linha de contexto vira "<curso> · atualizado hoje, 14:32" (hoje, ontem ou dd/mm)

- [ ] **Step 1: Escrever os testes que falham.**
  - **Onde fica "Atualizar":** um item no menu ⋯ e, a partir de lg, um botão `ghost` no header. Offline, os dois ficam desativados.
  - **A sheet:** mostra "Atualizar", "Última atualização: 14/12, 09:10" e o `accent` "Atualizar agora". O envio usa o `perfilCurso` salvo.
  - **e-Campus fora:** `ECAMPUS_UNAVAILABLE` fecha a sheet e mostra o toast "O e-Campus não respondeu. Seus dados de 14/12 continuam aqui." com a ação "Tentar", que reabre a sheet. O dataset não muda.
  - **Com mudanças:** `ChangesCard` aparece no topo da Visão geral com "Desde 14/12" e uma linha por mudança. Exemplos: "Estatística Aplicada · P2 6,0" e "Sistemas Distribuídos · faltas 10 para 12" (sem "→"). `saveUnseen` grava os códigos.
  - **Sem mudanças:** o toast "Tudo em dia desde 14/12.", sem cartão.
  - **Previsões descartadas:** o toast "O e-Campus cadastrou novas avaliações em <Nome>; suas previsões foram removidas.".
- [ ] **Step 2: Rodar os testes.** Esperado: FAIL.
- [ ] **Step 3: Implementar** com `DetentSheet` em `medium` e toasts do `sonner`.
- [ ] **Step 4: Rodar `pnpm test` e `pnpm react-doctor:changed`.** Esperado: PASS, 0 erros.
- [ ] **Step 5: Commit** — `feat(web): refresh from the e-Campus, last-updated line and what changed`

### Task 13: Web — tela Semestre e sheet de detalhe

**Files:**
- Create em `apps/web/src/features/semester/`: `SemesterScreen.tsx`, `NowCard.tsx`, `SemesterCourseRow.tsx`, `CourseDetailSheet.tsx`, `AttendanceDots.tsx` e `projection-copy.ts`
- Modify: `apps/web/src/components/Dashboard.tsx`, com `view === 'semestre'` e `useHashView(dataset.data.semester ? 'semestre' : 'visao-geral')`
- Test: `projection-copy.test.ts`, `SemesterScreen.test.tsx`, `CourseDetailSheet.test.tsx`

**Interfaces:**
- Consumes:
  - `attendance`, `courseHours`, `project`, `weightedMean` e `ceilTenth` (Task 2);
  - `nowItems` (Task 3);
  - `ATTENTION_STYLE` (Task 9);
  - `loadPlanned`, `savePlanned`, `loadUnseen` e `clearUnseen` (Task 10).
- Produces:
  - `projectionText(p: Projection, nextLabel: string | null): { value: string; tone: Tone | 'pen' }`. Textos:
    - `'6,7 · precisa 9,3 na P3'`
    - `'5,0 · final: precisa 5,0'`
    - `'6,0 · vai para a final'`
    - `'8,7 · precisa 6,5 na P3'`
    - `'Aprovado direto'`
    - `'Aguardando notas'`
    - `'Lançada no histórico'`
  - `attendanceText(a: Attendance): string`: "resta 1 aula", "restam 4 aulas", "passou do limite" ou "4 faltas" (sem carga horária)

- [ ] **Step 1: Escrever os testes que falham**, com o semestre dos mockups.
  - **Topo:** o `h1` "Semestre" vem do `PageTitle` do shell. `NowCard` traz "Agora" e no máximo 3 itens, o primeiro com o ícone de atenção.
  - **"Em curso":**
    - lista as disciplinas sem `posted`, ordenadas por risco (`danger`, `warning` e o resto);
    - cada linha mostra só "Faltas" e "Nota";
    - Sistemas Distribuídos mostra "resta 1 aula" e "6,7 · precisa 9,3 na P3" com `text-warning`.
  - **[RF-5]** Uma disciplina fora da matriz mostra "4 faltas", sem pontos.
  - **"Encerradas":** traz as `posted`, com "Lançada no histórico" e ícone de check.
  - **Novidades:** as disciplinas em `loadUnseen` têm um ponto azul com o texto acessível "novidade". Abrir a tela chama `clearUnseen`.
  - **Detalhe:** tocar numa linha abre `CourseDetailSheet` com:
    - "12 de 15" faltas e "Média hoje 6,7";
    - as avaliações com peso e nota, e a pendente com "precisa 9,3";
    - "Para passar direto (média 8): 9,3 na P3.";
    - "Se não chegar a 8, vai para a final e precisa de 15 − 2 × MEE nela.".
  - **Previsões:** "Adicionar avaliação prevista" grava `{ weight }` com `savePlanned` e recalcula a projeção.
  - **Estados vazios:**
    - sem semestre: "Entre com o e-Campus para ver notas e faltas do semestre.", com um botão que abre a entrada;
    - semestre sem disciplinas: "Nenhuma disciplina neste período.".
  - **Abertura:** com semestre e sem hash, o app abre em `#/semestre`.
- [ ] **Step 2: Rodar os testes.** Esperado: FAIL.
- [ ] **Step 3: Implementar conforme `semestre.html`.**
  - `ListGroup` nos grupos e `Card` no "Agora".
  - Os pontos são um elemento com o rótulo acessível "6 de 7 aulas perdidas".
  - O detalhe abre numa `DetentSheet` (`medium` → `large`) e devolve o foco à linha ao fechar.
  - Cores: `text-warning` para atenção; `text-danger` só para "passou do limite" e "não dá mais"; `pen` para a final.
- [ ] **Step 4: Rodar `pnpm test` e `pnpm react-doctor:changed` e conferir no navegador** em 320, 390 e 1280 px, nos modos claro, escuro e sólido. Esperado: PASS, 0 erros, nada cortado nem escondido pela tab bar.
- [ ] **Step 5: Commit** — `feat(web): Semestre screen with attendance, grades and projection`

### Task 14: Web — página de privacidade e documentação

**Files:**
- Create: `apps/web/src/features/privacy/PrivacyScreen.tsx`, `apps/web/src/lib/contact.ts`
- Modify: `apps/web/src/App.tsx` (`#/privacidade` renderiza `PrivacyScreen` em qualquer estado, com "Voltar"), `CLAUDE.md`
- Test: `PrivacyScreen.test.tsx`

**Interfaces:**
- Produces: `PRIVACY_CONTACT: string` em `contact.ts`.
  - O agente cria o arquivo com `''`. **Quem preenche o e-mail é o dono**, no Step 7. Por decisão dele, por enquanto será o e-mail pessoal.
  - Com o valor vazio, a página mostra "Contato em breve" em vez do link.

- [ ] **Step 1: Escrever o teste que falha.** A página tem o `h1` "Como tratamos seus dados" e estas seções:
  - o que é enviado: CPF e senha, só ao e-Campus, por segundos e na memória;
  - o que fica no aparelho e como apagar: "Limpar dados" e "Não salvar neste aparelho";
  - base legal: LGPD, art. 7º, V;
  - servidor nos EUA: art. 33, IX;
  - a política da UFAM sobre apps de terceiros;
  - contato: com `PRIVACY_CONTACT` simulado no teste, um link `mailto:` com esse valor; com `''`, o texto "Contato em breve".
- [ ] **Step 2: Rodar o teste.** Esperado: FAIL.
- [ ] **Step 3: Implementar** com título grande, cartões e `ListGroup`, sem `accent`.
- [ ] **Step 4: Atualizar o `CLAUDE.md`** (spec §7).
  - **Security & privacy:**
    - a exceção do `/api/ecampus/sync`;
    - os limites e o motivo deles (PoCA, bloqueio após 5 erros);
    - `ECAMPUS_IP_LIMITS` e `DIAG_IP`.
  - **Domain rules:**
    - Resolução 023/2017;
    - 2 faltas por aula;
    - nota necessária arredondada para cima em 0,1.
  - **Frontend conventions:**
    - `--warning`, e quando usar âmbar ou vermelho;
    - Semestre como primeira aba, com "Planejar" na tab bar;
    - storage v2 com `datasetKey`;
    - `setPersistence`.
  - **Commands:** `ecampus:smoke`, que só o dono roda.
- [ ] **Step 5: Rodar `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` e `pnpm react-doctor:changed`.** Esperado: tudo passa, 0 erros.
- [ ] **Step 6: Commit** — `feat(web): privacy page and project rules for the e-Campus sign-in`
- [ ] **Step 7: Passo do dono:** preencher `PRIVACY_CONTACT` em `apps/web/src/lib/contact.ts` com o e-mail de contato e fazer o commit.
- [ ] **Step 8: Revisão da branch, merge `--no-ff` e push.** O CD publica.
