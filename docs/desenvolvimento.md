# Desenvolvimento

O único registro do que quero implementar, do que está em andamento e do que já foi feito. As convenções duráveis (domínio, segurança, frontend, deploy) ficam no `CLAUDE.md`. Este arquivo guarda o trabalho.

Como usar:
- **Ideia nova:** entra em "Quero implementar", com uma ou duas linhas.
- **Começar um item:** ele passa para "Em andamento", com as decisões e o checklist do que falta.
- **Terminar um item:** ele passa para "Implementado", com a data e o PR.

## Quero implementar

- **Grade horária do e-Campus:** grade semanal, consulta de períodos anteriores, conflitos no planejamento e link da sala virtual; dados em `quadroHorarioGraduacaoRegular` (`getHorarios`/`getDocentes`). Detalhes e restrições em `docs/research/2026-12-19-ecampus-features-interessantes.md`.
- **Plano de ensino e ementa:** consultar ementa, objetivos, cronograma, avaliação e referências de disciplinas em curso/ofertadas a partir de `cienciaAlunoPE`; decidir antes a estratégia de busca autenticada e a whitelist (sem nome de docente). Ver o mesmo documento.
- **Documentos oficiais e lembretes do e-Campus:** atalhos para declarações/comprovantes oficiais e avisos de avaliação docente/prática de campo sem recriar formulários. Ver o mesmo documento.
- **Repensar as outras telas na linguagem Caneta:** depois da Visão geral v2, Disciplinas, Fluxograma e Planejamento. O objetivo é deixar o app "mais interessante que o e-Campus" em tudo o que oferece, com mockups antes do código, como no login.
- **Integração oficial com o e-Campus (opcional):** pedir ao CTIC uma API ou OAuth, no modelo da API.Sistemas da UFRN. Contato público do CTIC: `secretariactic@ufam.edu.br`. Hoje ninguém tem esse acesso.

- **Limite por IP com IPv6:** o `login-guard` usa o endereço inteiro, então um cliente IPv6 pode trocar de endereço dentro do próprio /64 para escapar do limite. Agrupar IPv6 por /64.

## Em andamento

### Matrícula pelo planejamento (iniciado em 2026-12-19)

Usar as turmas ofertadas da "Solicitação de Matrícula" do e-Campus para montar e enviar a solicitação a partir do planejamento do semestre. Reconhecimento em `docs/research/2026-12-19-ecampus-solicitacao-matricula.md`.

Decisões:
1. O período é um gate do servidor: fora dele o menu do e-Campus não é renderizado e `/ecampus/solicitacaoMatricula/*` responde 302 para `/ecampus/home/index`. Nada de contornar pelo cliente.
2. **Nunca tocar em Trancamento de Curso** (regra no `CLAUDE.md`).
3. Enquanto o período não abre, o trabalho é esqueleto: schemas, detecção de período fechado na sessão, seletor de turmas e testes com fixture sintética; o parser da página e o envio ficam para quando o período abrir.
4. O envio real depende de decidir como abrir a tela (JCaptcha, preso à sessão) e enviar o código sem violar a regra de servidor sem estado / sem guardar cookies.
5. O esqueleto não fica acessível ao usuário: sem rota de API, sem tela ligada ao Planejamento e sem preview de desenvolvimento com dados fictícios; só código e testes ficam no repositório até o período abrir.

Checklist:
- [x] Core: schemas da oferta (disciplina/turma), da seleção em prioridade e do código de validação, com testes
- [x] API: `fetchEnrollmentPage` na sessão devolve o HTML quando o período abre e lança `EcampusEnrollmentClosedError` quando o e-Campus redireciona para a home; allowlist só com o caminho usado
- [x] Web: seletor de turmas controlado (turmas ofertadas, prioridade, código de validação) com teste, ainda sem ligar na tela de Planejamento
- [ ] Quando o período abrir: capturar o HTML real, escrever o parser e completar a allowlist (`gridOutrosCursos`, `loadDetalhesTurma`, JCaptcha)
- [ ] Segundo prazo: busca de disciplinas de outros cursos no seletor, com aviso de pré-requisito pela matriz local (e-Campus decide conflito/vaga); ver `docs/research/2026-12-19-ecampus-features-interessantes.md`
- [ ] Decidir sessão/captcha e criar a rota de matrícula
- [ ] Ligar o seletor ao Planejamento e ao envio; atualizar o espelho e as notas depois

### Domínio próprio: easygrades.com.br (iniciado em 2026-12-18)

Domain mapping do Cloud Run, gratuito, com o DNS no registro.br. O `www` redireciona para o domínio sem `www`. O endereço `run.app` continua no ar, sem redirecionar, porque os dados salvos no aparelho ficam presos a cada endereço.

