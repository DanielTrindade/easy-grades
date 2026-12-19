# Oportunidades do e-Campus para o Easy Grades

**Data:** 2026-12-19
**Tipo:** reconhecimento (somente leitura; nenhuma ação de escrita, nenhuma solicitação enviada, nenhuma página de trancamento acessada)
**Método:** sessão real de aluno no Chrome, com requisições GET e POSTs somente de leitura (visualizar plano, listar horários e docentes). Também foram lidos os JS públicos das telas. Nenhum dado pessoal (nome, matrícula, CPF, notas, disciplinas cursadas) nem nome de docente foi copiado para cá.

## Resumo

| Prioridade | Feature | Origem no e-Campus | Valor para o aluno |
|---|---|---|---|
| 1 | Grade horária semanal | `quadroHorarioGraduacaoRegular/index`, `getHorarios`, `getDocentes` | Ver a semana de aula no app, detectar conflitos ao planejar e guardar o link da sala virtual |
| 2 | Plano de ensino e ementa | `cienciaAlunoPE/index`, `cienciaAlunoPE/show` | Consultar ementa, objetivos, cronograma, avaliação e bibliografia de cada disciplina |
| 3 | Segunda matrícula / disciplinas de outros cursos | `solicitacaoMatricula/gridOutrosCursos`, `loadDetalhesTurma` | Buscar e incluir qualquer disciplina da UFAM no planejamento, com aviso de pré-requisito |
| 4 | Espelho e acompanhamento da matrícula | `reportEspelhoSolicitacaoMatricula/index` | Conferir a solicitação enviada e o resultado depois |
| 5 | Documentos oficiais | `reportDeclaracaoRendimentoEscolar/index` e outros relatórios | Baixar e compartilhar declarações oficiais sem sair do app |
| 6 | Lembretes de janelas e pendências | `avaliacaoPeloDiscente/index`, `praticaCampoAlun/index` | Avisar quando há avaliação docente ou pendência aberta, sem recriar formulários |

### Restrições que valem para todas

- **Nunca tocar em Trancamento de Curso.** É regra dura no `CLAUDE.md`; nenhuma rota, parser, teste ou link do app deve chamar nada de `/ecampus/trancamentoCurso`.
- **Privacidade:** o parser/whitelist não pode guardar nome de aluno, matrícula, CPF, RG, filiação, data de nascimento, forma de ingresso nem **nome de docente**. Recursos que dependem de nome ou e-mail de professor (como a lista de docentes do horário) precisam ser recortados ou exigem decisão explícita do dono antes de mudar essa regra.
- **Servidor sem estado:** hoje só `POST /api/ecampus/sync` pode enviar CPF/senha ao e-Campus, e apenas durante a requisição. Qualquer feature nova que exija login precisa caber nesse desenho ou de uma decisão sobre uma nova rota (com o mesmo guardião de tentativas).
- **Páginas autenticadas são HTML legado do Grails:** os seletores podem mudar sem aviso; parsers devem ser tolerantes, falhar com erro de layout em vez de adivinhar e ser testados com fixture sintética. O período de matrícula e algumas telas só existem em janelas específicas do calendário.
- **Sem persistência no servidor:** respostas, PDFs e sessões vivem só durante a requisição; o que ficar no aparelho deve respeitar o IndexedDB e o modo "Não salvar neste aparelho".

## 1. Grade horária semanal

### O que o e-Campus oferece

- `GET /ecampus/quadroHorarioGraduacaoRegular/index` mostra o Quadro de Horário do período atual e carrega o conteúdo via `POST getHorarios` (o JS `js/app/horario.js` chama `formReportPeriodoAtual('')` com `#formReport` vazio). Há também `formReportPeriodoAnterior`, que envia `type=periodoAnterior` para consultar períodos anteriores.
- A resposta de `getHorarios` traz:
  - um calendário semanal com um array `eventData.events` no HTML: `{ id, start: new Date(ano, mes, dia, hora, minuto), end, title: "CÓDIGO - TURMA" }`;
  - uma tabela com `CÓDIGO`, `DISCIPLINA`, `TURMA`, `INFORMAÇÕES` e botões que chamam `abrirModalInformacoes(<idDaTurma>)`;
  - um link de relatório por período: `/ecampus/quadroHorarioGraduacaoRegular/report?periodo=<codigo>`.
