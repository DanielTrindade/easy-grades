# Entrar com o e-Campus — histórico e semestre atualizados

**Status:** aprovada pelo dono (2026-12-16), com os mockups de entrada e do Semestre.
**Pesquisa de apoio:**
- `docs/research/2026-12-16-seguranca-login-ecampus.md`: segurança, LGPD e auditoria do Projeto-MeuCampus.
- `docs/research/2026-12-16-ecampus-paginas-autenticadas.md`: estrutura das páginas autenticadas, levantada numa sessão real.

## 1. Objetivo

Hoje o aluno precisa baixar o "Histórico Escolar Analítico" no e-Campus e enviar o PDF. Com esta feature, ele **entra com o CPF e a senha do e-Campus** e o app traz:

1. **O histórico**, que alimenta tudo o que já existe (progresso, CR, fluxograma, planejamento e previsão), agora sempre atualizado.
2. **O semestre em curso**, da página "Notas e Frequência": as notas que os professores lançam ao longo do semestre, com pesos, médias, **faltas** e situação. Isso ainda não está no histórico, e é o que o aluno acompanha semana a semana.

Tudo fica salvo no aparelho. Quando o e-Campus cai, o aluno continua vendo as notas e a frequência da última atualização. Ao atualizar, o app destaca o que mudou ("2 notas novas desde 14/12").

O que importa para o aluno, nesta ordem: **frequência** (quanto ainda posso faltar), as notas lançadas e a projeção (quanto preciso tirar).

## 2. Metas, não metas e anti-metas

**Metas**
- Um formulário de CPF e senha que, numa única requisição, traz histórico, matriz e semestre.
- Uma nova tela "Semestre" com frequência, notas, pesos, médias e projeção.
- Novidades destacadas a cada atualização, comparando com o que estava salvo.
- Cache local com "Atualizado em …" e funcionamento offline.
- O upload do PDF continua como alternativa.

**Não metas (agora)**
- Notificação push ou qualquer consulta em segundo plano.
- Semestres anteriores pela página de notas, porque o histórico já cobre isso.
- Plano de ensino, quadro de horário e avisos do e-Campus.
- Pedir integração oficial ao CTIC. É opcional e fica fora deste trabalho.

**Anti-metas** (a feature falha se fizer isto, mesmo funcionando)
- Guardar senha, cookie ou sessão do e-Campus em qualquer lugar: servidor, cliente, log, fila, token ou disco.
- Permitir que o nosso servidor seja usado para **bloquear a conta de um aluno**. O e-Campus bloqueia após 5 senhas erradas seguidas (PoCA v1.6, item 2.2).
- Esconder do aluno que a senha passa pelo nosso servidor.
- Levar ao cliente, ao cache ou aos logs qualquer dado fora do whitelist: nome, matrícula, CPF, perfil, docente.

## 3. Restrições

- **Política da UFAM.** A Política de Controle de Acesso v1.6 (05/11/2025, itens 1.4 e 1.6-b) proíbe o estudante de compartilhar a conta e a senha "em hipótese alguma". O dono decidiu seguir com o login, como faz o Projeto-MeuCampus. Por isso, o aviso na tela de login e o aviso de privacidade fazem parte do escopo (§6.6).
- **Servidor sem estado.** Cloud Run com 0 a 2 instâncias, sem banco, sem Redis e sem disco. Os limites ficam na memória de cada instância.
- **LGPD.** Base legal: art. 7º, V (o titular pede o serviço). O Cloud Run continua em `us-central1`, com transferência amparada pelo art. 33, IX. É obrigatório um aviso de privacidade com canal de contato.
- **Sem CORS no e-Campus.** O navegador não consegue chamar o e-Campus diretamente, então o servidor faz o papel de intermediário.
- **CSP atual e nenhum script de terceiros.** Por isso não entra CAPTCHA de terceiros.
- **Regras acadêmicas (Resolução 023/2017-CONSEPE, conferida no texto oficial):**
  - Art. 8º, II: frequência mínima de 75%.
  - Art. 9º, §1º: no mínimo 2 exercícios escolares, que podem ter pesos diferentes.
  - Art. 9º, §2º: `MF = (2·MEE + PF) / 3`.
  - Art. 9º, §3º: aprovação com `MF ≥ 5`.
  - Art. 10: com MEE ≥ 8 e frequência ≥ 75%, o aluno é aprovado sem prova final e `MF = MEE`.
  - Do dono: cada aula perdida soma **2 faltas**, e `FT` conta horas-aula.