- [x] API: `www` responde 308 para `easygrades.com.br`
- [x] Link novo no README, no CLAUDE.md e no environment do CD
- [ ] Verificar o domínio no Google, mapear `easygrades.com.br` e criar os registros A/AAAA no registro.br
- [ ] Só depois do deploy do redirecionamento: mapear o `www` e criar o CNAME. Antes disso, quem abrisse pelo `www` instalaria lá um service worker que não se atualiza mais (o navegador recusa `sw.js` redirecionado) e cujas chamadas à API a CSP bloqueia
- [ ] Testar `https://`, `http://` e `www` e conferir o `X-Forwarded-For` pelo domínio novo

### Visão geral v2 (iniciado em 2026-12-17)

Crítica com o impeccable (`apps/web/.impeccable/critique/`): 24/40. A tela respondia "quanto já fiz" quando o aluno quer "quando me formo e o que me segura", tinha 6 telas no celular e números que se contradiziam. Decisões do dono: o destaque é a formatura; serve aos dois momentos, com o celular curto; a tabela oficial e o formulário de AACC ficam recolhidos.

Mockup: `docs/mockups/visao-geral.html` (celular escuro e claro, desktop).

Briefing:
- **Veredito** no topo, em frase: "Dá para se formar em <período>", o que falta para isso (disciplinas nomeadas e horas de eletiva, extensão e AACC) e a data no ritmo de hoje, com o ideal e o máximo. A MarkerBand fica como apoio, com "aprovando o semestre: X%" e um chip com o resumo do Semestre ("3 de 4 encaminhadas, 1 na final").
- **Caminho até a formatura**: uma coluna por período, do ingresso ao que vem depois do ideal; aprovadas cheias, reprovação marcada, o atual hachurado, o período da formatura possível tracejado com bandeira e o ritmo de hoje em contorno. Substitui linha do tempo, ritmo e o gráfico de horas.
- **O que falta**: uma lista só, por categoria, com o que falta, as disciplinas nomeadas e o link para o fluxograma; AACC com "Registrar atividade" abrindo uma sheet. A ação principal (accent) é "Montar o próximo semestre".
- **CR como meta**: valor do e-Campus, segmented 7,5 / 8,0 / 8,5 e a média necessária nas que faltam (ou "não dá mais", com o máximo); as premissas ditas; o CR acumulado por período num gráfico de linha legível em 390 px.
- **Notas**: uma frase-resposta, o histograma por faixa e as reprovações enquadradas como recuperação.
- **Referência**, recolhida: tabela oficial e ENADE.
- Desktop: duas colunas, trajetória à esquerda (veredito, caminho, o que falta) e CR, notas e referência à direita.
- Movimento (pedido do dono: fluido e premium, nas regras do Emil): uma revelação por conjunto de dados (a barra varre e as colunas sobem de `scaleY(0.4)`, 40 ms entre elas, no máximo 10 passos); o indicador do `SegmentedControl` desliza com a mola rápida, menos quando a troca vem do teclado; a resposta da meta troca com blur de 2 px em 160 ms; os painéis de referência entram em 200 ms e fecham na hora; pressão 0,97 nos botões. Com movimento reduzido, só fades curtos.
- Saíram de propósito: o CR das obrigatórias, a contagem de disciplinas aproveitadas e a métrica de atraso por disciplina, que só repetiam o que a tela já diz por outro caminho.

Também corrigir os erros de dados da crítica: previsão e linha do tempo com uma definição só (F1, F3), meta de 75% considerando as horas em curso (F2), sem contar códigos genéricos como DO060 nas tentativas (F4) e sem o estudo sem fonte (F8).

- [x] Aprovar o mockup (2026-12-17)
- [x] Core: `graduationVerdict`, `termHours`, `crTarget`; meta de 75% contando as horas em curso; tentativas até a primeira aprovação
- [x] Web: as seções novas, AACC em sheet, tabela oficial e ENADE recolhidas, gráficos com nome acessível, `SegmentedControl` com indicador deslizante e o movimento de revelação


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
- [x] Limite de login por IP ligado em produção em 2026-12-17 (PR #25): o Cloud Run acrescenta o IP real como último item do `X-Forwarded-For`, e o servidor confia só nesse salto (`TRUST_PROXY=1`, `ECAMPUS_IP_LIMITS=true`, `DIAG_IP` removido).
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
| 2026-12-17 | Contar como aprovada antes de o e-Campus efetivar (horas, progresso e CR na hora) | #24 |
| 2026-12-18 | Planejamento com projeção de CR e controles de nota refinados, busca de curso e versão do currículo no upload e no e-Campus, controles compartilhados de busca, expansão e dicas | #27 |
| 2026-12-18 | Página inicial com exemplo interativo do curso, entrada pelo e-Campus ou PDF, cadastro de atividades complementares e painéis adaptados ao desktop | #28 |