- `POST getDocentes` com `turma=<id>` devolve um JSON com as chaves `DOCENTE`, `PAPEL`, `EMAIL` e `OBS`. O `OBS` é usado pelo JS para mostrar o endereço da sala virtual (Classroom, Moodle ou outro) no diálogo de detalhes.
- O calendário usa `weekCalendar` no cliente, mas os dados de horário e a tabela vêm no HTML/JS da resposta; não é necessário renderizar o plugin antigo.

### Proposta no Easy Grades

1. **Tela Semestre:** bloco "Grade horária" com uma grade semanal (segunda a sábado, faixas de horário) mostrando código, turma e sala. Tocar num bloco abre uma sheet com os detalhes da turma: horário, sala, link da sala virtual e (se a regra de privacidade permitir) dados do docente. Sem nome/e-mail de docente, a sheet ainda serve com horário, sala e link.
2. **Planejamento:** se a oferta de turmas da matrícula trouxer horário (via `loadDetalhesTurma` ou pela futura grade), marcar choque de horário entre disciplinas escolhidas e com a grade atual. Enquanto a oferta não estiver disponível, a grade pode servir como referência visual do semestre atual.
3. **Histórico:** permitir consultar o quadro de horário de períodos anteriores (o e-Campus já expõe `type=periodoAnterior`), útil para conferir em que horário uma disciplina foi cursada.
4. **Link da sala virtual:** validar que `OBS` é uma URL `http(s)` antes de virar link; não renderizar HTML do e-Campus.

### Encaixe técnico

- **API:** incluir `quadroHorarioGraduacaoRegular/index`, `getHorarios` e (se for usado) `getDocentes` na allowlist. O caminho mais simples e sem nova rota é buscar o horário durante o `sync` (mesma sessão do login), devolvendo uma etapa `horario` ou um campo opcional no `SyncResult`. Se a coleta atrasar ou quebrar, o resto do sync deve continuar (o horário é acessório).
- **Core:** schema de eventos da grade (código, turma, dia da semana ou data/hora local, início, fim, sala) e utilitário de conflito de intervalos. Nada de docente no schema sem decisão sobre a regra de privacidade.
- **Web:** componente de grade semanal responsivo, com detalhes em sheet; usar os tokens Caneta (cartões/lista, sem cores novas).
- **Testes:** fixture sintética com `eventData`, tabela e JSON de `getDocentes`; teste de conflito de horários (início/fim iguais, adjacentes, dias diferentes, horários 18–20 × 18–20 etc.).

### Riscos e decisões

- O HTML de `getHorarios` é um fragmento com JS embutido; o parser deve extrair os dados sem `eval`. É preciso definir se o app lê o `eventData` por regex/parser ou se usa a tabela e calcula os horários. Confirmar no período real como o `formReport` é enviado (o JS serializa um form que não aparece no HTML inicial; provavelmente vem no fragmento).
- Mostrar nome/e-mail de docente contraria a regra atual de whitelist; a primeira versão deve omitir esses campos.
- Guardar a grade no dataset aumenta o armazenamento local; verificar se vale guardar só o período atual e um resumo dos anteriores.

## 2. Plano de ensino e ementa

### O que o e-Campus oferece

- `GET /ecampus/cienciaAlunoPE/index` lista as disciplinas do período atual em uma tabela (`Código`, `Disciplina`, `Turma`, `Créditos`, `C.H.`, `Docente`) com um radio de `idPlano` por disciplina e um botão "Visualizar"; há um `idCursoAluno` oculto.
- `POST /ecampus/cienciaAlunoPE/show` com `idCursoAluno` e `idPlano` devolve uma página HTML grande (cerca de 67 KB na amostra) com:
  - identificação da disciplina (código, nome, carga horária, créditos, turma, curso, ano/semestre, departamento);
  - **Ementa** (conforme o PPC);
  - **Objetivos** (geral e específicos);
  - **Procedimento de ensino e de aprendizagem**;
  - **Procedimento de avaliação**;
  - **Referências** (básica e complementar);
  - **Conteúdo programático / cronograma**;
  - **Horário da disciplina e atendimento**;
  - **Endereço da sala virtual**.