## 4. Abordagens consideradas

| | Como funciona | Troca | Decisão |
|---|---|---|---|
| **A. Requisição única, sem estado** | `POST /api/ecampus/sync` faz login, busca, logout e resposta. A senha vive segundos na RAM | Cada atualização pede a senha de novo (o gerenciador de senhas do navegador ajuda) | **Escolhida pelo dono** |
| B. Sessão curta no servidor | O login devolve um token, e a sessão do e-Campus fica alguns minutos na RAM | Só ajudaria a navegar por semestres antigos. Guarda sessões de alunos e quebra com 2 instâncias | Descartada |
| C. Fila e worker (como o MeuCampus) | Redis, BullMQ e credenciais cifradas | Só faz sentido com coleta em segundo plano, que ficou fora. Tem custo e um banco de credenciais | Descartada |
| (Ponte na sessão do aluno) | Um favorito ou extensão lê os dados dentro da sessão do e-Campus; a senha nunca sai de lá | Ruim no celular | Recusada pelo dono em favor do login |

## 5. O que o dono decidiu

1. Login com CPF e senha do e-Campus feito pelo nosso servidor, como no MeuCampus. A senha passa pelo servidor e nunca é guardada.
2. Abordagem A.
3. Duas fontes de dados: o PDF do histórico e a página "Notas e Frequência" do período atual.
4. Novidades destacadas quando o aluno atualiza. Nada de push.
5. A projeção atende os dois casos que acontecem na prática: avaliação já cadastrada sem nota (conta exata) e avaliação ainda não cadastrada (o aluno pode prever).
6. Regras de aprovação conforme o §3, confirmadas pelo dono e pela resolução.
7. O upload do PDF continua disponível.

## 6. Desenho

### 6.1 Fluxo de ponta a ponta

```
[App] CPF + senha ─POST /api/ecampus/sync (JSON, HTTPS)─▶ [Servidor]
  1. valida o CPF (11 dígitos e dígitos verificadores) e confere os limites (§6.3)
  2. POST /ecampus/home/loginValida (usuario, senha, enviar=Entrar)
     └─ a página de login volta ("Acesso ecampus") → ECAMPUS_AUTH
  3. GET /ecampus/home/setModulo/22 (obrigatório: sem módulo ativo, getNotas responde 500) e escolhe o perfil (§6.2)
  4. POST /ecampus/reportHistoricoEscolarAnalitico/index (_action_report=Emitir Documento) → PDF
  5. GET /ecampus/notasEFrequencia/index → lê ano (value do #ano) e período (option selected do #periodo);
     POST /ecampus/notasEFrequencia/getNotas (ano, periodo) → fragmento HTML com as notas
     (o index não traz as notas: a página real as carrega por AJAX)
  6. GET /ecampus/home/logout   ← sempre roda (finally), inclusive em erro ou timeout
  7. parseTranscriptInWorker(pdf) → curso e versão → matriz via CurriculumService (§6.4)
  8. parseSemester(html) → semestre (§6.5)
  9. responde { curriculum, transcript, semester }. Senha, cookies, PDF e HTML saem de escopo
[App] valida com zod, compara com o cache (§6.8), salva no IndexedDB e mostra as novidades
```

- Tempo total no servidor: no máximo ~30 s, com um `AbortSignal` único para toda a sequência.
- O logout tem seu próprio timeout curto e roda mesmo quando o sinal principal já disparou.

### 6.2 Cliente HTTP autenticado (`apps/api/src/ecampus/session.ts`, novo)

