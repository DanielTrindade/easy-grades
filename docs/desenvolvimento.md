# Desenvolvimento

O único registro do que quero implementar, do que está em andamento e do que já foi feito. As convenções duráveis (domínio, segurança, frontend, deploy) ficam no `CLAUDE.md`. Este arquivo guarda o trabalho.

Como usar:
- **Ideia nova:** entra em "Quero implementar", com uma ou duas linhas.
- **Começar um item:** ele passa para "Em andamento", com as decisões e o checklist do que falta.
- **Terminar um item:** ele passa para "Implementado", com a data e o PR.

## Quero implementar

- **Repensar as outras telas na linguagem Caneta:** Visão geral, gráficos e projeções primeiro; depois Disciplinas, Fluxograma e Planejamento. O objetivo é deixar o app "mais interessante que o e-Campus" em tudo o que oferece, com mockups antes do código, como no login.
- **Integração oficial com o e-Campus (opcional):** pedir ao CTIC uma API ou OAuth, no modelo da API.Sistemas da UFRN. Contato público do CTIC: `secretariactic@ufam.edu.br`. Hoje ninguém tem esse acesso.

## Em andamento

### Contar como aprovada antes de efetivar (iniciado em 2026-12-17)

Pedido do dono: disciplinas que já fecharam, mas que o e-Campus ainda não efetivou, devem poder entrar nas estatísticas (horas, progresso, CR) sem esperar.

Decisões:
- Só aprovação, e só quando o resultado já está garantido pelas notas: aprovado direto com todas as avaliações lançadas (MEE ≥ 8), ou aprovado na final (PF ou MF lançados, média final ≥ 5). Nunca passando do limite de faltas, e só com faltas lançadas e carga horária conhecida (sem isso o limite não pode ser conferido). Só nos períodos regulares (1 e 2), que são os que o histórico mostra como `2026.2`.
- O aluno escolhe, na sheet da disciplina ("Contar como aprovada"), e pode desfazer. A nota que entra é a MEE ou a média final.
- O app guarda só o código da disciplina por período, no aparelho. A nota é recalculada a cada atualização (MEE com duas casas, ou a média final). A marcação deixa de valer se a disciplina deixar de se qualificar (a sheet avisa e deixa remover) e é apagada quando o e-Campus a efetiva. A troca só vale para a linha `matriculado` do mesmo período e curso.
- A troca acontece no histórico em memória (`matriculado` → `aprovado` com a nota), então Visão geral, Disciplinas, Fluxograma e Planejamento refletem sem código próprio. A Visão geral avisa quais disciplinas estão sendo contadas antes da efetivação.

- [x] Core: `earlyApproval` e `applyEarlyApprovals` (`packages/core/src/approval.ts`). Só quando alguma linha é de fato trocada, o CR e o percentual oficiais do e-Campus deixam de valer e a Visão geral usa os calculados, que já a incluem; o cartão diz isso. O ritmo médio (`paceInsights`) não conta as horas aprovadas do período ainda em andamento.
- [x] Web: armazenamento por período (`semester-counted`), "Contar como aprovada" / "Desfazer" na sheet, "contando nas estatísticas" na linha, `useCountedApprovals` no Dashboard e o cartão "Contando antes da efetivação" na Visão geral


### Entrar com o e-Campus (iniciado em 2026-12-16)

O aluno entra com CPF e senha do e-Campus. Numa requisição sem estado, o servidor traz o **histórico**, que alimenta tudo o que o app já faz, e as **notas e faltas do semestre**, que vão para a tela nova "Semestre". Tudo fica só no aparelho e funciona offline. Cada atualização mostra o que mudou desde a anterior.

Material de apoio:
- `docs/research/2026-12-16-seguranca-login-ecampus.md`: segurança, LGPD e auditoria do Projeto-MeuCampus.
- `docs/research/2026-12-16-ecampus-paginas-autenticadas.md` e `docs/research/2026-12-16-ecampus-amostras/`: as páginas reais do e-Campus.
- `docs/mockups/entrada.html` e `docs/mockups/semestre.html`: mockups aprovados.

#### Decisões

1. **Política da UFAM:**
   - A PoCA v1.6 (itens 1.4 e 1.6-b) proíbe o aluno de compartilhar a senha. Mesmo assim, o login vai pelo nosso servidor, como faz o MeuCampus. A tela de login avisa disso, sem esconder.
   - Por enquanto, só CPF; quem não tiver usa o upload do PDF.
2. **Uma requisição, sem estado.** `POST /api/ecampus/sync` faz tudo de uma vez: login, módulo, perfil, PDF do histórico e notas, e sai do e-Campus num `finally`.
   - A senha, os cookies e a sessão nunca são guardados nem logados.
   - Nada de token, fila, Redis ou sessão no servidor.
   - O `us-central1` continua (LGPD, art. 33, IX).