- A página informa que segue o § 3º do Art. 7º da Resolução nº 023/2017-CONSEPE. Algumas disciplinas podem ter `idPlano` nulo/sem plano (na amostra, uma disciplina de extensão apareceu sem plano).

### Proposta no Easy Grades

1. **Detalhe da disciplina / Semestre:** botão "Ver plano de ensino" em cada disciplina em curso; abre uma sheet com ementa, objetivos, avaliação, cronograma e referências, em texto limpo e pesquisável.
2. **Planejamento:** "Ver plano de ensino" também nas disciplinas ofertadas ou no catálogo (quando houver plano publicado), para o aluno comparar eletivas antes de escolher.
3. **Sala virtual:** seção com link da sala virtual (validada como URL `http(s)`), aproveitando o mesmo dado do horário.
4. **Avaliações:** futuramente, relacionar o "Procedimento de avaliação" do plano com os pesos lançados no e-Campus na tela Semestre, sem duplicar dados quando divergirem.

### Encaixe técnico

- **API:** o `show` é um POST autenticado; entrar na allowlist (`cienciaAlunoPE/index`, `cienciaAlunoPE/show`). Como o servidor é sem estado, há duas opções:
  1. buscar os planos durante o `sync` (mais lento e pesado: ~67 KB por disciplina; guardar em cache no aparelho ou só o texto essencial);
  2. criar uma rota sob demanda que faça login de novo (exige decisão sobre a regra "só `/api/ecampus/sync` envia CPF/senha" e o guardião de tentativas).
  Para a primeira versão, a opção 1 limitada ao período atual ou uma rota de leitura sob demanda com o mesmo guardião parecem mais simples; decidir antes de implementar.
- **Parser:** extrair seções por headings fixos (`EMENTA`, `OBJETIVOS`, `PROCEDIMENTO DE AVALIAÇÃO`, `REFERÊNCIAS` etc.), tolerando variações de acento/caixa. Renderizar somente texto (nunca `innerHTML` do e-Campus) e limitar tamanho/resposta.
- **Privacidade:** o HTML do plano contém nome de docente e departamento; o schema deve excluir nomes (e provavelmente e-mails) ou a regra precisará ser revista.
- **Testes:** fixtures sintéticas para plano completo, disciplina sem plano e HTML inesperado (erro de layout sem derrubar o sync).

### Riscos

- Planos podem ser alterados pelo docente durante o semestre; se o app guardar uma cópia local, mostrar a data da leitura.
- Conteúdo de referências pode ser longo; cuidado com o limite de 1 MB de HTML e com o armazenamento no IndexedDB.
- A página `cienciaAlunoPE` não parece ser um fluxo de "confirmar ciência" (só visualização); não chamar de pendência sem evidência.

## 3. Segunda matrícula / disciplinas de outros cursos

### O que o e-Campus oferece

- A mesma tela de **Solicitação de Matrícula** (`/ecampus/solicitacaoMatricula/index`) tem "Disciplinas do curso" e **"Disciplinas de outros cursos"**; a segunda busca é feita por curso (`#curso` + `#buscar-por-curso`) ou código (`#codDisc` + `#buscar-por-disc`), via `POST gridOutrosCursos` com `curso=<id>` ou `disc=<código>`, e injeta o HTML em `#container-disc-outros-cursos`.
- O detalhe de uma turma é `POST loadDetalhesTurma` com `turma=<id>`; a seleção usa o mesmo `#solicitacoes` com prioridade e a mesma validação `imagem` (JCaptcha).
- A segunda solicitação é o prazo em que o aluno pode pedir **qualquer disciplina da UFAM** desde que cumpra pré-requisito; o e-Campus valida pré-requisito, conflito de horário e vaga no servidor. O guia da PROEG também lista essas travas.

### Proposta no Easy Grades