- **Um objeto por requisição** com cookie jar na memória, descartado no fim. Nada é compartilhado entre requisições.
- **Allowlist:** só o host `ecampus.ufam.edu.br`, só HTTPS e só os caminhos usados no §6.1. A verificação de TLS nunca é desligada.
- **Redirecionamentos manuais** (`redirect: 'manual'`). Só segue os do mesmo host e da allowlist, e um redirecionamento para `/home/login` significa sessão inválida.
- **Limites de tamanho na leitura:** PDF até 5 MB, como o upload; HTML até 1 MB. Acima disso, `ECAMPUS_UNAVAILABLE`.
- **Concorrência:** usa o mesmo semáforo do `client.ts` (3 requisições ao e-Campus por instância), para não sobrecarregar o e-Campus.
- **User-Agent honesto**, por exemplo `EasyGrades/1.0 (+URL do app)`. O MeuCampus finge ser o Chrome.
- **Perfil:** depois do login, ler o `<select id="perfil">` (`/home/setPerfil`).
  - Usar os perfis "Aluno" (ativos). Se houver um só, usar esse. Se não houver nenhum ativo, usar o primeiro da lista.
  - Se houver mais de um ativo, responder `PROFILE_CHOICE` com opções `{ courseCode, label: "<código> - <nome do curso>" }`. O rótulo é obtido trocando para cada perfil e lendo o cabeçalho da página de notas (curso e código, já no whitelist). **A matrícula nunca é devolvida.** O app reenvia CPF, senha e `perfilCurso: <código>`, e **guarda o código escolhido** junto do dataset. Nas próximas atualizações ele vai direto no pedido, e o servidor resolve o perfil pelo código sem nova escolha. Se o código não existir mais entre os perfis, a resposta volta a ser `PROFILE_CHOICE`.
  - O formato exato do `POST /home/setPerfil` e a necessidade de `GET /home/setModulo/22` precisam ser confirmados no teste local real (§8).

### 6.3 Proteção contra abuso (o oráculo e o bloqueio de contas)

O e-Campus bloqueia após 5 erros consecutivos. Como cada instância conta sozinha e podem existir 2, os limites por instância são a metade do alvo:

| Limite | Chave | Valor por instância |
|---|---|---|
| Falhas de senha por CPF | `HMAC-SHA256(chave aleatória gerada no boot e mantida só na RAM, CPF)` | **2 falhas a cada 15 min** (no pior caso, 4 < 5). Um sucesso zera o contador |
| Falhas de senha por IP | o IP que o Google acrescenta no `X-Forwarded-For` (o formato precisa ser verificado no Cloud Run) | 10 falhas a cada 15 min |
| Requisições de sync por IP | mesma chave | 60 a cada 15 min (só freio contra automação) |
| Global | — | 30 logins por minuto |

- **Por IP conta falhas, não tentativas.** A rede da UFAM e as operadoras de celular colocam muitos alunos atrás de um mesmo IP. Se o limite contasse todas as tentativas, cinco colegas no Wi-Fi do campus esgotariam a cota de todos. Logins bem-sucedidos só entram no freio alto de 60.
- **Antes de ativar o limite por IP, confirmar a chave.** O dono faz um deploy temporário de uma rota de diagnóstico que devolve **ao próprio solicitante** o `X-Forwarded-For` e o `request.ip` que o servidor enxerga. Nada é logado. A rota é removida no deploy seguinte. Com o formato confirmado, ajusta-se o `trustProxy` (ou a extração da entrada certa) e liga-se o limite por IP. Até lá saem só os limites por CPF e global, que não dependem do IP. A mesma correção vale para os limites de `/api/parse`.

- Ao estourar o limite por CPF, a resposta é `ECAMPUS_LOCK_GUARD`, e o e-Campus **nem é chamado**.
- As mensagens nunca dizem quantas tentativas restam.
- Os mapas são limitados em tamanho e expiram. Nada vai para disco.
- O `trustProxy` atual precisa ser revisto para que o limite por IP use o IP real. A pesquisa mostra que hoje todos os usuários podem estar caindo no mesmo bucket.

### 6.4 Histórico e matriz

- O PDF baixado passa por `parseTranscriptInWorker`, o mesmo caminho do upload.
- O transcript já traz `courseCode` e `curriculumVersion`. O servidor procura o `id` do curso em `listCourses()` (pelo código) e o da versão em `listVersions()` (pela string da versão) e chama `getCurriculum`. Com isso, **o seletor de curso e versão some do fluxo de login**.
- **Matriz não encontrada:** quando o curso ou a versão não está publicado, o sync responde com sucesso, `curriculum: null` e `curriculumError: 'CURRICULUM_NOT_FOUND'`, mas devolve `transcript` e `semester` normalmente. O app então mostra o seletor de curso e versão, busca a matriz em `GET /api/curriculum` (rota que já existe) e faz o pareamento no cliente. A conferência "versões diferentes" passa para `packages/core`, para que servidor e cliente usem a mesma função. Assim o aluno não precisa entrar de novo e os limites de login não são consumidos.

