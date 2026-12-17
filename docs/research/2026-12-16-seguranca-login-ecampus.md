# Login com CPF e senha do e-Campus: segurança, privacidade e LGPD

**Data:** 2026-12-16
**Tipo:** estudo de pesquisa (nenhum código alterado)
**Escopo:** proposta de login no e-Campus pelo servidor (`apps/api`), cache offline no cliente (`apps/web`) e auditoria do projeto de referência [Projeto-MeuCampus](https://github.com/matheusricardo1/Projeto-MeuCampus) (commit `4e29a57`, sem licença; o código foi descrito, não copiado).

> **Nota de método.** Li apenas páginas públicas. No e-Campus, fiz só `GET` na página de login e um handshake TLS, sem enviar credenciais. As afirmações sobre o MeuCampus apontam arquivo e linhas do commit auditado. Prioridades: **MUST** (não lançar sem), **SHOULD** (fazer, salvo motivo forte), **COULD** (opcional).

---

## Resumo executivo

1. **A barreira principal é institucional, não técnica.** A Política de Controle de Acesso da UFAM (v1.6, nov./2025) proíbe o usuário de "em hipótese alguma, transferir ou compartilhar com outrem sua conta de acesso e respectiva senha". Ela vale para estudantes e cita o e-Campus pelo nome ([UFAM, PoCA v1.6](https://edoc.ufam.edu.br/handle/123456789/8172)). **MUST:** falar com o CTIC/PROEG antes de lançar e manter o upload do PDF como caminho padrão.
2. **A mesma política bloqueia a conta após 5 tentativas erradas consecutivas** ([PoCA v1.6, item 2.2](https://edoc.ufam.edu.br/handle/123456789/8172)). Sem limite por CPF, qualquer pessoa pode usar o nosso servidor para bloquear a conta de um colega.
3. **Nunca guardar senha nem sessão.** Tudo acontece numa única requisição: login, coleta, logout no `finally` e resposta. A senha fica só na RAM, por segundos.
4. **O servidor vira um oráculo de senhas do e-Campus.** O próprio e-Campus não tem CAPTCHA, mas o nosso proxy esconde o IP do atacante atrás do IP do Google. Por isso os limites precisam ser globais, por IP (o IP real, ASVS 15.3.4) e por HMAC do CPF (chave aleatória, só em memória).
5. **Cache offline:** o IndexedDB guarda apenas dados acadêmicos da lista branca, com "Atualizado em", um modo "dispositivo compartilhado" e "Sair" que apaga tudo. Cifrar com WebCrypto quase não protege; a OWASP afirma isso.
6. **LGPD:** base legal art. 7º, V (a pedido do titular). A transferência para `us-central1` fica coberta pelo art. 33, IX, e há cláusulas-padrão ANPD do Google. Mudar para `southamerica-east1` é opcional.
7. **O MeuCampus mantém a sessão do e-Campus viva por até 2 h**, põe o CPF em claro no `sub` do JWT e nas chaves do Redis e desliga a verificação TLS do Redis. Não devemos repetir isso.

---

## 1. Proxy de credenciais de terceiros: riscos e controles

### 1.1 Requisitos do ASVS 5.0 que se aplicam

| Requisito | O que exige | Aplicação aqui |
|---|---|---|
| 6.1.1 / 6.3.1 | Documentar e implementar controles contra *credential stuffing* e força bruta, **sem permitir bloqueio malicioso de contas** ([V6](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x15-V6-Authentication.md)) | Limites por IP, por CPF e global, abaixo do bloqueio de 5 tentativas da UFAM |
| 2.4.1 | Antiautomação contra uso excessivo ([V2](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x11-V2-Validation-and-Business-Logic.md)) | Teto global de logins por minuto |
| 15.3.4 | O IP original vem de campo confiável e é usado no *rate limit* ([V15](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md)) | Ver 1.3 |
| 14.2.1 | Dado sensível só no corpo ou no cabeçalho, nunca na URL ([V14](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x23-V14-Data-Protection.md)) | CPF e senha em JSON no corpo do `POST` |
| 6.2.7 | Gerenciadores de senha e colar permitidos ([V6](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x15-V6-Authentication.md)) | Ver 2.2 |

### 1.2 O servidor como oráculo e amplificador

A página de login do e-Campus é um formulário simples (`usuario` com `maxlength="12"`, `senha`, `enviar`), sem CAPTCHA nem token anti-CSRF. Verifiquei com `curl` em [ecampus.ufam.edu.br/ecampus/home/login](https://ecampus.ufam.edu.br/ecampus/home/login). Ele já é um oráculo para quem o chama direto. O nosso proxy acrescenta três riscos:

- **Lavagem de IP.** Todo login chega ao e-Campus vindo do Cloud Run. Para a UFAM, um ataque feito através de nós parece vir de nós.
- **Bloqueio do nosso IP de saída.** Se o CTIC bloquear esse IP, caem o login e também a leitura das matrizes públicas (`apps/api/src/ecampus/client.ts`).
- **Negação de serviço contra estudantes**, pelo bloqueio após 5 erros ([PoCA v1.6](https://edoc.ufam.edu.br/handle/123456789/8172)). O guia da OWASP pede que o contador fique na conta e alerta que o bloqueio pode ser usado contra terceiros ([OWASP Authentication CS](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)).

### 1.3 Limites de taxa

- **MUST: limite por CPF sem guardar o CPF.** Use uma chave = `HMAC-SHA256(k, cpfNormalizado)`, com `k` aleatório de 32 bytes gerado no boot de cada instância (`crypto.randomBytes`), nunca persistido nem logado. Seja honesto sobre o alcance: o espaço de CPFs é pequeno (9 dígitos livres), então quem obtiver `k` e o mapa reverte o HMAC por força bruta. A proteção real é que nenhum dos dois sai da memória e ambos morrem com a instância. Sugestão: **no máximo 3 falhas por CPF em 15 min**, sempre abaixo das 5 da UFAM, e bloqueio local depois disso.
- **MUST: limite por IP com o IP correto.** Hoje `trustProxy` vem de `TRUST_PROXY` (`apps/api/src/server.ts`). Com `false`, `request.ip` é o endereço do front-end do Google, e o limite atual de 10/min por rota passa a ser compartilhado por todos. Com `true`, o Fastify confia em qualquer `X-Forwarded-For`, que o cliente pode forjar ([Fastify `trustProxy`](https://github.com/fastify/fastify/blob/main/docs/Reference/Server.md#trustproxy)). Nessa mesma versão, contagem de saltos (`number`) está desativada. **Verificar em produção** o que chega em `X-Forwarded-For` e usar um `keyGenerator` que leia a entrada acrescentada pela infraestrutura do Google (a última), nunca a primeira ([@fastify/rate-limit, `keyGenerator`](https://github.com/fastify/fastify-rate-limit)). Não encontrei documento do Cloud Run que descreva esse cabeçalho; meça antes de confiar.
- **MUST: teto global** (por exemplo, 20 logins/min por instância). Ele limita o oráculo e protege o e-Campus, no mesmo espírito do `Semaphore(3)` que já existe.
- **Duas instâncias.** O `@fastify/rate-limit` usa memória local por padrão e recomenda um store externo quando há vários servidores ([README](https://github.com/fastify/fastify-rate-limit)). Com `max-instances 2`, o limite efetivo dobra, e um reinício zera os contadores. **SHOULD:** configurar cada limite como metade do alvo. Um Redis gerenciado custaria dinheiro e passaria a persistir os HMACs. Não vale a pena agora.
- A OWASP alerta que bloquear por IP "should not be used as the sole or primary defense", porque redes de proxies distribuem o ataque ([Credential Stuffing CS](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html)). Por isso os três limites funcionam juntos.

### 1.4 CAPTCHA e Cloud Armor

- **CAPTCHA de terceiros (Turnstile, reCAPTCHA):** viola a regra "no third-party scripts" do projeto e a CSP `script-src 'self'` em `apps/api/src/app.ts`. A OWASP lembra que "CAPTCHAs are not perfect" ([Credential Stuffing CS](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html)). **Não recomendado.** **COULD:** prova de trabalho servida do próprio domínio, só depois de falhas, que a OWASP descreve como "degradation".
- **Cloud Armor** exige um Application Load Balancer externo com NEG serverless na frente do Cloud Run ([Serverless NEG](https://docs.cloud.google.com/load-balancing/docs/negs/serverless-neg-concepts)). Os custos: regra de encaminhamento a US$ 0,025/h, cerca de US$ 18/mês ([Network pricing](https://cloud.google.com/vpc/network-pricing)); política a US$ 0,0068/h, regra a US$ 0,0014/h e US$ 0,75 por milhão de requisições ([Cloud Armor pricing](https://cloud.google.com/armor/pricing)). Ele suporta `throttle` e `rate_based_ban` por IP ou cabeçalho, com contagem "approximate" ([Rate limiting](https://docs.cloud.google.com/armor/docs/rate-limiting-overview)). **Não recomendado:** sozinho, estoura o orçamento de alerta de R$ 5.

---

## 2. Guardar ou não a senha e a sessão

### 2.1 Servidor

- **MUST: não persistir senha, cookie de sessão nem CPF.** O fluxo é uma única requisição síncrona: login, `setModulo/22`, coleta, `GET /home/logout` num `finally` e resposta. Não há fila, JWT, Redis nem sessão nossa. Isso preserva o modelo *stateless* que o CLAUDE.md descreve.
- **MUST: logout imediato.** O ASVS 7.4.1 exige que, terminada a sessão, ela não possa mais ser usada ([V7](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x16-V7-Session-Management.md)). Se o logout falhar, a sessão expira pelo tempo limite do e-Campus, que é desconhecido. Registre só um contador do tipo `logout_failed`.
- **MUST: orçamento total da requisição** (por exemplo, 25 s, com `AbortSignal.timeout` por etapa).
- **Por que não guardar a senha para atualizar em segundo plano:** seria a credencial mais valiosa do sistema, reutilizável e talvez válida em outros serviços. A política da UFAM diz que a conta institucional dá acesso a "portais UFAM, e-campus, SEI" ([PoCA v1.6](https://edoc.ufam.edu.br/handle/123456789/8172)). Guardá-la exigiria cofre de chaves (ASVS 13.3.1, [V13](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x22-V13-Configuration.md)), persistência e notificação de incidente (art. 48 da [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Também contraria a minimização (art. 6º, III). As notas mudam pouco, então a atualização sob demanda basta.

### 2.2 Cliente: gerenciador de senhas

- **SHOULD: formulário real** com `autocomplete="username"` no CPF e `autocomplete="current-password"` na senha ([WHATWG autofill](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill)), além de `inputmode="numeric"` no CPF. Assim o usuário atualiza sem decorar a senha, e o ASVS 6.2.7 pede que gerenciadores sejam permitidos.
- **Risco a explicar ao usuário:** o gerenciador vai associar a senha da UFAM ao **nosso** domínio. Isso habitua o estudante a digitar a senha da UFAM fora da UFAM, que é o mesmo padrão explorado por *phishing*. Quando ele trocar a senha no e-Campus, a cópia salva fica desatualizada.
- **Não usar a Credential Management API** (`PasswordCredential`). Ela é experimental e só existe no Chromium; Safari e Firefox não a implementam ([MDN BCD](https://github.com/mdn/browser-compat-data/blob/main/api/PasswordCredential.json)). O login silencioso também contraria a ideia de que cada envio da senha seja um ato consciente.
- **MUST:** nunca guardar a senha em `localStorage` ou IndexedDB. A OWASP manda evitar "session tokens, credentials, or other secrets" no IndexedDB ([HTML5 Security CS](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)).

---

## 3. Cache offline no cliente

1. **O que guardar.** Só o resultado da lista branca (o mesmo tipo de `ParseResponse` de hoje): sem CPF, nome, matrícula ou e-mail de docente. Hoje `saveDataset` grava `data` e `savedAt` (`apps/web/src/lib/storage.ts`). Adicione `fetchedAt` e a origem (`ecampus` ou `pdf`). O ASVS 14.3.3 pede que o armazenamento do navegador não tenha dado sensível ([V14](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x23-V14-Data-Protection.md)). Notas são dado pessoal, então a mitigação é minimizar e permitir apagar.
2. **MUST: "Sair" apaga tudo localmente** (dataset, plano, preferências ligadas ao aluno) e funciona offline. O ASVS 14.3.1 pede que o cliente limpe os dados mesmo sem o servidor. **COULD:** `Clear-Site-Data: "storage"` existe no Safari 17+ ([MDN BCD](https://github.com/mdn/browser-compat-data/blob/main/http/headers/Clear-Site-Data.json)), mas também removeria o service worker e o shell offline. Prefira a limpeza pelo próprio cliente.
3. **SHOULD: modo "dispositivo compartilhado"**, uma caixa no login que mantém os dados só em memória durante a aba, sem IndexedDB. A política da UFAM pede ao usuário que bloqueie ou desconecte a estação ao se ausentar ([PoCA v1.6](https://edoc.ufam.edu.br/handle/123456789/8172)).
4. **Cifrar com WebCrypto protege pouco.** Uma chave AES-GCM não extraível guardada no IndexedDB ([W3C WebCrypto](https://w3c.github.io/webcrypto/)) fica no mesmo perfil que os dados cifrados. Quem tem o dispositivo, ou um XSS, chama `decrypt` pela própria página. A OWASP diz: chave não extraível "does not guarantee protection of persisted keys from device access" ([HTML5 Security CS](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)). Uma chave derivada de PIN protege o dado em repouso, mas um PIN de 4 a 6 dígitos cai por força bruta offline mesmo com PBKDF2 alto, porque são só 10⁴ a 10⁶ candidatos. **Recomendação:** não cifrar. A CSP estrita (contra XSS), "Sair" e o modo compartilhado protegem mais, com menos complexidade.
5. **SHOULD: validade.** Mostre "Atualizado em <data>" em toda tela com notas e um aviso quando o dado tiver mais de 30 dias. Apague sozinho o que passar do prazo escolhido (ASVS 14.2.7, em [V14](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x23-V14-Data-Protection.md)).
6. **MUST: o service worker continua `NetworkOnly` para `/api`** (já fixado em `apps/web/src/pwa/pwa-options.ts` e no teste). Acrescente `Cache-Control: no-store` na resposta do login (ASVS 14.3.2).
7. **Persistência e iOS.** `navigator.storage.persist()` é atendido no Safari 17+ por heurística, por exemplo quando o site roda como app da Tela de Início; a remoção é por origem e por LRU ([WebKit, storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/)). Numa aba do Safari, o ITP apaga todo armazenamento gravável por script após 7 dias de uso do Safari sem interação com o site. Apps na Tela de Início têm contador próprio ([WebKit, ITP](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). **COULD:** pedir `persist()` depois do primeiro login e tratar a perda do cache como normal ("Entre de novo para atualizar").

---

## 4. LGPD

1. **Aplicabilidade.** CPF e notas são dados pessoais, "informação relacionada a pessoa natural identificada ou identificável" (art. 5º, I). Não entram no rol de dados sensíveis (art. 5º, II). A exceção do art. 4º, I ("fins exclusivamente particulares e não econômicos") não se aplica, porque o tratamento é de dados de terceiros ([Lei 13.709](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
2. **Base legal.** **SHOULD:** art. 7º, V, a execução de contrato ou procedimentos preliminares "a pedido do titular". Os termos de uso são o contrato, e o aluno pede o serviço ao tocar em "Entrar". O consentimento (art. 7º, I) pode ser revogado e exige especificidade, o que não combina com o núcleo do serviço. O legítimo interesse (art. 7º, IX) pede teste de balanceamento ([ANPD, guia de legítimo interesse](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_orientativo_hipoteses_legais_tratamento_de_dados_pessoais_legitimo_interesse)) e não se encaixa bem numa senha.
3. **Transferência internacional (art. 33).** CPF e senha passam pela RAM em `us-central1`. O art. 33, IX permite a transferência quando necessária às hipóteses do art. 7º, II, V e VI, e o art. 7º, V é justamente a base recomendada. Há ainda o art. 33, II, b: o Google publica as cláusulas-padrão aprovadas pela ANPD ([Google, SCC ANPD c2p](https://business.safety.google/lgpd/terms/sccs/c2p/)), exigidas sem alteração pela [Resolução CD/ANPD nº 19/2024](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024). Não confirmei se o Cloud DPA vigente as incorpora; confira no console ([Cloud DPA](https://console.cloud.google.com/tos?id=dpast)).
4. **Mudar para `southamerica-east1`?** A região fica no Tier 2 de preços e `us-central1` no Tier 1. O nível gratuito do Cloud Run é aplicado "as a spending based discount using Tier 1 pricing" e soma todas as regiões da conta de faturamento. A saída gratuita de 1 GiB vale só "within North America" ([Cloud Run pricing](https://cloud.google.com/run/pricing)). No nosso volume, o custo provavelmente continua perto de zero, mas não é garantido. A mudança também exige novo repositório no Artifact Registry e ajustes no `cd.yml`. **COULD**, e não obrigação legal. O ganho é eliminar a pergunta sobre transferência e talvez reduzir a latência até Manaus (não medida).
5. **Transparência (arts. 6º, VI e 9º).** **MUST:** aviso de privacidade em PT-BR, antes do primeiro login, dizendo: o que é enviado, para onde (Google Cloud, EUA), por quanto tempo (só durante a requisição), o que fica no aparelho e como apagar. Inclua também o canal de contato, que a [Resolução CD/ANPD nº 2/2022](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022) exige até do agente de pequeno porte dispensado de encarregado.
6. **Minimização (art. 6º, III) e direitos (art. 18).** Peça ao e-Campus só o necessário e descarte o resto no servidor. Como nada fica no servidor, confirmação, acesso e eliminação (art. 18, I, II, VI) se resolvem por construção: diga isso no aviso.
7. **Registro e incidentes.** Mantenha um registro curto das operações (art. 37). Se um bug algum dia logar senhas, isso é incidente comunicável à ANPD e aos titulares (art. 48).
8. **Normas da UFAM.**
   - A PoCA v1.6 vale para "estudantes vinculados". Ela proíbe compartilhar conta e senha, manda reconhecer as senhas "como pessoais e intransferíveis" e prevê bloqueio por mau uso e após 5 erros ([PoCA v1.6](https://edoc.ufam.edu.br/handle/123456789/8172)).
   - Não encontrei termo de uso do e-Campus nem aviso de privacidade na página de login; o único link é "Assinatura de TCE". Também não achei manifestação sobre apps de terceiros.
   - A UFAM tem um app oficial, o "e-Campus Mob", mantido pelo CTIC ([Nossa UFAM digital](https://edoc.ufam.edu.br/bitstream/123456789/4336/3/nossa-ufam_digital.pdf)). Não há API pública conhecida.
   - **MUST:** contato formal com o CTIC antes do lançamento, pedindo autorização ou uma integração oficial.

---

## 5. Transporte e cliente HTTP

1. **TLS do e-Campus (medido em 2026-12-16).**
   - Negocia TLS 1.3 (`TLS_AES_128_GCM_SHA256`) e aceita TLS 1.2.
   - Cadeia válida: `CN=ecampus.ufam.edu.br`, emitido por Let's Encrypt `YR1`, depois `Root YR`, assinado em cruz por `ISRG Root X1`. Validade de 2026-11-08 a 2027-02-06.
   - Não deu para testar TLS 1.0 e 1.1, porque o OpenSSL local não os oferece.
   - **Não há HSTS.** O `JSESSIONID` vem com `HttpOnly` e **sem `Secure`**. O HTTP responde `308` para HTTPS.
2. **MUST: nunca desligar a verificação de certificado** (`NODE_TLS_REJECT_UNAUTHORIZED`, `rejectUnauthorized: false`), conforme o ASVS 12.3.1 e 12.3.2 ([V12](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x21-V12-Secure-Communication.md)). Se a cadeia quebrar, falhe e logue `tls_error` (ASVS 16.3.4).
3. **MUST: lista branca de saída no código** (ASVS 1.3.6 e 13.2.4, em [V1](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x10-V1-Encoding-and-Sanitization.md) e [V13](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x22-V13-Configuration.md)). A origem é uma constante, `https://ecampus.ufam.edu.br`, e os caminhos ficam numa lista fixa. Nenhum dado do usuário entra na URL, só no corpo `x-www-form-urlencoded` montado com `URLSearchParams`.
4. **MUST: redirecionamentos manuais** (`redirect: 'manual'`), conforme o ASVS 15.3.2. Siga só `Location` que resolva para a mesma origem HTTPS e dentro de `/ecampus/`. Como o cookie não tem `Secure`, um redirecionamento para `http://` vazaria a sessão. Use um "pote" de cookies mínimo, só `JSESSIONID`, só esse host e descartado no fim.
5. **MUST: limite de tamanho da resposta.** O `maxResponseSize` do undici tem padrão `-1`, sem limite ([undici Client](https://github.com/nodejs/undici/blob/main/docs/docs/api/Client.md)). Use um `Agent` dedicado ou conte os bytes do stream, por exemplo até 2 MB para HTML e os 5 MB de `MAX_FILE_BYTES` para PDF. Confira também `Content-Type`, como `fetchCurriculumPdf` já faz.
6. **SHOULD: parser HTML real, sem motor de JavaScript.** Use cheerio, que embrulha o parse5 ([cheerio](https://github.com/cheeriojs/cheerio)), com seletores ancorados no texto dos cabeçalhos das tabelas. Nada de jsdom com scripts, `eval` ou regex sobre HTML inteiro. Valide a saída com zod antes de responder (ASVS 15.3.1).
7. **SHOULD: User-Agent honesto**, por exemplo `EasyGrades/1.0 (+https://<domínio>)`, sem e-mail pessoal. O MeuCampus finge ser o Chrome (ver seção 8), e isso dificulta o diálogo com a UFAM.
8. **Se existir um endpoint autenticado do Histórico em PDF,** ele reutiliza o parser atual, que roda no *worker* com tempo limite de 10 s e já aplica a lista branca de PII. Esse endpoint ainda não foi identificado.

---

## 6. Logs, erros e memória

1. **O estado atual é bom.** O logger do Fastify só serializa `method`, o id da rota na lista branca e o `statusCode`, e o *error handler* não loga o objeto de erro (`apps/api/src/app.ts`). Mantenha assim. **MUST:** registrar `/api/ecampus/...` em `SAFE_ROUTE_IDS`.
2. **SHOULD: `redact` como segunda barreira** ([pino redaction](https://getpino.io/#/docs/redaction)), por exemplo `req.body.senha`, `req.body.cpf`, `*.password` e `headers.cookie`, com `censor: '[x]'`. A OWASP manda excluir dos logs "Authentication passwords", "Session identification values" e PII ([Logging CS](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)), e o ASVS 16.2.5 diz o mesmo.
3. **MUST: nunca passar erro do `fetch` ou do zod ao logger nem ao cliente.** A mensagem pode trazer URL, corpo ou entrada. O Cloud Run envia stdout e stderr ao Cloud Logging, e "Exceptions contained in these logs are captured by and reported in Error Reporting" ([Cloud Run logging](https://docs.cloud.google.com/run/docs/logging)). Logue só categorias: `auth_invalid`, `ecampus_down`, `rate_limited_cpf`, `parse_failed`, `logout_failed`. O ASVS 16.3.1 pede registrar sucesso e falha de autenticação; faça isso sem identificador do usuário.
4. **Os logs de requisição do Cloud Run ficam fora**, já que a exclusão no sink `_Default` está documentada no CLAUDE.md. A senha vai no corpo JSON e nunca na URL, então não chegaria nem a esses logs.
5. **Mensagens ao cliente.** O oráculo é inerente: o aluno precisa saber se errou a senha. Use mensagens fixas por código ("CPF ou senha incorretos", "e-Campus fora do ar", "Muitas tentativas, tente em 15 min") e nunca repasse HTML nem status do e-Campus (ASVS 16.5.1). Não conte quantas tentativas restam: isso ajuda o atacante a ficar logo abaixo do bloqueio.
6. **Higiene de memória, com honestidade.** Strings JavaScript são imutáveis ([MDN String](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String)). A senha vira string no parse do JSON e no `URLSearchParams`, e fica no heap até o GC. Não há como zerá-la. Só um `Buffer` dá para zerar com `fill(0)`, e isso não alcança as cópias anteriores. O possível é encurtar a vida: nenhuma referência em closures ou caches, nada de heap snapshot ou `--inspect` em produção, `bodyLimit` pequeno na rota (por exemplo, 1 KB). Uma instância do Cloud Run vive alguns minutos depois de ociosa.

---

## 7. Precedentes

1. **UFRN.** Mantém a [API.Sistemas](https://api.ufrn.br/), uma "interface de programação que permite operar sob os dados gerados pelos sistemas" para "usuários internos e externos". O acesso de produção "será concedido para servidores da UFRN". O catálogo da STI oferece "pontos de integração" para "aplicativos móveis da comunidade universitária" ([Catálogo de serviços de TI](https://wp-sites.info.ufrn.br/admin/sinfo/wp-content/uploads/sites/2/2020/06/Cat%C3%A1logo_de_servi%C3%A7os_de_TI.pdf)). A [Política de Gestão de Identidades](https://www.ufrn.br/resources/documentos/politicas/politica_de_Gestao_de_Identidades.pdf) (Res. 031/2020-CONSAD, art. 5º, IV) exige que sistemas de terceiros usem o IdP da UFRN "caso exista algum mecanismo de integração". Esse é o modelo a propor à UFAM.
2. **UFS e UFRN** publicam apps oficiais que usam o login do SIGAA ([eUFS Aluno](https://apps.apple.com/dk/app/app/id1487866961), [SIGAA Mobile](https://apps.apple.com/app/id1088457874)).
3. **UNILA (2020)** alertou sobre um app "sem qualquer vínculo institucional" e sobre "o tratamento e a confidencialidade dos dados por eles coletados" ([UNILA](https://portal.unila.edu.br/informes/esclarecimentos-a-respeito-de-aplicativo-e-site-usando-o-nome-da-unila)).
4. **UMC (privada):** segundo a imprensa local, um app não oficial pedia login e senha do Portal do Aluno. A universidade orientou trocar a senha e desinstalar o app ([Diário de Suzano](https://www.diariodesuzano.com.br/regiao/universidade-alerta-que-aplicativo-umc-nao-faz-parte-dos-canais/60369/), fonte secundária que não consegui reabrir).
5. **Raspadores comunitários de SIGAA existem** (UFPB, UFPI, IFPA). Não achei manifestação oficial de UnB, UFPE ou Unicamp sobre eles.
6. **UFAM:** tem o app oficial e-Campus Mob, sem API pública nem OAuth conhecidos. Não encontrei incidente público.

---

## 8. O que o MeuCampus faz e não devemos repetir

Links para o commit [`4e29a57`](https://github.com/matheusricardo1/Projeto-MeuCampus/tree/4e29a574264de386866a39e49e6c60f8de2812a8). Arquitetura: API NestJS, fila BullMQ no Redis e *worker* que faz o login e a raspagem.

**O que ele faz bem (vale a ideia):**
- Recusa base URL sem HTTPS ([ecampus-client.ts L36-41](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/workers/ecampus/src/infrastructure/ecampus-portal/ecampus-client.ts#L36-L41)) e define tempos limite de 25 s e 15 s (L9-10).
- O job de login, que carrega a senha, é cifrado com AES-256-GCM e removido assim que termina ou falha ([ecampus-job.service.ts L58, L81-90](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/modules/ecampus/infrastructure/queue/ecampus-job.service.ts#L58)).
- Deriva subchaves por finalidade via HMAC ([derive-key.ts](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/workers/ecampus/src/infrastructure/crypto/derive-key.ts)).
- Cache cifrado com TTL de 30 min ([redis-ecampus-cache.store.ts L11](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/workers/ecampus/src/infrastructure/redis/redis-ecampus-cache.store.ts#L11)).
- Logger que censura chaves sensíveis e CPFs por regex ([app-logger.ts](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/workers/ecampus/src/infrastructure/logging/app-logger.ts)).
- *Circuit breaker* que só conta falhas de conectividade ([ecampus-circuit-breaker.ts](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/workers/ecampus/src/infrastructure/ecampus-portal/ecampus-circuit-breaker.ts)).
- Detecta sessão expirada pela página de login ([ecampus-client.ts L185-195](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/workers/ecampus/src/infrastructure/ecampus-portal/ecampus-client.ts#L185-L195)).
- Identificador pseudônimo por HMAC para as salas de WebSocket ([pseudonymous-user-id.ts](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/shared/security/pseudonymous-user-id.ts)).

**O que não repetir:**
1. **Sessão do e-Campus mantida viva.**
   - O pote de cookies vai cifrado dentro do JWT, que expira em 2 h ([jwt-access-token-service.ts L29, L39-43](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/modules/auth/infrastructure/security/jwt-access-token-service.ts#L29-L43)).
   - É reutilizado em jobs de pré-carga em segundo plano ([prefetch-academic-data.usecase.ts](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/modules/academic/application/use-cases/prefetch-academic-data.usecase.ts)).
   - O logout no e-Campus só acontece se o usuário clicar em sair.
   - Quem rouba o token tem a sessão do aluno na UFAM.
2. **CPF em claro em todo lugar:**
   - no `sub` do JWT, que é só base64 ([L40](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/modules/auth/infrastructure/security/jwt-access-token-service.ts#L40));
   - nas chaves do Redis ([ecampus-cache-keys.ts L4](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/workers/ecampus/src/infrastructure/redis/ecampus-cache-keys.ts#L4), [redis-academic-session-registry.ts L53-59](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/modules/auth/infrastructure/redis/redis-academic-session-registry.ts#L53-L59));
   - no `jobId` do BullMQ ([scraping-job-dedupe-key.ts L4](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/modules/academic/application/services/scraping-job-dedupe-key.ts#L4));
   - nos eventos Pub/Sub, onde só a sessão é cifrada ([redis-ecampus-scrape-event.publisher.ts L26-39](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/workers/ecampus/src/infrastructure/redis/redis-ecampus-scrape-event.publisher.ts#L26-L39)).
3. **TLS do Redis sem verificação** (`rejectUnauthorized: false`), justamente no canal da senha cifrada e dos CPFs ([worker redis-connection.ts L27-33](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/workers/ecampus/src/infrastructure/redis/redis-connection.ts#L27-L33), [api redis-connection.ts L35-41](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/shared/redis-connection.ts#L35-L41)).
4. **O mesmo segredo assina o JWT (HS256) e, via SHA-256, vira a chave AES** ([jwt-access-token-service.ts L25-31](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/modules/auth/infrastructure/security/jwt-access-token-service.ts#L25-L31)). Isso contradiz a própria `derive-key`.
5. **A rota de login ignora o próprio validador:** usa `body as any` e não normaliza o CPF ([academic.controller.ts L46-56](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/modules/academic/presentation/http/academic.controller.ts#L46-L56)), embora [academic-request.validator.ts](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/modules/academic/presentation/http/validators/academic-request.validator.ts) exista.
6. **Rate limit fraco.**
   - Fica em memória, só por IP: 10 logins/min, ou seja, 14.400 por dia por IP.
   - Não tem limite por CPF nem teto global.
   - Loga o IP e a URL completa ([rate-limit.middleware.ts L21-55](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/shared/http/rate-limit.middleware.ts#L21-L55)).
   - O log de acesso grava `originalUrl` com a *query* ([access-log.middleware.ts L15](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/api/src/shared/http/access-log.middleware.ts#L15)).
7. **Finge ser o Chrome no User-Agent** ([ecampus-client.ts L27](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/workers/ecampus/src/infrastructure/ecampus-portal/ecampus-client.ts#L27)). Usa axios com redirecionamentos automáticos e sem limite de tamanho de resposta.
8. **Coleta além do necessário:** perfil cadastral (`/atualizarDadosAluno/index`) e e-mails de docentes (`getDocentes`), em [ecampus-http.repository.ts L37, L397-399](https://github.com/matheusricardo1/Projeto-MeuCampus/blob/4e29a574264de386866a39e49e6c60f8de2812a8/workers/ecampus/src/infrastructure/ecampus-portal/ecampus-http.repository.ts#L397-L399).

---

## Arquitetura recomendada

1. **Toque.** Na tela de upload, "Entrar com o e-Campus" aparece como alternativa ao PDF, com aviso curto sobre a política da UFAM e link para o aviso de privacidade. O formulário tem CPF (`username`), senha (`current-password`) e a caixa "dispositivo compartilhado".
2. **Navegador.** Envia `POST /api/ecampus/sincronizar` com JSON `{cpf, senha}`, na mesma origem. O SW deixa passar (`NetworkOnly`).
3. **Servidor (uma requisição, até cerca de 25 s):**
   - valida o CPF (11 dígitos e dígitos verificadores);
   - aplica três limites: global, IP real e HMAC do CPF;
   - faz `loginValida`, procura "Acesso ecampus", faz `setModulo/22` e a coleta, e chama `logout` no `finally`;
   - faz o parse com cheerio e a lista branca com zod;
   - responde com `Cache-Control: no-store`.
4. **O que toca o servidor e por quanto tempo.** CPF, senha, cookie `JSESSIONID` e o HTML do e-Campus ficam **só na RAM, durante a requisição** (segundos). O HMAC do CPF fica no mapa do limite por até 15 min, por instância. Nada vai para disco, log, fila ou banco.
5. **Cliente.** Grava o resultado no IndexedDB com `fetchedAt`, salvo no modo compartilhado, e mostra "Atualizado em…". Atualizar pede a senha de novo, e o gerenciador do navegador a preenche. "Sair" apaga tudo localmente.

---

## Perguntas em aberto para o dono decidir

1. Vamos procurar o CTIC/PROEG antes de lançar, pedindo autorização ou uma integração oficial no modelo da API.Sistemas da UFRN? Se a resposta for não, o recurso sai mesmo assim?
2. O login fica opcional e o PDF continua padrão, ou o login vira o caminho principal?
3. As regras do CLAUDE.md "only outbound call… carries no student data" e "never send a CPF… to it" precisam ser reescritas de forma explícita. Quem aprova a nova redação?
4. Qual fonte de dados: `notasEFrequencia/getNotas` em HTML, um termo por requisição, ou o PDF do Histórico, se houver endpoint autenticado e se ele reutilizar o parser atual?
5. Mudar a região para `southamerica-east1` (custo Tier 2, migração do CD) ou ficar em `us-central1` com o art. 33, IX e as cláusulas-padrão?
6. Aceitamos limites por instância (2 instâncias = limite em dobro) ou pagamos um store compartilhado?
7. Qual prazo de validade do cache (fim do período? 180 dias?) e o modo "dispositivo compartilhado" vem marcado por padrão?
8. Qual o canal de contato do titular (e-mail do projeto, não pessoal) a publicar no aviso de privacidade?

---

## Fontes

### Primárias

- OWASP ASVS 5.0: [V1](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x10-V1-Encoding-and-Sanitization.md), [V2](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x11-V2-Validation-and-Business-Logic.md), [V6](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x15-V6-Authentication.md), [V7](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x16-V7-Session-Management.md), [V12](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x21-V12-Secure-Communication.md), [V13](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x22-V13-Configuration.md), [V14](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x23-V14-Data-Protection.md), [V15](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md), [V16](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md)
- OWASP Cheat Sheets: [Credential Stuffing Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html), [Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [Logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html), [HTML5 Security](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)
- LGPD: [Lei 13.709/2018](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm); ANPD: [Resolução nº 19/2024](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024), [Resolução nº 2/2022](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022), [Guia de legítimo interesse](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_orientativo_hipoteses_legais_tratamento_de_dados_pessoais_legitimo_interesse); Google: [SCC ANPD (controlador–operador)](https://business.safety.google/lgpd/terms/sccs/c2p/)
- UFAM: [Política de Controle de Acesso v1.6](https://edoc.ufam.edu.br/handle/123456789/8172), [PoSIC](https://edoc.ufam.edu.br/handle/123456789/8197), [Nossa UFAM digital](https://edoc.ufam.edu.br/bitstream/123456789/4336/3/nossa-ufam_digital.pdf), [página de login do e-Campus](https://ecampus.ufam.edu.br/ecampus/home/login) (HTML, cabeçalhos e TLS medidos em 2026-12-16)
- UFRN: [API.Sistemas](https://api.ufrn.br/), [Catálogo de serviços de TI](https://wp-sites.info.ufrn.br/admin/sinfo/wp-content/uploads/sites/2/2020/06/Cat%C3%A1logo_de_servi%C3%A7os_de_TI.pdf), [Política de Gestão de Identidades](https://www.ufrn.br/resources/documentos/politicas/politica_de_Gestao_de_Identidades.pdf); UNILA: [esclarecimento de 2020](https://portal.unila.edu.br/informes/esclarecimentos-a-respeito-de-aplicativo-e-site-usando-o-nome-da-unila)
- Google Cloud: [Cloud Run pricing](https://cloud.google.com/run/pricing), [Cloud Run logging](https://docs.cloud.google.com/run/docs/logging), [Cloud Armor pricing](https://cloud.google.com/armor/pricing), [Cloud Armor rate limiting](https://docs.cloud.google.com/armor/docs/rate-limiting-overview), [Serverless NEG](https://docs.cloud.google.com/load-balancing/docs/negs/serverless-neg-concepts), [Network pricing](https://cloud.google.com/vpc/network-pricing)
- Web: [WHATWG autofill](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill), [W3C WebCrypto](https://w3c.github.io/webcrypto/), [MDN BCD PasswordCredential](https://github.com/mdn/browser-compat-data/blob/main/api/PasswordCredential.json), [MDN BCD Clear-Site-Data](https://github.com/mdn/browser-compat-data/blob/main/http/headers/Clear-Site-Data.json), [MDN String](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String), [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/), [WebKit ITP 7 dias](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)
- Bibliotecas: [Fastify `trustProxy`](https://github.com/fastify/fastify/blob/main/docs/Reference/Server.md#trustproxy), [@fastify/rate-limit](https://github.com/fastify/fastify-rate-limit), [pino redaction](https://getpino.io/#/docs/redaction), [undici Client](https://github.com/nodejs/undici/blob/main/docs/docs/api/Client.md), [cheerio](https://github.com/cheeriojs/cheerio)
- Código auditado: [Projeto-MeuCampus @ 4e29a57](https://github.com/matheusricardo1/Projeto-MeuCampus/tree/4e29a574264de386866a39e49e6c60f8de2812a8)

### Secundárias

- [Diário de Suzano, alerta da UMC](https://www.diariodesuzano.com.br/regiao/universidade-alerta-que-aplicativo-umc-nao-faz-parte-dos-canais/60369/) (encontrado por busca; a página não abriu na verificação)
- Apps oficiais: [eUFS Aluno](https://apps.apple.com/dk/app/app/id1487866961), [SIGAA Mobile](https://apps.apple.com/app/id1088457874)

### Não verificado em fonte primária

- Se o e-Campus de fato aplica o bloqueio após 5 erros que a PoCA prevê (não testei, de propósito).
- O tempo limite de sessão do e-Campus e a existência de um endpoint autenticado do Histórico em PDF.
- O formato de `X-Forwarded-For` que chega ao contêiner no Cloud Run.
- Se o Cloud DPA vigente incorpora as cláusulas-padrão ANPD.