1. **Busca de outros cursos no seletor de turmas:** manter o `EnrollmentClassPicker` para as disciplinas do plano e acrescentar uma seção/modo "Buscar em outros cursos" com campo de código e lista de cursos; resultados alimentam a mesma lista de prioridade.
2. **Pré-requisitos:** ao adicionar uma disciplina de outro curso, mostrar o que falta conferir na matriz local (quando o código existir no currículo do aluno); deixar claro que a decisão final é do e-Campus.
3. **Estado atual:** reaproveitar o esqueleto já iniciado: schemas em `packages/core/src/enrollment.ts`, `EnrollmentClassPicker`, `fetchEnrollmentPage`/`EcampusEnrollmentClosedError` e o fixture `solicitacao-matricula.html`. Falta o parser do HTML real, os endpoints de busca/detalhe, a sessão/captcha e a rota de matrícula.
4. **Depois do envio:** mostrar o espelho da solicitação e permitir conferir as turmas solicitadas (item 4).

### Encaixe técnico

- **Allowlist a acrescentar quando o parser for feito:** `/ecampus/solicitacaoMatricula/gridOutrosCursos` e `/ecampus/solicitacaoMatricula/loadDetalhesTurma` (hoje só o `index` está na allowlist).
- **Pendência de sessão/captcha:** o JCaptcha é preso ao `JSESSIONID` e precisa de duas idas (abrir a tela/e/imagem e enviar o código) — decisão já registrada em `docs/research/2026-12-19-ecampus-solicitacao-matricula.md`. Também é preciso decidir se o novo fluxo usa o mesmo `login-guard` e se a regra de "somente `/api/ecampus/sync` envia CPF/senha" será revista.
- **Testes:** capturar o HTML real no período e criar fixtures sintéticas para `gridOutrosCursos`, `loadDetalhesTurma` e o formulário; testar busca sem resultado, erro de layout e prioridade com turmas de cursos diferentes.

## 4. Espelho e acompanhamento da matrícula

### O que o e-Campus oferece

- `POST /ecampus/reportEspelhoSolicitacaoMatricula/index` com `ano`, `periodo` e `_action_report` emite o espelho da solicitação de matrícula; a página existe no menu "Consultas e Relatórios" mesmo fora do período.
- O sucesso da solicitação mostra "Operação realizada com Sucesso!" e a tabela "Turmas Solicitadas"; depois, o espelho é o comprovante oficial para conferir o que foi pedido.

### Proposta no Easy Grades

- Após o envio da solicitação, mostrar uma confirmação com as turmas escolhidas em ordem de prioridade e um botão "Baixar espelho".
- Na tela Semestre/Matrícula, permitir consultar o espelho do período atual (e de anteriores) quando o aluno quiser; se o PDF for legível, extrair apenas as turmas solicitadas para exibição.

### Encaixe técnico e riscos

- O formato exato do retorno (PDF/HTML) precisa ser confirmado no período; como todo PDF, entrar na allowlist e limitar o tamanho (5 MB hoje).
- É uma leitura sob demanda; pode usar a mesma sessão de um sync ou exigir rota própria. Baixo custo se o PDF for reaproveitado como download, sem parser complexo.

## 5. Documentos oficiais

### O que o e-Campus oferece

- Páginas de emissão de documentos no menu "Declarações/Consultas":
  - `reportDeclaracaoRendimentoEscolar/index` (botão `_action_report=Emitir Documento`);
  - `reportDeclaracaoMatriculaSemestral/index` (botão `_action_report=Emitir Documento`);
  - `reportComprovanteMatricula/index` (exige `ano` e `periodo`);
  - `reportHistoricoEscolarAnalitico/index` (já usado pelo sync);
  - além de declarações de finalista, conclusão, nada consta, matrícula institucional, RU etc.
- Muitas são PDFs prontos para impressão/compartilhamento.

### Proposta no Easy Grades

- Uma sheet "Documentos oficiais" com atalhos para emitir/baixar: declaração de rendimento escolar, declaração de matrícula semestral, comprovante de matrícula e histórico. Reaproveitar o download/share sheet que já existe para PNG no fluxo de exportação (quando fizer sentido).
- Não persistir PDFs no servidor; no aparelho, oferecer download e limpar ao sair se "Não salvar neste aparelho".