### 6.5 Semestre (`parseSemester` em `apps/api/src/parsers/semester.ts`, novo; schema em `packages/core`)

**Entrada:** o HTML de `notasEFrequencia/index`.
- Usar um parser de HTML de verdade, sem regex e sem executar scripts.
- As duas tabelas `table.grid-notas` são ligadas pela ordem das linhas.
- O cabeçalho (`table.tabelas`) fornece **só** o ano e período e o código do curso. Matrícula e nome são ignorados.

**Saída (`SemesterSchema`):**
```
{ year, period: '1'|'2'|'ferias1'|'ferias2'|'especial', courseCode,
  courses: [{ code, name, classGroup /* TURMA */,
              evaluations: [{ index /*1..10*/, weight /*número, de "2x"*/, grade /*0..10 | null*/ }],
              mee, pf, mf /*0..10 | null*/, absences /*FT, inteiro | null*/,
              status /*ST cru, até 4 letras | null*/, posted /*EF com ✔*/ }] }
```
- Uma avaliação com peso e sem nota fica com `grade: null`. Esse é o caso "cadastrada, ainda sem nota".
- Uma linha totalmente vazia vira uma disciplina sem avaliações.
- `posted` é verdadeiro quando a célula EF contém `img[alt="Notas Efetivadas"]`. O `src` `/ecampus/images/skin/clean.png` serve de segunda confirmação.
- **Entrada:** o fragmento de `getNotas`, não o `index`. Amostra fictícia com a marcação real em `docs/research/2026-12-16-ecampus-amostras/getNotas-fragmento.html`, que vira a base das fixtures. Os textos das células vêm com espaços e quebras de linha, então sempre fazer `trim()`. Situações vistas: `AP` e `RN`; mostrar outros códigos crus até mapeá-los.
- **Sem matrícula no período** (entre semestres, perfil formado ou inativo): se o cabeçalho existe e as tabelas de notas estão ausentes ou vazias, o resultado é um semestre com `courses: []`. A tela mostra "Nenhuma disciplina neste período", e isso **não** é `ECAMPUS_CHANGED`.
- Se o HTML não tiver a estrutura esperada (as duas tabelas e o cabeçalho com as colunas da legenda), a resposta é `ECAMPUS_CHANGED`. O histórico continua sendo devolvido, só o semestre fica de fora (§6.7).

### 6.6 Interface

**Mockups aprovados pelo dono (2026-12-16), na linguagem Caneta:**
- `docs/superpowers/specs/2026-12-16-login-ecampus-mockups/entrada.html`: entrada no celular e no desktop, erros, carregamento, escolha de curso, atualizar e e-Campus fora do ar;
- `docs/superpowers/specs/2026-12-16-login-ecampus-mockups/semestre.html`: Semestre e a sheet de detalhe.

Eles mostram composição e hierarquia, não código. A implementação usa os componentes reais (`Card`, `ListGroup`, `DetentSheet`, `Button`, `Input`, `glass`) e os tokens de `index.css`.

**Fluxo de entrada, conforme os mockups:**
1. **Entrada.**
   - Mantém a composição atual: fundo `grid-paper`, `BrandMark` e o mesmo título, "Veja onde você está no curso e o que cabe no próximo semestre.".
   - Subtítulo novo: "Entre com o seu login do e-Campus. O app traz o histórico e as notas e faltas do semestre, e guarda tudo só neste aparelho."
   - No desktop, duas colunas: à esquerda a apresentação com três itens (faltas e notas do semestre; progresso, CR e formatura; planejar o próximo semestre); à direita o cartão do formulário.