3. **Caminho no e-Campus:**
   - `POST /home/loginValida` com `usuario`, `senha` e `enviar=Entrar`. Se a resposta trouxer "Acesso ecampus", a senha está errada.
   - `GET /home/setModulo/22`, que é obrigatório: sem ele, o `getNotas` responde 500.
   - Escolha do perfil.
   - `POST /reportHistoricoEscolarAnalitico/index` com `_action_report=Emitir Documento`, que devolve o PDF.
   - `GET /notasEFrequencia/index`, só para ler o ano (`#ano`) e o período (`#periodo option[selected]`).
   - `POST /notasEFrequencia/getNotas`, que devolve o HTML das notas.
   - `GET /home/logout`.
   - A allowlist cobre só esse host e esses caminhos. Redirecionamentos são tratados à mão, TLS é sempre verificado e as respostas têm limite: PDF até 5 MB e HTML até 1 MB.
4. **Resposta:**
   - Validação, limites, senha errada e escolha de perfil vêm como erros HTTP normais.
   - Depois disso, a resposta é NDJSON: as etapas `historico`, `notas` e `montando`, e no fim `result` ou `error`. A etapa "Entrar no e-Campus" existe só no cliente.
   - Se a matriz não estiver publicada, o `result` vem com `curriculum: null`, e o aluno escolhe o curso, sem novo login.
   - Se o layout das notas mudar, vem `semester: null`, mas o histórico chega.
5. **Mais de um perfil ativo:** o app mostra a lista pelo curso, nunca pela matrícula. A escolha fica salva pelo código do curso.
6. **Limites contra abuso, por instância:**
   - 2 falhas por CPF a cada 15 min. O e-Campus bloqueia a conta depois de 5 erros, e são 2 instâncias.
   - 10 falhas por IP a cada 15 min e 60 syncs por IP a cada 15 min. Esses só valem depois de confirmar o `X-Forwarded-For` no Cloud Run.
   - 30 logins por minuto no total.
   - O CPF é guardado como HMAC, com uma chave que vive só na memória.
7. **Regras acadêmicas (Res. 023/2017-CONSEPE):**
   - média dos exercícios (MEE) ponderada pelos pesos;
   - aprovação direta com MEE ≥ 8;
   - média final `MF = (2·MEE + PF)/3`, aprovando com MF ≥ 5;
   - presença mínima de 75%, com cada aula perdida valendo 2 faltas;
   - limite de faltas `⌊0,25 × CH⌋`, e as aulas restantes são `⌊(limite − FT)/2⌋`;
   - a nota necessária é arredondada para cima em 0,1.
8. **Telas, na linguagem Caneta:**
   - **Entrada:** login como caminho principal, com o PDF como alternativa.
   - **Carregamento:** mostra as etapas reais.
   - **Erros:** senha errada aparece no campo; o limite por CPF aparece num aviso âmbar.
   - **Atualizar:** numa sheet. Se o e-Campus estiver fora, um toast avisa e o cache continua valendo.
   - **"Semestre" como primeira aba.** Na tab bar, "Planejamento" vira "Planejar". A tela traz:
     - o cartão "Agora", com até 3 frases;
     - uma linha por disciplina, com faltas e nota lado a lado;
     - uma sheet de detalhe com as avaliações, os pesos e a projeção;
     - o grupo "Encerradas".
   - **Tom âmbar `--warning`:** `#8F5600`/`#FBEFD9` no claro e `#F0B35B`/`#3A2B12` no escuro. Âmbar significa atenção; vermelho significa que já se perdeu.
9. **No aparelho:**
   - O armazenamento passa a v2, com a identidade `curso:versão`, para o plano e o `revealed` sobreviverem às atualizações.
   - "Não salvar neste aparelho" mantém tudo só na memória.
   - As avaliações previstas ficam guardadas por disciplina.
   - Uma página de privacidade em `#/privacidade` explica tudo isso. O contato é o e-mail do dono, que ele mesmo preenche em `apps/web/src/lib/contact.ts`.

#### Checklist