### Encaixe técnico

- Exige sessão do e-Campus; mesma decisão de rota/stateless do plano de ensino. Para uma primeira versão, talvez bastem links/atalhos externos para as páginas do e-Campus, sem nova rota, até decidir a rota autenticada.
- Endpoints e limites de tamanho precisam entrar na allowlist; cuidar de `Content-Type` e tamanho máximo como já é feito com o histórico (5 MB).

## 6. Lembretes de janelas e pendências

### O que o e-Campus oferece

- **Avaliação do Docente** (`avaliacaoPeloDiscente/index`): mostra o período de avaliação (na amostra, 2026/1), a tabela de disciplinas e um questionário de 6 perguntas por disciplina; o JS só valida que todas as radios foram marcadas. Não havia registros na amostra.
- **Confirmação de Prática de Campo** (`praticaCampoAlun/index`): tabela de disciplinas com coluna "Aceite"; vazia na amostra.
- **Ciência do Plano de Ensino** já é coberta pelo plano de ensino (item 2); não foi observado um estado de "pendente" separado.
- Outras telas de serviço (mobilidade, estágio, assistência estudantil, RAA, auxílios, colação/assinatura) são formulários e fluxos administrativos próprios.

### Proposta no Easy Grades

- Quando houver dados no período, mostrar avisos discretos na tela Semestre ou no cartão "Agora": "Avaliação do docente aberta", "Plano de ensino disponível", "Prática de campo aguardando aceite". O app **não** deve responder questionários nem enviar aceites automaticamente; só avisar e oferecer o link/instrução para o aluno fazer no e-Campus.
- Para mobilidade, estágio, assistência e colação, manter fora do escopo por ora; se um dia entrar, tratar como link/atalho, não como recriação do formulário.

## 7. O que não vale copiar agora

- **Trancamento de Curso:** proibido por regra; nunca acessar.
- **Mobilidade, estágio, assistência estudantil, RAA, auxílios, colação/assinatura, aproveitamento de estudos:** são fluxos administrativos com regras e documentos próprios; recriá-los aumentaria muito a superfície de privacidade e manutenção sem ganho para o planejamento acadêmico. Melhor link/lembrete quando o caso existir.
- **Atualização de cadastro:** envolve dados pessoais sensíveis (nome, filiação, endereço etc.) e não deve entrar em schema nenhum.

## Ordem sugerida

1. **Grade horária:** maior ganho visual e utilidade imediata; usa a sessão do sync e dados do período atual; depende de allowlist + parser + componente de calendário.
2. **Plano de ensino:** ganho alto para escolha de disciplinas; depende de decidir a estratégia de busca (sync vs. rota sob demanda), parsing de HTML grande e cuidado com privacidade.
3. **Segunda matrícula/outros cursos:** completa a feature já iniciada; depende do período abrir para capturar o HTML e da decisão de sessão/captcha.
4. **Espelho, documentos e lembretes:** incrementais, menores, podem entrar depois que a base de autenticação e o parser estiverem estáveis.

## Fontes e rotas observadas

- `apps/web` / `apps/api` — estado atual do sync (`docs/research/2026-12-16-ecampus-paginas-autenticadas.md`) e do esqueleto de matrícula (`docs/research/2026-12-19-ecampus-solicitacao-matricula.md`).
- e-Campus (sessão real, 2026-12-19): `quadroHorarioGraduacaoRegular/index` + `getHorarios` + `getDocentes`; `cienciaAlunoPE/index` + `show`; `avaliacaoPeloDiscente/index`; `praticaCampoAlun/index`; formulários de declarações em `reportDeclaracaoRendimentoEscolar/index`, `reportDeclaracaoMatriculaSemestral/index` e `reportComprovanteMatricula/index`.
- JS público: `js/app/horario.js`, `js/app/avaliacaoPeloDiscente.js`, `js/app/solicitacaoMatricula.js`, `js/app/reportEspelhoSolicitacaoMatricula.js`.