2. **Formulário em cartão.**
   - CPF com máscara.
   - Senha com botão de mostrar/ocultar.
   - "Não salvar neste aparelho", com a explicação "Para computador compartilhado: os dados somem ao fechar a aba.".
   - O `accent` "Entrar com o e-Campus".
   - O aviso com ícone de escudo e o link "Como tratamos seus dados".
   - Fora do cartão, a ação neutra "Prefiro enviar o PDF do histórico", que leva ao fluxo atual.
3. **Erros.** A senha errada aparece no campo (borda e texto `danger`). O limite por CPF vem num aviso **âmbar** acima do formulário, explicando o bloqueio do e-Campus após 5 erros.
4. **Carregando.** Lista de etapas: entrar no e-Campus, baixar o histórico, ler notas e faltas do semestre, montar o seu painel. Também tem "Cancelar", que aborta a requisição; o servidor faz logout mesmo assim. As etapas são reais (§6.7, progresso).
5. **Mais de um curso.** "Qual curso você quer acompanhar?" com uma lista de rádio por curso (nome e código) e "Continuar".
6. **Atualizar.** Uma sheet com o título "Atualizar", "Última atualização: <data>" e o mesmo formulário, com o CPF preenchido se o navegador oferecer, e o `accent` "Atualizar agora".
7. **e-Campus fora do ar ao atualizar.** Toast de vidro "O e-Campus não respondeu. Seus dados de <data> continuam aqui." com a ação "Tentar".

**Tela de entrada (`features/upload`):**
- "Entrar com o e-Campus" é o caminho principal e o botão `accent` da tela. "Prefiro enviar o PDF" leva ao fluxo atual.
- Campos: CPF (`autocomplete="username"`, `inputmode="numeric"`, máscara) e senha (`autocomplete="current-password"`), em um `<form>` de verdade para o gerenciador de senhas oferecer salvar.
- Caixa "Não salvar neste aparelho" (modo dispositivo compartilhado): os dados ficam só na memória da aba.
- **Aviso fixo, curto, acima do botão:** "Sua senha vai direto ao e-Campus e não fica guardada. A UFAM não autoriza apps de terceiros; use por sua conta." Logo abaixo, um link "Como tratamos seus dados" para a página de privacidade. O texto final pode ser ajustado; a substância, não.
- Com `PROFILE_CHOICE`, aparece uma lista de cursos para escolher. A senha continua só na memória do formulário e é reenviada.

**Atualizar:**
- O shell mostra "Atualizado em 16/12, 14:32" e um item "Atualizar" **ao lado** das ações atuais: no ⋯ abaixo de md e no header a partir de lg. "Novo upload" e "Limpar dados" continuam iguais. "Limpar dados" é o "Sair": apaga tudo e volta à tela inicial, sem uma ação separada. Um dataset vindo do PDF também mostra "Atualizar". O formulário de login, nesse caso, traz o histórico do e-Campus e troca a fonte para `ecampus`.
- "Atualizar" abre uma sheet (`DetentSheet` em `medium`) com o mesmo formulário. Offline, o botão fica desativado, como "Ler meus PDFs" faz hoje.
- Com o e-Campus fora do ar, o app mostra um toast "O e-Campus não respondeu. Seus dados de 14/12 continuam aqui." e mantém o cache.

**Novo tom de atenção na paleta Caneta (aprovado pelo dono em 2026-12-16):**

| Token | Claro | Escuro | Contraste (texto sobre canvas / surface / tint) |
|---|---|---|---|
| `--warning` | `#8F5600` | `#F0B35B` | claro 5,45 / 6,0 / 5,27 · escuro 10,3 / 9,2 / 7,4 |
| `--warning-tint` | `#FBEFD9` | `#3A2B12` | — |

- Regra: **âmbar = atenção**, quando ainda dá para resolver (perto do limite de faltas, nota necessária alta mas possível). **Vermelho = já perdido**: acima do limite, reprovado, aprovação direta impossível.
- Novo estado em `state-style.ts`: "Atenção", com `TriangleAlert`, `warning` sobre `warning-tint`, sempre com ícone e texto.
- Os valores sob `prefers-contrast: more` são definidos na implementação, e o `tokens.test.ts` passa a cobrir os dois tokens.

**Nova seção "Semestre"** (`#/semestre`, quinta aba e **primeira** da tab bar no celular; "Planejamento" vira "Planejar" na tab bar para caber).