Core (`feat/ecampus-core`, PR #20, mergeado em 2026-12-17):
- [x] Schemas do semestre e do sync, códigos de erro novos e validação de CPF (`packages/core/src/semester-schemas.ts`, `cpf.ts`)
- [x] Frequência e projeção (`packages/core/src/semester.ts`: `attendance`, `projectGrade`, `ceilTenth`), revisadas com `/code-review` e corrigidas:
  - tolerância de ponto flutuante nos limites 8 e 10;
  - nada de `-0`;
  - previstas com peso ≤ 0 são ignoradas;
  - falta não lançada continua desconhecida.
- [x] Novidades entre atualizações e o cartão "Agora" (`packages/core/src/changes.ts`: `diffSync`, `nowItems`, `changeText`)
- [ ] As novidades ainda não registram avaliação removida nem disciplina que sumiu do histórico; os dois casos são raros e ficaram fora de propósito.
- [x] `pf`/`mf` lançados antes do histórico (decidido em 2026-12-17, com um print real do dono: PF 5,00 e MF 6,77 numa disciplina ainda não efetivada). Com média abaixo de 8 e PF ou MF lançados, a projeção vira `finalTaken`: aprovado ou reprovado pela média final, sem "quanto precisa". Com MEE ≥ 8 o PF igual à MEE continua sendo a cópia do dispensado.

API (`feat/ecampus-api`, PR #21, mergeado em 2026-12-17):
- [x] Sessão HTTP com allowlist, cookies em memória, limites de tamanho e logout com timeout próprio (`apps/api/src/ecampus/session.ts`). O HTML é lido com `node-html-parser`; o cheerio foi descartado porque traz o `undici` com alertas altos na auditoria.
- [x] Parser do HTML de notas com `node-html-parser` (`parseSemesterHtml`, `parseProfileCourse`): duas tabelas pareadas, ícone EF `img[alt="Notas Efetivadas"]`, `1,5x` e `10,00` (`apps/api/src/parsers/semester.ts`)
- [x] Guarda contra abuso (`apps/api/src/ecampus/login-guard.ts`)
- [x] Rota `POST /api/ecampus/sync` com NDJSON e logout em todo caminho, inclusive quando o cliente desconecta; logs sem CPF, senha ou HTML (`apps/api/src/routes/ecampus.ts`)
- [x] Smoke real que só o dono roda (`ecampus:smoke`) e a rota temporária `GET /api/_diag/ip`, atrás de `DIAG_IP=true`, para confirmar o `X-Forwarded-For`

Web (`feat/ecampus-web`, PR #22, mergeado em 2026-12-17):
- [x] Tokens âmbar, estado "Atenção" (`ATTENTION_STYLE`) e a quinta aba (Semestre primeiro; "Planejar" na tab bar)
- [x] Armazenamento v2 (`datasetKey` = curso:versão, migração da v1), modo sem salvar (`setPersistence`) e o armazenamento do semestre (avaliações previstas e novidades não vistas)
- [x] Entrada com o e-Campus: formulário, etapas reais, escolha de curso, erros, matriz ausente e o PDF como alternativa (`apps/web/src/features/entry/`)
- [x] Atualizar (sheet no ⋯ e no header largo), "atualizado hoje, 14:32" no contexto, e-Campus fora do ar (toast com "Tentar") e novidades (`ChangesCard` na Visão geral, disciplinas não vistas e previsões vencidas)
- [x] Tela Semestre e a sheet de detalhe: "Agora", "Em curso" (faltas e nota lado a lado, por risco), "Encerradas", `CourseDetailSheet` com avaliações, projeção e avaliações previstas; marca de novidade por visita; o app abre no Semestre quando há período
- [x] Página de privacidade (`#/privacidade`, acima de qualquer estado, contato em `lib/contact.ts` preenchido pelo dono) e regras novas no `CLAUDE.md`

Passos do dono:
- [x] Smoke real rodado em 2026-12-17 pelo dono, no PowerShell dele com `Read-Host`:
  - login e `setModulo/22` ok;
  - 2 perfis, 1 ativo;
  - `POST /home/setPerfil` com `perfil=<valor>` troca o curso lido no cabeçalho;
  - período 2026/202 lido do formulário;
  - o parser leu a página real: 5 disciplinas, 4 com notas e faltas, situações `AP` e vazia;
  - PDF do histórico com 50 entradas, lido pelo parser atual;
  - logout ok.

  Não apareceu nos dados: disciplina já lançada no histórico (o ícone EF só foi visto no reconhecimento, em semestres anteriores) e avaliação cadastrada sem nota.
- [ ] Fazer um deploy temporário com `DIAG_IP=true`, anotar qual entrada do `X-Forwarded-For` é o cliente, ligar `ECAMPUS_IP_LIMITS=true` e remover `DIAG_IP`.
- [ ] Preencher o contato em `apps/web/src/lib/contact.ts`.

## Implementado

| Data | O quê | PR |
|---|---|---|
| 2026-10-11 | MVP: upload do currículo e do histórico, progresso, CR, fluxograma, sugestões, previsão e projeção do CR | — |
| 2026-10-11 | Fluxograma e README corrigidos; gate de score do react-doctor no CI | #1, #2 |
| 2026-10-11 | Visão geral mais rica | #3 |
| 2026-10-13 | UX mobile e PWA | #4 |
| 2026-10-13 | Deploy no Cloud Run (CD a cada merge, Workload Identity Federation) | #5, #6 |
| 2026-10-14 | Cartões do fluxograma no celular e extensão no planejamento | #7, #8, #9 |
| 2026-10-15 | Visão geral com métricas de trajetória | #10 |
| 2026-10-18 | Identidade "Caneta" inspirada no iOS: fundação, navegação, telas, sheets e marca | #11–#17 |
| 2026-10-19 | Matriz curricular lida direto do e-Campus público; o aluno envia só o histórico | #18 |
| 2026-10-21 | Export do fluxograma em PNG de alta resolução | #19 |
| 2026-12-17 | Entrar com o e-Campus: domínio do semestre e novidades, rota de sincronização sem estado, login, Atualizar, tela Semestre e privacidade. Ficam em andamento só os passos do dono e a decisão sobre `pf`/`mf` | #20, #21, #22 |
| 2026-12-17 | Semestre no celular: sem transbordar a largura, nomes sem caixa alta, nota acima da situação | #23 |