Estrutura escolhida pelo dono, a partir dos mockups em `docs/superpowers/specs/2026-12-16-login-ecampus-mockups/semestre.html`:
- notas e faltas juntas numa tela só, sem sobrecarregar;
- um cartão "Agora" no topo, só com o que pede ação (no máximo 3 frases: risco de falta, nota necessária, novidade);
- um grupo "Em curso" com uma linha por disciplina e **só dois valores lado a lado**: faltas (pontos das aulas e "restam N aulas") e nota (média de hoje e o que precisa). A cor de atenção aparece só no valor em risco, e um ponto azul marca disciplina com novidade;
- tocar na disciplina abre uma `DetentSheet` com faltas, média, avaliações com peso e a projeção em frases;
- as disciplinas já lançadas no histórico ficam num grupo "Encerradas" no fim.

O detalhe por disciplina, que vale também para a sheet, segue abaixo.
- Uma lista agrupada por disciplina (`ListGroup`/`Card`). Em cada disciplina:
  1. **Frequência em destaque:** "4 faltas de 15 · pode faltar mais 5 aulas". O limite é `⌊0,25 × CH⌋` faltas e as aulas restantes são `⌊(limite − FT) / 2⌋`. A CH vem da matriz pelo código. Sem CH conhecida, mostrar só o número de faltas. Faixas: ok, atenção (restam ≤ 2 aulas) e no limite ou acima, sempre com ícone e texto, nunca só cor.
  2. **Notas lançadas:** cada avaliação com peso e nota; as sem nota aparecem como "aguardando". Também mostra MEE, PF e MF quando existem e a situação (ST) em palavras.
  3. **Projeção** (só quando `posted` é falso), em `packages/core/src/semester.ts`:
     - Se todas as avaliações cadastradas têm nota: com MEE ≥ 8 e frequência ok, "Aprovado sem prova final". Com MEE < 8, "Na prova final você precisa de **X**", onde `X = max(0, 15 − 2·MEE)`, ou "Não é mais possível aprovar pela prova final" se `X > 10`.
     - Se há avaliações sem nota (cadastradas ou previstas pelo aluno): "Para passar direto (média 8) você precisa de **Y** nas que faltam". `Y` é a nota uniforme nas avaliações pendentes que leva a MEE ponderada a 8. Mostrar também a nota para chegar à média 5, como referência para a prova final. "Impossível" quando `Y > 10`. "Já garantido" quando `Y ≤ 0`.
     - **Avaliações previstas:** o aluno adiciona "uma avaliação de peso N". Elas ficam no IndexedDB (chave por período e código da disciplina) e entram na conta como pendentes. Quando o número de avaliações cadastradas pelo e-Campus aumenta na disciplina, as previstas são descartadas e o app avisa.
  4. Com `posted` verdadeiro: "Lançada no histórico ✔". A nota oficial passa a ser a do histórico.
- Sem dados de semestre (veio do PDF, ou `ECAMPUS_CHANGED`): mostrar um estado vazio com um convite para entrar com o e-Campus.

**Novidades:** depois de cada sync com cache anterior, um card no topo da Visão geral e do Semestre ("Desde 14/12: Cálculo II — P2 lançada; Algoritmos — faltas 6 → 8; Física I — lançada no histórico ✔"). As disciplinas com novidade ganham uma marca até o aluno abrir a tela do Semestre. As novidades vêm de comparar o semestre anterior com o novo (nota que saiu, avaliação nova, mudança de MEE/PF/MF/ST/FT, `posted` que virou verdadeiro) e o histórico anterior com o novo (disciplina nova ou status alterado). A lógica é pura e fica em `packages/core`.

**Página "Privacidade"** (rota estática no app):
- O que é enviado, para onde e por quanto tempo: segundos, só na memória.
- O que fica no aparelho e como apagar.
- Base legal, servidor nos EUA (art. 33, IX), canal de contato e a relação com a política da UFAM.
- **Canal de contato:** o e-mail do dono, por enquanto (decisão dele em 2026-12-16). Fica num único lugar do código para trocar depois por um endereço só do projeto.

### 6.7 API e erros

- `POST /api/ecampus/sync`, corpo JSON `{ cpf: string(11 dígitos), senha: string(1..128), perfilCurso?: string }`, `bodyLimit` de 4 KB. Resposta: `{ curriculum: Curriculum | null, curriculumError?: 'CURRICULUM_NOT_FOUND', transcript, semester: Semester | null, semesterError?: 'ECAMPUS_CHANGED' }`.
- **Progresso real:** a resposta do sync é um fluxo NDJSON (`application/x-ndjson`).
  - Antes do resultado vêm linhas de etapa `{ "stage": "historico" | "notas" | "montando" }`, sem nenhum dado. O login, o módulo e o perfil acontecem **antes** de o fluxo abrir, para que senha errada, limite e escolha de curso sejam respostas HTTP comuns. Por isso "Entrar no e-Campus" é uma etapa só do cliente: fica em andamento até chegarem os headers e conta como concluída com a primeira linha.
  - A última linha é `{ "result": ... }` ou `{ "error": { code, message } }`.
  - O cliente mostra as etapas à medida que chegam.
  - Erros anteriores ao início do fluxo (validação, limites) continuam como respostas HTTP normais com o código de erro.
  - O service worker já trata `/api` como NetworkOnly, então o fluxo passa direto.
- A primeira versão aceita só CPF. O campo `usuario` do e-Campus aceita até 12 caracteres e pode haver quem entre com outro identificador, como estrangeiros. Esse caso fica fora por enquanto, e o aluno usa o PDF.
- Rota adicionada a `SAFE_ROUTE_IDS`. O logger continua com allowlist, e entra um `redact` de `req.body.*` como segunda proteção. Erros de fetch, de zod e do parser nunca são logados com conteúdo.
- Novos códigos em `packages/core/src/errors.ts`, com mensagens fixas:

| Código | Mensagem |
|---|---|
| `ECAMPUS_AUTH` | "CPF ou senha incorretos." |
| `ECAMPUS_LOCK_GUARD` | "Muitas tentativas com este CPF. Aguarde 15 minutos: o e-Campus bloqueia a conta depois de 5 erros." |
| `ECAMPUS_UNAVAILABLE` | "O e-Campus não respondeu. Tente de novo mais tarde." |
| `ECAMPUS_CHANGED` | "O e-Campus mudou a página de notas e ainda não conseguimos lê-la." |
| `PROFILE_CHOICE` | traz a lista de opções |
| `CURRICULUM_NOT_FOUND` | "A matriz do seu curso não está publicada no e-Campus. Escolha o curso manualmente." |
| `INVALID_CPF` | "CPF inválido." |

### 6.8 Armazenamento no cliente

- `STORAGE_VERSION` sobe para 2. O registro guarda `{ data: { curriculum, transcript, semester | null }, source: 'ecampus' | 'pdf', savedAt, revealed }`. Registros da versão 1 são migrados sem perda: viram `semester: null` e `source: 'pdf'`.
- Avaliações previstas e marcas de novidade ficam em chaves próprias, como `aacc-storage`.
- **O que sobrevive a uma atualização:** hoje o plano é amarrado ao `savedAt` (`plan-storage.ts`), e cada novo dataset começa com o plano vazio. Com o sync, isso apagaria o plano a cada "Atualizar". Por isso a identidade do dataset passa a ser **curso + versão**. Plano, atividades AACC e `revealed` são mantidos enquanto o curso e a versão forem os mesmos, e reiniciam quando mudam (novo upload de outro curso ou troca de perfil). O `savedAt` continua existindo só como "Atualizado em".
- "Limpar dados" e "Sair" apagam tudo, inclusive offline.
- No modo "Não salvar neste aparelho", o estado fica só em memória e nada é escrito no IndexedDB.
- O service worker continua com `/api` em NetworkOnly, como já está.

## 7. Mudanças nas regras do projeto (CLAUDE.md)

Reescrever "Security & privacy":
- "The only outbound call is to the e-Campus" passa a admitir uma exceção: **`/api/ecampus/sync` envia o CPF e a senha que o aluno digitou ao e-Campus, só nessa rota, só durante a requisição**. Nunca guardar, logar ou repassar esses dados.
- O whitelist ganha `SemesterSchema`. O teste de vazamento de PII cobre também `parseSemester` e a resposta do sync.
- Documentar os limites do §6.3 e o motivo (bloqueio após 5 erros da PoCA).
- Domínio: incluir as regras da Resolução 023/2017 e a regra de 2 faltas por aula na lista "do not change without evidence".

## 8. Testes e verificação

- **Fixtures sintéticas** (nunca as reais) do HTML de notas e dos perfis, montadas a partir da estrutura em `docs/research/2026-12-16-ecampus-paginas-autenticadas.md`. Casos: avaliações com e sem nota, linha vazia, `posted`, prova final, layout inesperado.
- **e-Campus falso** injetado no app (como o `ecampusClient` de hoje) cobrindo login ok, senha errada, timeout, redirecionamento para fora do host, resposta gigante e logout chamado em todos os caminhos.
- Testes dos limites: o 3º erro do mesmo CPF não chega ao e-Campus, o sucesso zera o contador, e há limites por IP e global.
- Testes de log: nenhum CPF, senha ou trecho de HTML nos logs, inclusive em erro.
- `packages/core`: frequência, projeção (casos 8, 5 e impossível) e comparação de novidades.
- **Verificação real local, opt-in:** um script `pnpm --filter @easy-grades/api ecampus:smoke` lê as credenciais de variáveis de ambiente que o **próprio dono** define no terminal. Elas nunca entram no repo, no CI ou no agente. O script roda o fluxo completo e imprime só a forma do resultado (contagens e campos presentes). Esse script confirma o `setPerfil`/`setModulo`, o ícone do EF e o `X-Forwarded-For` (este último no Cloud Run).
- Front: `pnpm react-doctor:changed` sem erros. A tab bar com 5 itens é testada em 320 px.

## 9. Fica a critério de quem constrói

- A biblioteca de parsing de HTML (cheerio ou parse5) e a do cookie jar (ou uma implementação mínima).
- O layout visual da tela Semestre dentro das convenções "Caneta" (cards, listas e tokens), o ícone da aba e o microcopy, respeitando a substância do aviso do §6.6.
- A estrutura dos módulos e os nomes internos.
- A ordem das tarefas e a divisão em branches, seguindo o workflow do projeto.

## 10. Decisões tomadas por quem escreveu (para o dono conferir)

- ~~O Semestre entra como quinta aba, logo depois de "Visão geral".~~ Substituído pela decisão do dono: o Semestre é a **primeira** aba (§6.6).
- O botão "Entrar com o e-Campus" vira o botão principal da tela inicial, e o PDF vira alternativa.
- A lista de perfis mostra o curso, nunca a matrícula. Perfis inativos ("Desistente") só aparecem quando não há perfil ativo.
- Os limites são 2 falhas por CPF a cada 15 min por instância, 5 tentativas por IP a cada 15 min e 30 por minuto no total.
- A caixa "Não salvar neste aparelho" entra já na primeira versão.
- Avaliações previstas são descartadas quando o e-Campus cadastra uma nova avaliação na disciplina.
- A região continua `us-central1`.
- Com a matriz não encontrada, o servidor devolve o histórico e o semestre, e o pareamento é feito no cliente (§6.4).
- O limite por IP conta falhas e é ligado só depois de confirmar o `X-Forwarded-For` (§6.3).
- O perfil escolhido é lembrado pelo código do curso (§6.2).
- Sem matrícula no período, o semestre vem vazio, sem erro (§6.5).
- Plano, AACC e `revealed` sobrevivem às atualizações do mesmo curso e versão (§6.8).
- "Atualizar" entra ao lado das ações atuais, e "Limpar dados" é o "Sair" (§6.6).
- Só CPF na primeira versão (§6.7).
- O sync responde em NDJSON com as etapas reais, para a tela de carregamento não fingir progresso (§6.7).

## 11. Frentes de trabalho

1. **Esta spec (frente 1):** login do e-Campus, Semestre, atualizar e novidades, tom âmbar e a quinta aba.
2. **Frente 2, depois:** repensar Visão geral, gráficos e projeções, e em seguida Disciplinas, Fluxograma e Planejamento, na mesma linguagem Caneta e com o mesmo processo de mockups. O dono quer o app "mais interessante que o e-Campus" em tudo o que ele oferece. Essa frente ganha uma spec própria.
